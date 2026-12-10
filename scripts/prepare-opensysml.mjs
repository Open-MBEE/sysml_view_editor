import { mkdir, readFile, writeFile, cp, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const commit = 'aa45b3d8e9c48bc3ac96ee796d8d8bd4c9689ff3';
const archiveHash =
  '4024b2f81d600d50863840bd6195f055039fcbc30cb343f93e863a05d5a0f002';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const overlays = [
  'evaluate_view.go',
  'source_values.go',
  'source_values_test.go',
  'exploration.go',
  'exploration_test.go',
  'validated_view.go',
  'validated_view_test.go',
  'geometry_pose.go',
  'geometry_view.go',
  'requirements_view.go',
  'requirements_view_test.go',
  'relationships.go',
  'relationships_test.go',
  'render_document.go',
  'validated_document.go',
  'validated_document_test.go',
];
const structuralFixtures = ['model.sysml', 'views.sysml'];
const patchHash = digest(
  Buffer.concat(
    await Promise.all([
      ...overlays.map((name) =>
        readFile(resolve(root, 'engine-bridge/opensysml', name)),
      ),
      ...structuralFixtures.map((name) =>
        readFile(resolve(root, 'examples/assembly', name)),
      ),
    ]),
  ),
);
const destination = resolve(root, 'static/vendor/opensysml');
// One cache per pin, so a repin never meets another pin's archive or tree.
const cache = resolve(root, 'sandbox/opensysml-' + commit.slice(0, 10));
try {
  const stamp = JSON.parse(
    await readFile(resolve(destination, 'provenance.json'), 'utf8'),
  );
  if (
    stamp.commit === commit &&
    stamp.patchHash === patchHash &&
    stamp.builderHash ===
      digest(await readFile(fileURLToPath(import.meta.url))) &&
    stamp.binaryHash ===
      digest(await readFile(resolve(destination, 'sysml-wasm.wasm'))) &&
    stamp.runtimeHash ===
      digest(await readFile(resolve(destination, 'wasm_exec.js')))
  )
    process.exit(0);
} catch {}
await mkdir(cache, { recursive: true });
async function download(url, file, sha) {
  try {
    await access(file);
  } catch {
    const response = await fetch(url);
    if (!response.ok)
      throw new Error(`Download failed: ${response.status} ${url}`);
    await writeFile(file, new Uint8Array(await response.arrayBuffer()));
  }
  if (digest(await readFile(file)) !== sha)
    throw new Error(`Checksum mismatch: ${file}`);
}
const archive = resolve(cache, 'source.tar.gz');
await download(
  `https://codeload.github.com/Open-MBEE/OpenSysML/tar.gz/${commit}`,
  archive,
  archiveHash,
);
const source = resolve(cache, 'source');
await mkdir(source, { recursive: true });
execFileSync('tar', ['-xzf', archive, '--strip-components=1', '-C', source]);
const fixtureFolder = resolve(
  source,
  'internal/frontend/combined/testdata/studio-assembly',
);
await mkdir(fixtureFolder, { recursive: true });
for (const name of structuralFixtures)
  await cp(
    resolve(root, 'examples/assembly', name),
    resolve(fixtureFolder, name),
  );
for (const [name, folder] of [
  ['evaluate_view.go', 'engine'],
  ['validated_view.go', 'combined'],
  ['validated_view_test.go', 'combined'],
])
  await cp(
    resolve(root, 'engine-bridge/opensysml', name),
    resolve(
      source,
      'internal/frontend',
      folder,
      name.endsWith('_test.go') ? 'studio_view_test.go' : 'studio_view.go',
    ),
  );
for (const name of ['source_values.go', 'source_values_test.go'])
  await cp(
    resolve(root, 'engine-bridge/opensysml', name),
    resolve(source, 'internal/frontend/engine', 'studio_' + name),
  );
for (const [name, folder] of [
  ['exploration.go', 'engine'],
  ['exploration_test.go', 'combined'],
])
  await cp(
    resolve(root, 'engine-bridge/opensysml', name),
    resolve(source, 'internal/frontend', folder, 'studio_' + name),
  );
await cp(
  resolve(root, 'engine-bridge/opensysml/requirements_view.go'),
  resolve(source, 'internal/frontend/engine/studio_requirements_view.go'),
);
await cp(
  resolve(root, 'engine-bridge/opensysml/requirements_view_test.go'),
  resolve(
    source,
    'internal/frontend/combined/studio_requirements_view_test.go',
  ),
);
await cp(
  resolve(root, 'engine-bridge/opensysml/relationships.go'),
  resolve(source, 'internal/frontend/engine/studio_relationships.go'),
);
await cp(
  resolve(root, 'engine-bridge/opensysml/relationships_test.go'),
  resolve(source, 'internal/frontend/combined/studio_relationships_test.go'),
);
await cp(
  resolve(root, 'engine-bridge/opensysml/render_document.go'),
  resolve(source, 'internal/frontend/engine/studio_document.go'),
);
await cp(
  resolve(root, 'engine-bridge/opensysml/validated_document.go'),
  resolve(source, 'internal/frontend/combined/studio_document.go'),
);
await cp(
  resolve(root, 'engine-bridge/opensysml/validated_document_test.go'),
  resolve(source, 'internal/frontend/combined/studio_document_test.go'),
);
await cp(
  resolve(root, 'engine-bridge/opensysml/geometry_view.go'),
  resolve(source, 'internal/frontend/engine/studio_geometry.go'),
);
await cp(
  resolve(root, 'engine-bridge/opensysml/geometry_pose.go'),
  resolve(source, 'internal/exec/runtime/studio_geometry.go'),
);
async function replace(file, before, after) {
  const name = resolve(source, file),
    text = await readFile(name, 'utf8');
  if (!text.includes(before))
    throw new Error(`Pinned source seam changed: ${file}`);
  await writeFile(name, text.replace(before, after));
}
await replace(
  'internal/frontend/engine/engine.go',
  'case "RenderView":',
  'case "Explore":\n var req JExploreRequest\n if err := decode(params, &req); err != nil { return nil, err }\n return e.explore(&req)\n case "RenderView":',
);
await replace(
  'internal/frontend/engine/engine.go',
  'case "RenderView":',
  'case "EvaluateRelationships":\n var req JRenderViewRequest\n if err := decode(params, &req); err != nil { return nil, err }\n return e.studioRelationships(&req)\n case "RenderView":',
);
await replace(
  'internal/frontend/engine/engine.go',
  'case "RenderView":',
  'case "EvaluateView":\n var req JRenderViewRequest\n if err := decode(params, &req); err != nil { return nil, err }\n return e.evaluateView(&req)\n case "RenderView":',
);
await replace(
  'internal/frontend/engine/engine.go',
  'case "RenderView":',
  'case "StudioListDocuments":\n var req JListDocumentsRequest\n if err := decode(params, &req); err != nil { return nil, err }\n return e.listDocuments(&req)\n case "StudioRenderDocument":\n var req JStudioRenderDocumentRequest\n if err := decode(params, &req); err != nil { return nil, err }\n return e.studioRenderDocument(&req)\n case "RenderView":',
);
await replace(
  'internal/frontend/combined/combined.go',
  'case "GetServerInfo":',
  'case "Explore":\n return s.explore(ctx,params)\n case "EvaluateRelationships":\n return s.evaluateRelationships(ctx,params)\n case "EvaluateView":\n return s.evaluateView(ctx,params)\n case "StudioListDocuments":\n return s.listDocuments(ctx,params)\n case "StudioRenderDocument":\n return s.renderDocument(ctx,params)\n case "GetServerInfo":',
);
await replace(
  'internal/frontend/combined/combined.go',
  'var capabilities = []string{',
  'var capabilities = []string{\n "studio_exploration_v1",\n "studio_evaluate_view_v1",\n "studio_relationships_v1",\n "studio_render_document_v1",',
);
const pinnedGo = (binary) => {
  try {
    return execFileSync(binary, ['version'], {
      encoding: 'utf8',
      env: { ...process.env, GOTOOLCHAIN: 'local' },
    }).startsWith('go version go1.27.3 ')
      ? binary
      : undefined;
  } catch {
    return undefined;
  }
};
let go = process.env.SYSML_GO;
if (!go) {
  const home = process.env.HOME ?? '';
  go = [
    resolve(cache, 'go/bin/go'),
    'go1.27.3',
    resolve(home, 'go/bin/go1.27.3'),
    resolve(home, 'sdk/go1.27.3/bin/go'),
    'go',
    resolve(process.env.GOROOT ?? '/usr/local/go', 'bin/go'),
    '/opt/homebrew/bin/go',
  ].find(pinnedGo);
}
if (!go) {
  const pinnedDownload = {
    'linux x64': [
      'go1.27.3.linux-amd64.tar.gz',
      '65efbc80fdc1fa2cd2631cad5b481777a68e8725f34e89f50fc6ac714e379b40',
    ],
    'darwin arm64': [
      'go1.27.3.darwin-arm64.tar.gz',
      'dd3908cf20959d798c1e06ebe5b72213f0505ce01373b40ce3110975a6cd99c2',
    ],
  }[`${process.platform} ${process.arch}`];
  if (!pinnedDownload)
    throw new Error('Set SYSML_GO to a local Go 1.27.3 binary.');
  const toolArchive = resolve(cache, pinnedDownload[0]);
  await download(
    `https://go.dev/dl/${pinnedDownload[0]}`,
    toolArchive,
    pinnedDownload[1],
  );
  execFileSync('tar', ['-xzf', toolArchive, '-C', cache]);
  go = resolve(cache, 'go/bin/go');
}
const toolchain = execFileSync(go, ['version'], {
  encoding: 'utf8',
  env: { ...process.env, GOTOOLCHAIN: 'local' },
}).trim();
if (!toolchain.startsWith('go version go1.27.3 '))
  throw new Error('The native view bridge requires Go 1.27.3.');
await mkdir(destination, { recursive: true });
const env = {
  ...process.env,
  GOTOOLCHAIN: 'local',
  GOCACHE: resolve(cache, 'go-cache'),
  GOPATH: resolve(cache, 'go-path'),
  GOMODCACHE: resolve(cache, 'go-modules'),
};
execFileSync(go, ['generate', './internal/workspace/libs'], {
  cwd: source,
  env,
  stdio: 'inherit',
});
execFileSync(
  go,
  ['test', './internal/frontend/combined', './internal/frontend/engine'],
  { cwd: source, env, stdio: 'inherit' },
);
execFileSync(
  go,
  [
    'build',
    '-mod=readonly',
    '-buildvcs=false',
    '-trimpath',
    '-ldflags',
    `-X main.Version=v0.13.0-3591-gaa45b3d8e9 -X main.Commit=${commit}`,
    '-o',
    resolve(destination, 'sysml-wasm.wasm'),
    './cmd/sysml-wasm',
  ],
  {
    cwd: source,
    env: { ...env, GOOS: 'js', GOARCH: 'wasm', CGO_ENABLED: '0' },
    stdio: 'inherit',
  },
);
const goRoot = execFileSync(go, ['env', 'GOROOT'], {
  env,
  encoding: 'utf8',
}).trim();
await cp(
  resolve(goRoot, 'lib/wasm/wasm_exec.js'),
  resolve(destination, 'wasm_exec.js'),
);
await cp(resolve(source, 'LICENSE'), resolve(destination, 'LICENSE'));
await writeFile(
  resolve(destination, 'provenance.json'),
  JSON.stringify(
    {
      commit,
      archiveHash,
      patchHash,
      toolchain,
      bridge: 'studio_evaluate_view_v1',
      exploration: 'studio_exploration_v1',
      builderHash: digest(await readFile(fileURLToPath(import.meta.url))),
      binaryHash: digest(
        await readFile(resolve(destination, 'sysml-wasm.wasm')),
      ),
      runtimeHash: digest(await readFile(resolve(destination, 'wasm_exec.js'))),
    },
    null,
    2,
  ),
);
console.log('Prepared OpenSysML with the validated native-view bridge.');
