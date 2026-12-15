# Contributing

Start with the [documentation index](docs/README.md), [current capabilities](docs/capabilities.md) and [next steps](docs/next-steps.md). Source/assembly editing, read-only model exploration, requirements inspection and generated documents are implemented within their documented limits. Follow [next steps](docs/next-steps.md) for remaining work and the [exploration acceptance criteria](docs/architecture/model-exploration.md#first-implementation-slice) when extending that workflow. Before extending semantic editing, read the [authoring limits](docs/architecture/graphical-authoring.md) and [identity policy](docs/architecture/identity-reconciliation.md).

## Get started

Use Node 26.3.1 from `.nvmrc` and npm 11.16.0. Run commands from the repository root:

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

The app opens the project launcher. Choose **Load example** or open local source files. Try opening a named view, applying source, reviewing a part rename, undoing it, and downloading/reopening the project before changing those workflows. The [README](README.md#development) explains engine preparation, prerequisites and browser setup.

Choose a focused user task with a small, non-sensitive SysML fixture. Bug reports should include the input, reproduction steps, expected and observed behavior, browser and relevant engine versions. For feature work, explain the user workflow and acceptance criteria. Discuss changes to public module interfaces, project formats, engine pins or modeling semantics in an issue before broad implementation. Documentation, accessibility improvements and reproducible bug fixtures are useful contributions too.

## Complete a vertical slice

A semantic command belongs in `workspace/editing/` and follows prepare → transform → validate → check postconditions → accept. Add the engine mapping under its adapter and expose the command through the workbench. Add failure, stale-revision and preservation cases alongside the successful fixture. Diagram, keyboard and property entry points share that command.

A renderer consumes evaluated artifacts and their correspondence. Record unsupported constructs explicitly. Keep symbol geometry separate from source semantics and retain accessible names and keyboard access for controls.

For interface changes, follow the [design system](docs/design-system.md), use the shared shadcn primitives and extend existing semantic tokens. Appearance preferences stay outside model transactions and project files. Review registry updates and new dependencies before adding them.

Keep views understandable: one named-view list, a contextual creation action and advanced settings when needed. Opening an existing view does not require a new declaration. Keep file paths, semantic ownership and graphical nesting distinct.

Preserve unsupported source constructs, comments and unrelated formatting during graphical edits. Use recorded identity/correspondence for source navigation and layout reconciliation; do not infer identity from labels or screen positions. When an engine cannot provide a safe transformation or mapping, retain the source and report the limitation.

Schemas live with the module that owns the contract. Infer the TypeScript data type from its TypeBox schema. Validate unknown input without coercion; enforce semantic relationships in the workspace. Test malformed and future-version input when changing persisted or transported data.

## Update the changelog

For each change targeting `develop`, add a short bullet under **Pending deployment** in the [changelog](CHANGELOG.md). Describe what changed for users or contributors. Link the PR when its number is available. A PR that only records a deployment needs no pending entry.

After verifying the hosted sandbox, open a documentation PR against `develop`. Move only the bullets included in the deployed commit into a new dated section above the previous deployment. Link the exact deployed commit and summarize the live checks that passed. Leave later changes pending. If multiple deployments happen on one day, give each its own heading and commit link.

## Review and checks

Start feature and documentation branches from `develop` and target `develop` in a focused pull request. Integration requires passing CI and resolved conversations, with zero mandatory approvals. Promotions to `main` require one code-owner approval plus CI. Follow [the Git Flow workflow](docs/git-workflow.md) for release/hotfix origins, merge-back and tagging. Run `npm run check`, `npm run build` and browser scenarios appropriate to the change. CI runs these checks against the pinned engines; local success is not evidence that hosted CI passed. Include exact results and skipped checks in the PR template. Keep examples, capabilities and setup instructions consistent with behavior.

```sh
npm run check
npm run build
npx playwright install chromium
npm run test:e2e
```

For an installed Chrome, use `PLAYWRIGHT_BROWSER_CHANNEL=chrome npm run test:e2e -- --project=functional`. Browser tests build current source and exercise the real WASM engines. Visual comparisons use bundled Chromium and reviewed baselines; follow [the browser testing workflow](docs/testing.md) for focused runs and baseline review. Controlled engine responses in unit tests establish workspace behavior, not engine conformance. Run checks appropriate to the change; explain skipped checks, including browser tests for documentation-only changes.

A change is ready for review when its acceptance criteria are demonstrated, affected failure/preservation cases have evidence, documentation matches the behavior, and compatibility effects are recorded. Add regressions for meaningful behavioral changes. For UI changes, check keyboard access, focus, both themes and supported palettes. Describe limitations explicitly rather than implying broader SysML support.

Preserve licenses and provenance for reused source. Dependency additions need maintainer agreement. Use the existing npm lockfile; never bypass peer-dependency resolution or machine package-manager guards.

Preserve unrelated working-tree changes and keep temporary files under ignored `sandbox/`. Use clear Conventional Commit messages and the repository PR template; stage explicit paths. Never include credentials or private models in a contribution.

Before dependency changes, commits, pushes or remote operations, inspect Git status and verify the checkout, Git identity, SSH agent and remote. Run any context checks configured for your environment; machine-specific setup belongs in local configuration. Commits and pushes require user authorization in agent-assisted sessions. Follow the [public-content guidance](SECURITY.md#public-content) before publishing files or captures.

## Maintainer responsibilities

Maintainers review semantic and format changes, publish release notes, document compatibility and arrange release/security ownership through repository access. This initial foundation does not establish an external governance agreement, upstream acceptance, formal language conformance or a release-support commitment.
