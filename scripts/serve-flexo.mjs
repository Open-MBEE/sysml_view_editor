import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkout,
  listBranches,
  listProjects,
  FlexoReaderError,
} from './flexo-reader.mjs';

const host = '127.0.0.1';
const build = fileURLToPath(new URL('../build/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gz': 'application/gzip',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

const compress = promisify(gzip);
function acceptsGzip(header = '') {
  return header.split(',').some((entry) => {
    const match =
      /^gzip(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i.exec(
        entry.trim(),
      );
    return match && Number(match[1] ?? 1) > 0;
  });
}

// A browser may start multiple workers with the same large engine. Keep
// at most one compressed representation per allowlisted build path.
function compressedAssets() {
  const entries = new Map();
  return (path, tag, data) => {
    const cached = entries.get(path);
    if (cached?.tag === tag) return cached.value;
    const value = compress(data).catch((error) => {
      if (entries.get(path)?.value === value) entries.delete(path);
      throw error;
    });
    entries.set(path, { tag, value });
    return value;
  };
}

// The worker timeout includes downloading the engines. Revalidate only
// public build assets. The launcher and every Flexo response stay no-store.
async function sendAsset(path, data, req, res, encode) {
  const extension = extname(path);
  res.setHeader('Content-Type', types[extension] ?? 'application/octet-stream');
  const bundled = path.startsWith('/vendor/') || path.startsWith('/assets/');
  if (bundled && ['.wasm', '.js', '.css', '.gz'].includes(extension)) {
    const tag = 'W/"' + createHash('sha256').update(data).digest('hex') + '"';
    res.setHeader('ETag', tag);
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader('Vary', 'Accept-Encoding');
    if (req.headers['if-none-match'] === tag) return res.writeHead(304).end();
    if (
      extension !== '.gz' &&
      data.length >= 4096 &&
      acceptsGzip(req.headers['accept-encoding'])
    ) {
      const encoded = await encode(path, tag, data);
      res.setHeader('Content-Encoding', 'gzip');
      return res.end(encoded);
    }
  }
  res.end(data);
}

// Only serve files present in the production build. Never resolve a request path
// against the working directory or expose the developer's environment.
async function assets(directory) {
  const files = new Map();
  const encode = compressedAssets();
  for (const entry of await readdir(directory, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const file = resolve(entry.parentPath, entry.name);
    files.set('/' + relative(directory, file).split(sep).join('/'), file);
  }
  const html = await readFile(files.get('/index.html'), 'utf8');
  if (!html.includes('<head>')) throw new Error('Missing editor entry point.');
  const launcher = html.replace(
    '<head>',
    '<head><meta name="flexo-gateway" content="enabled">',
  );
  return async (path, req, res) => {
    if (['/', '/app', '/app/', '/index.html'].includes(path)) {
      res.writeHead(200, { 'Content-Type': types['.html'] }).end(launcher);
      return;
    }
    const file = files.get(path);
    if (!file) return res.writeHead(404).end();
    const data = await readFile(file);
    await sendAsset(path, data, req, res, encode);
  };
}

function send(res, status, value) {
  res
    .writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    .end(JSON.stringify(value));
}

async function serveApi(req, res, config) {
  if (req.headers['x-flexo-client'] !== 'editor')
    return res.writeHead(403).end();
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  const options = { ...config, signal: controller.signal };
  if (req.url === '/flexo-api/projects')
    return send(res, 200, await listProjects(options));
  const route =
    /^\/flexo-api\/projects\/([\da-f-]{36})\/branches(?:\/([\da-f-]{36})\/snapshot)?$/i.exec(
      req.url,
    );
  if (!route) return res.writeHead(404).end();
  const [, project, branch] = route;
  const data = branch
    ? await checkout(options, project, branch)
    : await listBranches(options, project);
  send(res, 200, data);
}

// The gateway is a local, single-user launcher, not a network proxy.
export async function createFlexoServer(config, directory = build) {
  if (!config.token)
    throw new Error('Set FLEXO_TOKEN before starting the local gateway.');
  const serveAsset = await assets(directory);
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    const authority = host + ':' + req.socket.localPort;
    if (
      req.headers.host !== authority ||
      (req.headers.origin && req.headers.origin !== 'http://' + authority)
    )
      return res.writeHead(403).end();
    if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET' }).end();
    try {
      if (req.url.startsWith('/flexo-api/')) {
        if (
          req.headers['sec-fetch-site'] &&
          req.headers['sec-fetch-site'] !== 'same-origin'
        )
          return res.writeHead(403).end();
        await serveApi(req, res, config);
      } else await serveAsset(req.url.split('?')[0], req, res);
    } catch (error) {
      if (!res.destroyed)
        send(res, 502, {
          error:
            error instanceof FlexoReaderError
              ? error.message
              : 'Local gateway request failed.',
        });
    }
  });
}

if (import.meta.main) {
  const port = Number(process.env.FLEXO_PORT ?? 4180);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('Invalid FLEXO_PORT.');
  const server = await createFlexoServer({
    endpoint: process.env.FLEXO_URL,
    token: process.env.FLEXO_TOKEN,
    size: Number(process.env.FLEXO_PAGE_SIZE ?? 100),
  });
  server.listen(port, host, () =>
    console.log(
      `Open http://${host}:${port}/app for a local copy. Stop with Ctrl+C.`,
    ),
  );
}
