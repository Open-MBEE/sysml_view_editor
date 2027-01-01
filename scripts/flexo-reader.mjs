// The gateway owns the credentials. Callers select UUIDs, never request URLs.
export class FlexoReaderError extends Error {}

function requireFlexo(condition, message) {
  if (!condition) throw new FlexoReaderError(message);
}

function isId(value) {
  return (
    typeof value === 'string' &&
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
  );
}

async function readBody(response, accept) {
  requireFlexo(
    response.status === 200,
    `Flexo returned HTTP ${response.status}. Check the server and access permissions.`,
  );
  const type = response.headers
    .get('content-type')
    ?.split(';')[0]
    .trim()
    .toLowerCase();
  requireFlexo(
    type === accept && response.body,
    'Unexpected Flexo response type.',
  );
  // The editor accepts up to 5 MiB of source. Limit decoded JSON pages as well.
  const limit = (accept === 'text/plain' ? 5 : 16) * 1024 * 1024;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    requireFlexo(
      bytes <= limit,
      'Flexo response too large. Choose a smaller project.',
    );
    text += decoder.decode(chunk, { stream: true });
  }
  text += decoder.decode();
  return accept === 'text/plain' ? text : JSON.parse(text);
}

function reader({
  endpoint = 'http://127.0.0.1:8083',
  token,
  signal,
  size = 100,
}) {
  requireFlexo(
    typeof endpoint === 'string' &&
      /^https?:\/\/127\.0\.0\.1(:\d+)?\/?$/.test(endpoint) &&
      URL.canParse(endpoint),
    'Configure a loopback Flexo API root.',
  );
  requireFlexo(
    typeof token === 'string' && /^[!-~]+$/.test(token),
    'Configure a Flexo bearer token on the gateway.',
  );
  requireFlexo(
    Number.isInteger(size) && size >= 1 && size <= 100,
    'Invalid Flexo page size.',
  );
  const timeout = AbortSignal.timeout(30000);
  const cancellation = signal ? AbortSignal.any([signal, timeout]) : timeout;

  async function get(path, accept = 'application/json') {
    try {
      cancellation.throwIfAborted();
      const response = await fetch(new URL(path, endpoint), {
        method: 'GET',
        headers: { Accept: accept, Authorization: `Bearer ${token}` },
        redirect: 'error',
        signal: cancellation,
      });
      return {
        data: await readBody(response, accept),
        link: response.headers.get('link'),
      };
    } catch (error) {
      if (error instanceof FlexoReaderError) throw error;
      if (cancellation.aborted)
        throw new FlexoReaderError('Flexo request cancelled or timed out.');
      // Fetch and parser errors can contain credentials or private model text.
      throw new FlexoReaderError(
        'Cannot read the Flexo response. Check the server and API configuration.',
      );
    }
  }
  return { get, size };
}

// Decode only the cursor. Every subsequent URL is rebuilt from the selected resource.
function nextCursor(link, path, size) {
  let cursor;
  for (const entry of link?.split(',') ?? []) {
    const match = /^<([^>]+)>;\s*rel="(next|prev)"$/.exec(entry.trim());
    requireFlexo(match, 'Invalid Flexo pagination header.');
    if (match[2] === 'prev') continue;
    const [target, query, extra] = match[1].split('?');
    const params = new URLSearchParams(query);
    requireFlexo(
      !cursor &&
        target === path &&
        extra === undefined &&
        params.size === 2 &&
        params.get('page[size]') === String(size),
      'Invalid Flexo page target.',
    );
    cursor = params.get('page[after]');
    requireFlexo(isId(cursor), 'Invalid Flexo page cursor.');
  }
  return cursor;
}

async function readPages({ get, size }, path, visit) {
  const ids = new Set();
  let pages = 0;
  let cursor;
  do {
    requireFlexo(++pages <= 1000, 'Too many Flexo pages.');
    const params = new URLSearchParams({ 'page[size]': String(size) });
    if (cursor) params.set('page[after]', cursor);
    const { data, link } = await get(`${path}?${params}`);
    requireFlexo(
      Array.isArray(data) && data.length <= size && (data.length || !cursor),
      'Invalid Flexo page.',
    );
    for (const item of data) {
      const id = item?.['@id'];
      requireFlexo(isId(id), 'Invalid Flexo item ID.');
      requireFlexo(!ids.has(id.toLowerCase()), 'Duplicate Flexo item ID.');
      ids.add(id.toLowerCase());
      requireFlexo(ids.size <= 50000, 'Too many Flexo items.');
      visit(item);
    }
    cursor = nextCursor(link, path, size);
    requireFlexo(
      !cursor || cursor === data.at(-1)?.['@id'],
      'Flexo cursor does not match the last item.',
    );
  } while (cursor);
  return { count: ids.size, pages };
}

function checkBranch(item, project) {
  requireFlexo(
    item?.['@type'] === 'Branch' && item.owningProject?.['@id'] === project,
    'Unexpected Flexo branch or project.',
  );
}

function label(item) {
  const id = item['@id'];
  return {
    id,
    name: typeof item.name === 'string' && item.name.trim() ? item.name : id,
  };
}

export async function listProjects(options) {
  const projects = [];
  await readPages(reader(options), '/projects', (item) => {
    requireFlexo(item['@type'] === 'Project', 'Unexpected Flexo project.');
    projects.push(label(item));
  });
  return projects;
}

export async function listBranches(options, project) {
  requireFlexo(isId(project), 'Expected a Flexo project UUID.');
  const branches = [];
  await readPages(reader(options), `/projects/${project}/branches`, (item) => {
    checkBranch(item, project);
    branches.push(label(item));
  });
  return branches;
}

export async function checkout(options, project, branch) {
  requireFlexo(
    isId(project) && isId(branch),
    'Expected Flexo project and branch UUIDs.',
  );
  const client = reader(options);
  const root = `/projects/${project}`;
  const { data: selected } = await client.get(`${root}/branches/${branch}`);
  checkBranch(selected, project);
  requireFlexo(
    selected['@id'] === branch,
    'Flexo returned a different branch.',
  );
  const commit = selected.head?.['@id'];
  requireFlexo(isId(commit), 'The Flexo branch has no valid head commit.');
  const path = `${root}/commits/${commit}/elements`;
  const { count, pages } = await readPages(client, path, (element) => {
    requireFlexo(
      typeof element['@type'] === 'string' && element['@type'].trim(),
      'Missing Flexo element type.',
    );
  });
  requireFlexo(count > 0, 'The Flexo commit has no elements.');
  const { data: text, link } = await client.get(path, 'text/plain');
  requireFlexo(
    link === null && text.trim(),
    'Missing or paged Flexo notation. Check the notation service.',
  );
  return { project, branch, commit, count, pages, text };
}
