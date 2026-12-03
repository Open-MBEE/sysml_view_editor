import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Exercise the preparation script's selection boundary without downloading or
// compiling engines. Real engine builds remain separate acceptance coverage.
const script = await readFile(
  new URL('./prepare-opensysml.mjs', import.meta.url),
  'utf8',
);
const selection = script.slice(
  script.indexOf('const pinnedGo ='),
  script.indexOf('await mkdir(destination', script.indexOf('const pinnedGo =')),
);
async function select({
  env = {},
  binaries = {},
  platform = 'darwin',
  arch = 'arm64',
} = {}) {
  const probes = [];
  const downloads = [];
  let extracted = false;
  const go = await runInNewContext(
    `(async () => { ${selection}; return go; })()`,
    {
      process: { env: { HOME: '/home/test', ...env }, platform, arch },
      resolve,
      cache: '/cache',
      execFileSync(binary, args, options) {
        if (binary === 'tar') {
          extracted = true;
          return '';
        }
        probes.push({ binary, env: options?.env });
        // Model Go's environment-driven switching: a wrong bundled version can
        // appear pinned unless the caller explicitly disables switching.
        if (!binaries[binary] && !(extracted && binary === '/cache/go/bin/go'))
          throw new Error('Executable unavailable');
        const version =
          options?.env?.GOTOOLCHAIN === 'local'
            ? binaries[binary]
            : env.GOTOOLCHAIN || binaries[binary];
        if (extracted && binary === '/cache/go/bin/go')
          return 'go version go1.27.3 darwin/arm64';
        if (!version) throw new Error('Executable unavailable');
        return `go version ${version} darwin/arm64`;
      },
      async download(...args) {
        downloads.push(args);
      },
    },
  );
  return { go, probes, downloads };
}

test('prefers explicit override, then cache, then versioned PATH wrapper', async () => {
  for (const [env, binaries, expected] of [
    [
      { SYSML_GO: '/explicit' },
      { '/explicit': 'go1.27.3', '/cache/go/bin/go': 'go1.27.3' },
      '/explicit',
    ],
    [
      {},
      { '/cache/go/bin/go': 'go1.27.3', 'go1.27.3': 'go1.27.3' },
      '/cache/go/bin/go',
    ],
    [
      {},
      {
        '/cache/go/bin/go': 'go1.27.0',
        'go1.27.3': 'go1.27.3',
        go: 'go1.27.3',
      },
      'go1.27.3',
    ],
  ]) {
    const result = await select({ env, binaries });
    assert.equal(result.go, expected);
    assert.equal(result.downloads.length, 0);
  }
});

test('rejects a wrong explicit override without falling back', async () => {
  await assert.rejects(
    select({
      env: { SYSML_GO: '/wrong' },
      binaries: { '/wrong': 'go1.27.0', go: 'go1.27.3' },
    }),
    /requires Go 1.27.3/,
  );
});

test('probes and verifies with local toolchain despite inherited switching', async () => {
  const result = await select({
    env: { GOTOOLCHAIN: 'go1.27.3' },
    binaries: { go: 'go1.27.0' },
  });
  assert.equal(result.go, '/cache/go/bin/go');
  assert.equal(result.downloads.length, 1);
  assert.ok(result.probes.every(({ env }) => env?.GOTOOLCHAIN === 'local'));
});

test('selects checksum-pinned macOS and Linux downloads', async () => {
  for (const [platform, arch, filename, hash] of [
    [
      'darwin',
      'arm64',
      'go1.27.3.darwin-arm64.tar.gz',
      'dd3908cf20959d798c1e06ebe5b72213f0505ce01373b40ce3110975a6cd99c2',
    ],
    [
      'linux',
      'x64',
      'go1.27.3.linux-amd64.tar.gz',
      '65efbc80fdc1fa2cd2631cad5b481777a68e8725f34e89f50fc6ac714e379b40',
    ],
  ]) {
    const result = await select({ platform, arch });
    assert.deepEqual(result.downloads, [
      [`https://go.dev/dl/${filename}`, `/cache/${filename}`, hash],
    ]);
  }
});

test('unsupported platforms require an explicit usable installation', async () => {
  await assert.rejects(
    select({ platform: 'win32', arch: 'x64' }),
    /Set SYSML_GO/,
  );
});
