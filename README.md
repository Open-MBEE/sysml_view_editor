<p align="center">
  <img src="docs/assets/readme-header.svg" width="1200" alt="OpenMBEE View Editor — author source, review changes and explore connected views" />
</p>

<h1 align="center">OpenMBEE View Editor</h1>

<p align="center">
  Work with SysML v2 source and diagrams in your browser.<br />
  Review graphical edits as source changes, and keep your project in local files.
</p>

<p align="center">
  <a href="#scope"><img src="https://img.shields.io/badge/Stage-Sandbox-d97706?style=flat-square" alt="Stage: Sandbox" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-2563eb?style=flat-square" alt="License: Apache 2.0" /></a>
  <a href=".nvmrc"><img src="https://img.shields.io/badge/Node.js-26.3.1-417e38?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js: 26.3.1" /></a>
  <a href="src/"><img src="https://img.shields.io/badge/Language-TypeScript-3178c6?style=flat-square&amp;logo=typescript&amp;logoColor=white" alt="Language: TypeScript" /></a>
  <a href="docs/architecture/README.md"><img src="https://img.shields.io/badge/Runtime-Browser-0f766e?style=flat-square" alt="Runtime: Browser" /></a>
</p>

<p align="center">
  <a href="https://openmbee-view-editor.vercel.app/app">Open live app</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#examples">Examples</a> ·
  <a href="#modeling-engines">Modeling engines</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

---

> **Sandbox stage** — Actively iterating on the design and implementation. Features, interfaces and workflows may change. Not intended for production use.

