import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkout,
  FlexoReaderError,
  listBranches,
  listProjects,
} from './flexo-reader.mjs';

const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const options = { token: 'test-only', size: 1 };
const project = { '@id': id(1), '@type': 'Project', name: 'Drawing' };
const branch = {
  '@id': id(2),
  '@type': 'Branch',
  name: 'main',
  owningProject: { '@id': id(1) },
  head: { '@id': id(3) },
};
const branches = `/projects/${id(1)}/branches`;
const elements = `/projects/${id(1)}/commits/${id(3)}/elements`;
const element = { '@id': id(4), '@type': 'Package' };
const link = (path, cursor) =>
  `<${path}?page%5Bsize%5D=1&page%5Bafter%5D=${cursor}>; rel="next"`;
const page = (item, next) =>
  Response.json([item], { headers: next ? { link: next } : {} });
const open = () => checkout(options, id(1), id(2));

function respond(t, ...responses) {
  return t.mock.method(globalThis, 'fetch', async () => {
    assert.ok(responses.length, 'Unexpected request');
    return responses.shift();
  }).mock;
}

test('lists all projects and branches, exposing only display names and IDs', async (t) => {
  const mock = respond(
    t,
    page(project, link('/projects', id(1))),
    page({ ...project, '@id': id(8), name: null }),
    page(branch, link(branches, id(2))),
    page({ ...branch, '@id': id(9), name: 'review' }),
    Response.json([]),
  );
  assert.deepEqual(await listProjects(options), [
    { id: id(1), name: 'Drawing' },
    { id: id(8), name: id(8) },
  ]);
  assert.deepEqual(await listBranches(options, id(1)), [
    { id: id(2), name: 'main' },
    { id: id(9), name: 'review' },
  ]);
  assert.deepEqual(await listProjects(options), []);
  assert.deepEqual(
    mock.calls.map(({ arguments: [u] }) => [
      u.pathname,
      u.searchParams.get('page[after]'),
    ]),
    [
      ['/projects', null],
      ['/projects', id(1)],
      [branches, null],
      [branches, id(2)],
      ['/projects', null],
    ],
  );
});

test('one branch read pins every element page and generated source to the same commit', async (t) => {
  const source = 'package Drawing { /* 🖍 */ }';
  const next = link(elements, id(4));
  const prev = next.replace('after', 'before').replace('next', 'prev');
  const mock = respond(
    t,
    Response.json(branch),
    page(element, next),
    page({ ...element, '@id': id(5) }, prev),
    new Response(source),
  );
  assert.deepEqual(await open(), {
    project: id(1),
    branch: id(2),
    commit: id(3),
    count: 2,
    pages: 2,
    text: source,
  });
  assert.deepEqual(
    mock.calls.map(({ arguments: [url, init] }) => {
      assert.equal(url.origin, 'http://127.0.0.1:8083');
      assert.equal(init.redirect, 'error');
      assert.equal(init.method, 'GET');
      assert.equal(init.headers.Authorization, 'Bearer test-only');
      return [
        url.pathname,
        url.searchParams.get('page[after]'),
        init.headers.Accept,
      ];
    }),
    [
      [`${branches}/${id(2)}`, null, 'application/json'],
      [elements, null, 'application/json'],
      [elements, id(4), 'application/json'],
      [elements, null, 'text/plain'],
    ],
  );
});

test('rejects invalid endpoints, credentials, IDs and pre-cancelled operations before fetch', async (t) => {
  const mock = respond(t);
  for (const endpoint of [
    'https://example.org',
    'http://127.0.0.1:8083/path',
    'http://127.0.0.1@other',
    'bad url',
  ]) {
    await assert.rejects(listProjects({ ...options, endpoint }), /loopback/);
  }
  await assert.rejects(listProjects({ ...options, token: 'a\nb' }), /bearer/);
  await assert.rejects(listProjects({ ...options, size: 0 }), /page size/);
  await assert.rejects(listBranches(options, '../projects'), /UUID/);
  await assert.rejects(checkout(options, id(1), [id(2)]), /UUID/);
  await assert.rejects(
    listProjects({ ...options, signal: AbortSignal.abort() }),
    /cancelled/,
  );
  assert.equal(mock.callCount(), 0);
});

test('rejects mixed lists, branches from other projects and missing commits', async (t) => {
  const other = { ...branch, owningProject: { '@id': id(6) } };
  respond(
    t,
    page(branch),
    page(other),
    Response.json(other),
    Response.json({ ...branch, '@id': id(7) }),
    Response.json({ ...branch, head: null }),
  );
  await assert.rejects(listProjects(options), /project/);
  await assert.rejects(listBranches(options, id(1)), /project/);
  await assert.rejects(open(), /project/);
  await assert.rejects(open(), /different branch/);
  await assert.rejects(open(), /head commit/);
});

test('refuses foreign, cross-commit, ambiguous and non-advancing page links', async (t) => {
  const next = link(elements, id(4));
  const links = [
    next.replace('<', '<https://elsewhere.invalid'),
    next.replace(id(3), id(6)),
    next + ', ' + next,
    next.replace(id(4), id(6)),
    next.replace('=1&', '=2&'),
  ];
  const mock = respond(
    t,
    ...links.flatMap((header) => [
      Response.json(branch),
      page(element, header),
    ]),
  );
  for (const header of links)
    await assert.rejects(open(), /page target|cursor/, header);
  assert.equal(mock.callCount(), links.length * 2);
});

test('refuses duplicate IDs, truncated pages and incomplete notation', async (t) => {
  const pages = () => [
    Response.json(branch),
    page(element, link(elements, id(4))),
  ];
  const notation = () => [Response.json(branch), page(element)];
  respond(
    t,
    ...pages(),
    page(element),
    ...pages(),
    Response.json([]),
    Response.json(branch),
    Response.json([]),
    Response.json(branch),
    page({ ...element, '@id': [id(4)] }),
    ...notation(),
    new Response(' '),
    ...notation(),
    new Response('package Example;', {
      headers: { link: link(elements, id(4)) },
    }),
    ...notation(),
    Response.json([]),
    ...notation(),
    new Response('x'.repeat(5 * 1024 * 1024 + 1)),
  );
  for (const reason of [
    /Duplicate/,
    /Invalid Flexo page/,
    /no elements/,
    /item ID/,
    /notation/,
    /notation/,
    /response type/,
    /too large/,
  ])
    await assert.rejects(open(), reason);
});

test('exposes no response body, token or fetch exception in diagnostics', async (t) => {
  const sensitive = 'test-only';
  const mock = respond(
    t,
    new Response(sensitive, { status: 401 }),
    new Response(sensitive, { status: 206 }),
    new Response(sensitive, {
      headers: { 'content-type': 'application/json' },
    }),
  );
  mock.mockImplementationOnce(async () => {
    throw new Error(sensitive);
  });
  for (const expected of [
    /Cannot read/,
    /HTTP 401/,
    /HTTP 206/,
    /Cannot read/,
  ]) {
    await assert.rejects(listProjects(options), (error) => {
      assert.ok(error instanceof FlexoReaderError);
      assert.match(error.message, expected);
      assert.ok(!error.stack.includes(sensitive));
      return true;
    });
  }
});
