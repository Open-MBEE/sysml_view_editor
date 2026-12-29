import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer, get } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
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
  const url = await listen(
    t,
    await createFlexoServer({ token: auth, endpoint }, directory),
  );
  return { url, calls };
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
