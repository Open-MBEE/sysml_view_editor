import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer, get } from 'node:http';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFlexoServer } from './serve-flexo.mjs';

const project = '11111111-1111-4111-8111-111111111111';
const auth = 'test-only-credential';
const headers = { 'X-Flexo-Client': 'editor' };
async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}
async function gateway(t) {
  const calls = [];
  const endpoint = await listen(
    t,
    createServer((req, res) => {
      calls.push([req.method, req.url, req.headers.authorization]);
      res.setHeader('content-type', 'application/json');
      if (req.url.startsWith('/projects?'))
        res.end(
          JSON.stringify([
            {
              '@id': project,
              '@type': 'Project',
              name: 'Drawing',
              description: 'unused',
            },
          ]),
        );
      else res.writeHead(401).end(JSON.stringify({ message: auth }));
    }),
  );
  const directory = await mkdtemp(join(tmpdir(), 'editor-build-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(
    join(directory, 'index.html'),
    '<html><head></head><body></body></html>',
  );
  await writeFile(join(directory, 'engine.wasm'), 'asset');
  await mkdir(join(directory, 'vendor'));
  await writeFile(join(directory, 'vendor/engine.wasm'), 'wasm'.repeat(4096));
  await writeFile(join(directory, 'vendor/stdlib.gz'), 'gzip'.repeat(4096));
  await writeFile(join(directory, 'sample.sysml'), 'model'.repeat(4096));
  const url = await listen(
    t,
    await createFlexoServer({ token: auth, endpoint }, directory),
  );
  return { url, calls, directory };
}

test('the local launcher serves build assets and keeps credentials on the server', async (t) => {
  const { url, calls } = await gateway(t);
  const app = await fetch(url + '/app?example=1');
  const html = await app.text();
  assert.match(html, /<meta name="flexo-gateway" content="enabled">/);
  assert(!html.includes(auth));
  const wasm = await fetch(url + '/engine.wasm');
  assert.equal(wasm.headers.get('content-type'), 'application/wasm');
  assert.equal(await wasm.text(), 'asset');
  const projects = await fetch(url + '/flexo-api/projects', { headers });
  assert.equal(projects.headers.get('cache-control'), 'no-store');
  assert.equal(projects.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await projects.json(), [{ id: project, name: 'Drawing' }]);
  assert.deepEqual(calls, [
    ['GET', '/projects?page%5Bsize%5D=100', 'Bearer ' + auth],
  ]);
  const failure = await fetch(
    url + '/flexo-api/projects/' + project + '/branches',
    { headers },
  );
  assert.equal(failure.status, 502);
  const body = await failure.text();
  assert.match(body, /401/);
  assert(!body.includes(auth));
});

test('rejects foreign origins, writes, unlisted routes and missing client headers before contacting Flexo', async (t) => {
  const { url, calls } = await gateway(t);
  const target = url + '/flexo-api/projects';
  for (const [path, options, status] of [
    [target, {}, 403],
    [target, { headers: { ...headers, Origin: 'https://example.org' } }, 403],
    [target, { method: 'POST', headers }, 405],
    [target, { method: 'OPTIONS', headers }, 405],
    [target + '?url=https://example.org', { headers }, 404],
    [target + '/' + project + '/commits', { headers }, 404],
    [url + '/scripts/serve-flexo.mjs', {}, 404],
  ]) {
    const response = await fetch(path, options);
    assert.equal(response.status, status);
    await response.text();
  }
  const [response] = await once(
    get(target, { headers: { ...headers, Host: 'example.org' } }),
    'response',
  );
  assert.equal(response.statusCode, 403);
  response.resume();
  assert.deepEqual(calls, []);
});

test('compresses large public engine binaries only on request and revalidates the bytes', async (t) => {
  const { url, calls, directory } = await gateway(t);
  const path = url + '/vendor/engine.wasm';
  const response = await fetch(path, {
    headers: { 'Accept-Encoding': 'br, GZIP; q=0.8' },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/wasm');
  assert.equal(response.headers.get('content-encoding'), 'gzip');
  assert.equal(response.headers.get('vary'), 'Accept-Encoding');
  assert.equal(response.headers.get('cache-control'), 'private, no-cache');
  const tag = response.headers.get('etag');
  assert.match(tag, /^W\/"[a-f0-9]{64}"$/);
  assert.equal(await response.text(), 'wasm'.repeat(4096));
  for (const header of [
    'identity',
    'gzip;q=0',
    'gzip;q=0.000, *',
    'notgzip',
    'gzip; q=invalid',
  ]) {
    const raw = await fetch(path, { headers: { 'Accept-Encoding': header } });
    assert.equal(raw.headers.get('content-encoding'), null);
    assert.equal(await raw.text(), 'wasm'.repeat(4096));
  }
  const warm = await fetch(path, { headers: { 'If-None-Match': tag } });
  assert.equal(warm.status, 304);
  assert.equal(await warm.text(), '');
  const different = await fetch(path, {
    headers: { 'If-None-Match': 'W/"other"' },
  });
  assert.equal(different.status, 200);
  assert.equal(await different.text(), 'wasm'.repeat(4096));
  await writeFile(join(directory, 'vendor/engine.wasm'), 'next'.repeat(4096));
  const rebuilt = await fetch(path, { headers: { 'If-None-Match': tag } });
  assert.equal(rebuilt.status, 200);
  assert.notEqual(rebuilt.headers.get('etag'), tag);
  assert.equal(await rebuilt.text(), 'next'.repeat(4096));
  const library = await fetch(url + '/vendor/stdlib.gz');
  assert.equal(library.headers.get('content-encoding'), null);
  assert.equal(await library.text(), 'gzip'.repeat(4096));
  assert.deepEqual(calls, []);
});

test('the browser cache never covers the launcher, API or model files', async (t) => {
  const { url } = await gateway(t);
  for (const path of [
    '/app',
    '/index.html',
    '/flexo-api/projects',
    '/sample.sysml',
    '/missing.wasm',
  ]) {
    const response = await fetch(url + path, {
      headers: { ...headers, 'If-None-Match': '*' },
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('etag'), null);
    assert.equal(response.headers.get('content-encoding'), null);
    assert.notEqual(response.status, 304);
  }
});