[Try the hosted sandbox](https://openmbee-view-editor.vercel.app/app). Open a local project or choose **Load example** to explore the built-in model. The hosted app is deployed manually and may lag behind `develop`.

OpenMBEE View Editor brings source editing, named model views and reviewed graphical authoring into one local workbench. Open a multi-file model, inspect its structure and connections, review supported edits, then download the source and compatible diagram positions as one project.

**Source owns model semantics. Presentation owns geometry.** Renaming a part or connecting ports produces a reviewed source transaction; moving a symbol changes its position. The application runs locally in browser workers and requires no application backend.

<p align="center">
  <img src="tests/e2e/visual.spec.ts-snapshots/workbench-light-visual-linux.png" width="1200" alt="The editor showing the Inspection rover architecture, with files and named views in the left Explorer and the model in the central workspace" />
</p>

<p align="center"><em>Inspection rover: connected assemblies, declared component values and typed interfaces.</em></p>

Explorer has independent Files, Views, Documents and Model sections. Fold a section to make room without losing its state; the header Explorer toggle shows or hides the sidebar. New view and model expand/collapse actions remain separate from section toggles. Diagram selection reveals the Model owner chain without moving keyboard focus away from the diagram. Section expansion lasts for the current session and is not saved in project files. Model representation labels wrap to the pane width. High-contrast mode retains a selection marker separate from keyboard focus; reduced motion follows system preferences. See [verification](docs/verification.md) for targeted accessibility coverage and limits.

## Features

- **Add project files.** Use Files → Add file to create or import a `.sysml` draft without replacing the open project. Apply validates the complete source set; failed validation retains the previous model and every draft.
- **Expand diagrams.** Maximize diagram temporarily hides the surrounding tools; Restore diagram layout returns them. Fullscreen diagram uses browser fullscreen where supported; Escape exits browser fullscreen. Both retain the camera, selection and drafts.
- **Edit highlighted SysML source.** CodeMirror provides line numbers, bracket matching/closing, indentation, find/replace and draft undo/redo. Apply or discard changes, undo/redo accepted source transactions, and keep the last valid model when a draft fails validation.
- **Query the draft model.** Request engine-backed completion, symbol information and project-file definitions against the complete current source set.
- **Inspect requirement graphs.** Browse requirement definitions/usages, declared identifiers and documentation, typing, hierarchy and positive/negated satisfaction links. Follow exact source declarations; diagram links do not report executed test results.
- **Read authored attribute values.** See source expressions on attribute nodes, general-view card previews and effective structural compartments, with full expressions and provider declarations in the Inspector. Unresolved binding or precedence cases are explained rather than displayed as calculated values.
- **Open source-defined views.** Navigate named SysML views independently of the active source file. Inspect nested and inherited parts, typed inherited ports and resolved connection endpoints.
- **Read generated documents.** Open document definitions (`part def` specializations of `DocumentQueries::Document`) next to named views. The embedded OpenSysML engine plans, evaluates and renders them; headings, table rows and inline references reveal their source declarations, and `Diagram` blocks mount the editor’s native view renderer.
- **Navigate source issues.** Open an issue’s reported file and line in the source editor. Missing or stale locations are explained while drafts and the last valid diagram are retained.
- **Browse the model hierarchy.** Expand packages, definitions and declared members in the Model tree. Selection updates the current element; **Inspect selection** opens the bottom inspection panel. Inspect type/kind labels; use arrow keys, type-ahead and Enter/Space to navigate and select.
- **Review graphical changes.** Rename parts, create native views, add typed part usages and connect compatible directed ports through an exact source-change preview.
- **Preserve compatible layouts.** Keep verified symbol positions across supported edits, including inactive views. Unsafe identity mappings are reported and arranged again.
- **Keep projects portable.** Download applied source, unfinished drafts and compatible diagram positions together; reopen the bundle or import multiple SysML files.
- **Recover unfinished work.** Inspect the saved copy’s time, files, draft status and source sizes before restoring or discarding local browser recovery. Competing-tab conflicts explain that Retry only inspects the saved copy and keeps the current project open.
- **Arrange your workspace.** Keep the model central, open source on the right and inspection below, or focus a single surface. Independent panel toggles, maximise/restore and keyboard-resizable dividers preserve editor and camera state. Properties, Relationships and Issues share the bottom dock.
- **Choose your appearance.** Use Light, Dark or Follow system, six diagram palettes and custom muted element colors. Theme and panel preferences stay in the browser.

Structural, native requirement and bounded action/state workflows have real-engine browser coverage. Use-case, mixed, sequence and geometry renderers remain unavailable; behavior diagrams do not execute or simulate models. Generated documents are read-only: there is no inline text editing, publication or Flexo MMS export, and PDF/AsciiDoc output is unavailable in the browser. See [capabilities and limits](docs/capabilities.md) and [local verification](docs/verification.md) for the implemented scope.

In the source editor, use **Ctrl+F** / **Cmd+F** for find/replace and **Ctrl+Z** / **Cmd+Z** for draft editing undo; **Ctrl+Y** / **Cmd+Shift+Z** redo draft edits. **Tab** moves focus out of the editor. Toolbar **Undo source** / **Redo source** operate on accepted model revisions. Highlighting is lexical; the pinned engines still validate source when you apply it. Use **Ctrl+Space** for engine-backed completion, **F1** for symbol information and **F12** for project-file definitions; pointing at a symbol also requests hover information. Queries use the complete current draft source set. Unsupported completion edits and stale replies are rejected. **Format source** updates the current draft; applying remains explicit. Inline diagnostics remain future work.

**Arrange Source and Model:** the panel controls independently toggle Explorer, right-side Source and bottom inspection. Focus model temporarily hides supporting panels; Restore workspace returns to the previous layout. Each panel can maximise, restore and close. Source only / Source + Model / Model only remain available. At narrow widths source stacks below the model and Explorer yields space while source is open. Panel preferences stay in the browser, independently of portable project files.

**Browse with tabs:** named views, temporary explorations, requirements representations and documents open workspace tabs. Source files have their own tab strip. Closing a tab retains project drafts; one tab remains open in each strip. Switching source files retains their draft undo and scroll state until source is replaced or the project changes. Workspace tabs and model back/forward history are session-local. Project overview and Explore selection use the existing supported exploration scopes; no hidden view declarations are authored. Use the scope breadcrumb to choose another package or part; the adjacent Ownership overview/Structure control changes its presentation. Scope details are shown once, and the chooser opens on demand. The home icon opens Project overview. Source history, Apply/Discard and language actions remain in the Source header. A Draft badge beside a filename describes that file only, while Apply/Discard affect all project source drafts.

**Read inspection values:** select an element and choose **Inspect selection**. Declared expressions are visible in value cards; expand **Declaration details** for their declaration and provider. These are authored expressions, not evaluated values. Explorer section counts include collapsed model descendants.

**Read large views:** large authored trees and interconnections open at a readable scale when fitting the whole graph would reduce zoom below 60%. Pan to continue, choose **Fit view** for an overview, or select a diagram occurrence and choose **100%** to read it. These camera actions preserve source and saved symbol positions.

## Quick start

### 1. Install and run

Use **Node.js 26.3.1** from [`.nvmrc`](.nvmrc) and **npm 11.16.0**. From the repository root:

```bash
npm ci
npm run dev -- --host 127.0.0.1
```

Open the URL printed by Vite. The first dev/build verifies and prepares checksum-pinned browser engines. It needs network access, `tar` and disk space for the Go build cache. Preparation detects a local Go 1.27.3 install (`SYSML_GO` overrides detection); without one, Linux x64 and macOS arm64 download the pinned Go 1.27.3 toolchain into ignored `sandbox/`, and other platforms require `SYSML_GO` pointing at that Go version's binary. Later runs verify and reuse prepared assets. See [engine preparation](engine-bridge/README.md).

Vite excludes generated `sandbox/` contents and prepared `static/vendor/` binaries from development watching; app sources remain watched. If an older dev process reported `ENOSPC` from those directories, restart it with the current configuration.

### 2. Open the app or try an example

The landing page offers **Open app** and **Try an example**. `/app` opens a project launcher with **New project**, **Open files or project**, **Load example** and **Local recovery**. No model loads implicitly. New projects stay marked modified until downloaded.

Choose **Load example** to open the **Inspection rover** in **Model only** arrangement. Six source files describe four connected assemblies, declared component values, an inspection mission, operating states and quantitative requirements.

Explore the named views **architecture → mission → lifecycle → requirements → definitions**. Choose **Guide** in the project header for a tour of the editor controls. The opening diagram includes a 480 Wh battery, two distinct drives, lidar, controller, camera and radio. Declared values, successions and satisfaction links are model content; the app does not execute or simulate them.

1. Open a named view in Explorer or use **Open workspace tab** (+). Switch opened views, project-wide Requirements/Traceability, and documents in the single workspace tab strip.
2. Choose **Show Source** to open source on the right; selecting a file keeps the active diagram open. Choose **Inspect selection** when you need element details.
3. Edit source and choose **Apply source**. Invalid drafts retain the applied model and appear in **Issues**.
4. Choose **Download project** to preserve sources and arranged view geometry.

[Take the rover tour](examples/inspection-rover/README.md). The launcher offers **New project**, **Open files or project**, and the rover example. The compressor sources remain in the example library for explicit imports and regression coverage.

### Inspect and build a named view

In a named diagram, click its representation label (for example, **Structure** or **Overview tree**), or choose **Inspector → Relationships → View scope**. The inspector separates the subjects selected by OpenSysML from the nodes and edges in its rendering. A single exposed definition can expand into several nodes. Search by qualified name or file, narrow the results by namespace, and select a linked name to inspect it. The file button reveals the declaration when the corresponding source is unchanged.

Choose **New view** in Explorer or **New view of selection** in Properties. Pick a source package, representation and one or more exposures. Use **Subject only** and **Direct members** in separate rows to show a definition and its children. For a general view, choose a filter and check the generated SysML.

**Review source** evaluates the candidate and compares its subjects with the open view when both report qualified names. **Preview diagram** opens a read-only rendering for supported, nonempty results. **Edit view** returns to the controls. **Apply change** commits the reviewed source locally and opens the new view. Cancel leaves the project unchanged.

### 3. Try graphical authoring

Use **Open** to select both SysML files from [`examples/assembly/`](examples/assembly/), then open `structure`:

- Select a part in Model or the diagram to review a rename.
- Choose **New part** in the diagram or **New part in selection** in the Inspector. Select an owner, name and existing part definition, then review and apply the change.
- Choose **Connect ports**, or select a directed port and choose **Connect selected port**. Select compatible usage-qualified endpoints, then review and apply the connection.
- Use source undo/redo, switch views and download/reopen the project to continue working.

Connection creation currently requires explicit compatible directions and identical resolved port types. Conjugated and ambiguous endpoint paths are unavailable for graphical creation. [Authoring workflow and supported subset](docs/architecture/graphical-authoring.md).

### 4. Inspect requirements and source

Choose **Requirements table** above the diagram to browse applied requirement identifiers, documentation and declared links; search or sort the rows and export CSV. **Traceability matrix** shows satisfaction or verification declarations against linked elements, including explicitly negated links. These are read-only views, not executed verification results. Inspect a requirement row or select a diagram link and choose **Inspect selection** to open its details. Choose **Open source** there to navigate to its declaration; apply or discard a changed draft in that file first.

In the source pane, **Find references** (also Shift+F12) lists project reference locations. **Format source** formats the current draft with Toolkit. Formatting supports local editor undo; **Apply source** validates and accepts it into source history. Failed or stale queries retain your work.

## Examples

Open all `.sysml` files from one example folder together. Each project has its own named views and recorded visual targets.

| Project                                                                                                                                                                 | Explore                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [Smart air workshop](examples/air-compressor/README.md)                                                                                                                 | A complete nine-file example spanning structure, requirements, behavior and geometry; a legacy import and regression fixture |
| [Nested assembly](examples/assembly/)                                                                                                                                   | Nested ownership, repeated usages, inherited ports, a connection and reference notation; the focused authoring fixture       |
| [Parts](examples/parts/), [ports](examples/ports/) and [packages](examples/packages/)                                                                                   | Shared definitions, usage contexts, conjugation, imports and exposure                                                        |
| [Requirements](examples/requirements/), [use cases](examples/use-cases/), [actions](examples/actions/), [states](examples/states/) and [sequences](examples/sequences/) | Source constructs and named views, including explicit unavailable-renderer cases                                             |
| [Complete example library](examples/README.md)                                                                                                                          | Comments, documentation, filters, empty views and per-view support gaps                                                      |

Engine evaluation, application rendering and intended visual quality are recorded separately. Passing an example does not establish full SysML v2 conformance.

Read generated documents from Explorer with source-linked content and embedded native named views. Documents are read-only; editing, PDF export and publication remain follow-ups.

## Modeling engines

The editor uses both OpenSysML and SysML Toolkit locally as WebAssembly in disposable browser workers:

| Engine        | Role in this editor                                                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenSysML     | Parses and validates source, resolves declarations and types for model inspection, and evaluates named SysML views into semantic diagram data.           |
| SysML Toolkit | Proposes source transformations for rename, new view, new part and connect ports, returning edit evidence used to preserve compatible diagram positions. |

- **Apply source:** OpenSysML parses and validates the edited source; affected views are reevaluated.
- **Graphical authoring:** Toolkit proposes a source change, OpenSysML validates the complete result, and the workspace checks the command's intended outcome before review and acceptance.
- **Move symbols:** only presentation geometry changes; moving a symbol does not transform semantic source.

React Flow draws the interactive diagrams and ELK supplies automatic layout. The workspace owns drafts, transaction acceptance, undo/redo and layout-preservation rules. See [engine pins, preparation and provenance](engine-bridge/README.md) and the [workspace architecture](docs/architecture/README.md).

## Projects and workspace

Use **Projects** to return to the launcher and **Resume project** to continue. The live workbench stays mounted while you browse the launcher or landing page, retaining source drafts, accepted history, selection and diagram state. A full reload starts at the launcher; existing browser recovery is offered explicitly. Landing and app share one appearance preference controller.

Models without named views open a temporary project overview. Choose **Explore model** in the diagram’s view selector to browse project/package scopes or an explicit part definition/usage, with separate scope and representation controls and a full qualified scope caption. Overview boxes show package/ownership hierarchy; parallel declarations have separate relationship labels. Exploration uses applied source, preserves drafts and saved named-view positions, and does not persist its scope or allow graphical edits. Typed usages do not automatically expand their type’s internals. Folder write-back remains planned. Imported files are local copies. The [optional Flexo gateway](#open-a-local-copy-from-flexo) reads a selected branch commit.

**Download project** saves one `.sysml-project.json`; **Open** accepts that bundle or multiple `.sysml` files. Downloads do not write back to the imported folder. **Local recovery** keeps one recovery copy in this browser using IndexedDB, including applied source, unapplied drafts, diagram positions and the active file/view. On reload, choose **Restore recovery** or **Discard recovery** before new work can replace that copy. The dialog can disable local saving or retry storage failures. Browser storage can be cleared; retain downloaded projects as portable backups. Restored work remains modified until downloaded. With saving enabled, returning to a clean project clears this session’s older recovery; a competing tab cannot silently overwrite a newer copy.

| Data                                                             | Where it lives                                              |
| ---------------------------------------------------------------- | ----------------------------------------------------------- |
| Applied source, unapplied drafts and compatible symbol positions | Downloaded project bundle                                   |
| Unfinished project plus active file/view                         | One local IndexedDB recovery copy; explicit restore/discard |
| Theme, palette, custom colors and panel arrangement              | Browser preferences; separate from project content          |
| Undo history, selection and camera                               | Current session; not restored from the project bundle       |

Drag a divider or focus it and use arrow keys to resize a panel. Use the header toggles to reopen collapsed tools, open **Issues** from the footer, or use **Workspace layout** to reset the arrangement. Below 900 px, the source/diagram split becomes vertical. [Panel behavior](docs/architecture/workbench-layout.md).

Use **Appearance** for Light/Dark/System, palettes and custom muted fills. Preferences never modify source, project files or model undo history. [Design system](docs/design-system.md).

## Development

Use the committed npm lockfile and the Node version in `.nvmrc`.

If `just` is installed, the root `justfile` provides shortcuts for the npm scripts. Run `just` to list commands:

```bash
just install                        # npm ci
just dev --host 127.0.0.1
just check
just build
just install-browser
just test-e2e --project=functional --grep 'downloads and reopens'
just preview --host 127.0.0.1
```

Script names containing colons use hyphens in recipes: `just engines-prepare`, `just check-architecture`, `just examples-index`, `just test-examples` and `just test-e2e`. Recipes with arguments forward them to the underlying command, preserving quoted values. Node selection and npm scripts remain unchanged; `just` is optional.

```bash
npm run check                       # formatting, architecture, types and unit checks
npm run build                       # prepare engines and build static output
npm run audit                       # strict audit with documented expiring dev exception
npx playwright install chromium
npm run test:e2e                    # fresh build, real engines and visual comparisons
npm run preview -- --host 127.0.0.1
```

PR CI runs all fast checks plus the critical browser workflows, adding visual comparisons for code changes. Full browser coverage runs weekly, manually and for release/main/hotfix PRs and pushes. Run `npm run test:e2e -- --project=functional --grep @critical` to reproduce the smaller browser gate; `npm run test:e2e` still runs everything. See [CI coverage](docs/testing.md#ci-coverage) for selection and deferred coverage.

Functional checks can use installed Chrome with `PLAYWRIGHT_BROWSER_CHANNEL=chrome npm run test:e2e -- --project=functional`. Visual comparisons always use bundled Chromium and reviewed platform-specific baselines. The browser suite starts its own fresh production server; port **4175** must be free. See [browser testing and baseline review](docs/testing.md).

Production hosting must serve `index.html` for direct `/app` navigation while retaining normal asset paths; use the SPA fallback for your hosting provider. `/app/?example=1` is canonicalized to `/app` before the explicitly requested example opens, and reload does not repeat that opening action.

For example changes, run `npm run test:examples`; use `npm run examples:index` after updating the catalog. `npm run format` formats owned source and docs; `npm run lint` checks formatting, the ESLint React hooks and complexity rules, and architectural imports. Existing violations are recorded in `eslint-suppressions.json`; remove entries with `npx eslint . --prune-suppressions` as the code is fixed rather than adding new ones. Keep temporary files, reports and captures under ignored `sandbox/`.

## Documentation

Start with the [documentation index](docs/README.md) for current capabilities, architecture contracts, design conventions, testing evidence and planned work. Engine preparation and provenance live in the [engine guide](engine-bridge/README.md); model fixtures and visualization targets live in the [example library](examples/README.md).

## Scope

This implementation supports a bounded source/structure editing workflow. It does not claim complete SysML v2 language, notation, execution or interchange conformance. Owned-port boundary notation, effective conjugated directions, behavior renderers and broader editing commands remain explicit gaps.

## Open a local copy from Flexo

The local gateway compresses large browser engines and scripts when the browser accepts gzip. Browsers can revalidate public build assets. The launcher and Flexo API responses retain `Cache-Control: no-store`.

On a trusted, single-user machine, build the editor with `npm ci` and `npm run build`. Supply a short-lived, read-only bearer token in the server process environment as `FLEXO_TOKEN`. Never put it in a browser URL, a Vite variable or a tracked file. Run `npm run preview:flexo` and visit `http://127.0.0.1:4180/app`. The ordinary static build and preview do not connect to Flexo.

The optional Node server expects the Flexo SysML v2 API with generated notation enabled at `http://127.0.0.1:8083`. Use `FLEXO_URL` for another HTTP or HTTPS port on 127.0.0.1 and `FLEXO_PORT` to change the editor port. Both services must stay on loopback. Local processes that can access the editor port can read data with the gateway's permissions. Do not expose this service on a shared network. Stop it with Ctrl+C.

1. Choose **Open from Flexo**, select the project and branch, and check the commit ID and element count. A new selection resolves the branch head once and reads each element page and the generated text from that commit.
2. Choose **Open local copy** to import `generated.sysml`. The editor checks the source before replacing the current model. If the current project has unsaved changes, download it first or decline replacement.
3. Edit locally and use **Download project**. Flexo stays unchanged. Browser recovery can store a local copy. The project header shows the session's source branch and commit. The downloaded file preserves the editor project, not the repository connection or server IDs as a separate record.

This import is limited to Flexo's UUID-based API, up to 1,000 pages and 50,000 entries per collection, 16 MiB per JSON response and 5 MiB of UTF-8 source. The default page size is 100 (override with `FLEXO_PAGE_SIZE` from 1 to 100). A read times out after 30 seconds. Generated notation may omit original file boundaries, comments, diagram positions and unsupported data. A successful import does not establish a lossless round trip.

For publication and identity preservation, see the [integration research](docs/research/openmbee-flexo-mms.md) and [roadmap](docs/next-steps.md#4-flexo-checkout-then-reviewed-publication) for the proposed direction.

## Contributing

The default branch, `develop`, holds ongoing sandbox work. Feature PRs target `develop`; releases and hotfixes follow the [Git Flow workflow](docs/git-workflow.md). `main` requires a code-owner approval and passing CI.

Start with the [contribution guide](CONTRIBUTING.md), [architecture](docs/architecture/README.md) and the acceptance criteria in [next steps](docs/next-steps.md). Keep changes focused, preserve license/provenance notices and request approval before adding production dependencies. Use the [project repository](https://github.com/Open-MBEE/sysml_view_editor) for bugs and feature requests.

## Security

Report suspected vulnerabilities privately to repository maintainers following the [security policy](SECURITY.md). Keep credentials, personal workstation details and private models out of public reports and captures.

## License

Released under the [Apache License, Version 2.0](LICENSE). Reused engine sources, UI primitives, fonts and other assets retain their [copyright and provenance notices](NOTICE).
