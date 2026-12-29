# Documentation

OpenMBEE View Editor is a sandbox browser workspace for SysML v2 source and named views. This index separates current behavior, implementation contracts and planned work. Setup and everyday use live in the [project README](../README.md).

## Start here

| Guide                                      | Purpose                                                          |
| ------------------------------------------ | ---------------------------------------------------------------- |
| [Capabilities and limits](capabilities.md) | What the application supports today                              |
| [Next steps](next-steps.md)                | Current priorities and the gates for future work                 |
| [Architecture](architecture/README.md)     | Module ownership, engine boundaries and transaction rules        |
| [Design system](design-system.md)          | Shared shadcn controls, themes and UI conventions                |
| [Testing](testing.md)                      | Running checks, reviewing baselines and diagnosing failures      |
| [Verification](verification.md)            | Latest recorded results, regression evidence and coverage limits |
| [Git workflow](git-workflow.md)            | Branches, PR targets and release integration                     |

## Implementation contracts

| Guide                                                                       | Purpose                                                                                  |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [Application shell](architecture/application-shell.md)                      | Landing, launcher, navigation and session preservation                                   |
| [Workbench layout](architecture/workbench-layout.md)                        | Panels, toolbar alignment, model tree and editor lifetime                                |
| [Source editing and recovery](architecture/source-assistance-recovery.md)   | Draft queries, issue navigation and browser recovery                                     |
| [Structural views](architecture/structural-views.md)                        | Hierarchy, ports, connections and geometry projection                                    |
| [Requirements and satisfaction](architecture/requirements-views.md)         | Native graphs, identifiers/docs, relationship polarity, source reveal and bounded limits |
| [Graphical authoring](architecture/graphical-authoring.md)                  | Reviewed semantic commands and supported endpoint rules                                  |
| [Identity and layout preservation](architecture/identity-reconciliation.md) | Identity domains, verified edits and conservative invalidation                           |
| [Project format](architecture/project-format.md)                            | Portable version-1 data and compatibility rules                                          |

- [Read-only requirements data](architecture/requirements-data.md): source-bound tables, matrices, CSV and preservation rules.
- [OpenSysML 0.12 compatibility](research/opensysml-0.12-compatibility.md): ported overlay seams and real-worker evidence.

## Planned work and research

- [Model-first redesign assessment](design/redesign-implementation-plan.md): Stitch reference, existing component reuse, staged panel/tab/navigation changes and preservation gates. [Brand and styling specification](design/DESIGN.md).

- [OpenMBEE brand-guide review](research/openmbee-brand-review.md): PR #53 scope, corrected brand-mark attribution, screenshot inspection and verification limits.

- [November stabilization review](research/stabilization-2026-11.md): open PR dispositions, CubeSat timeout replay, issue reconciliation and remaining investigation boundaries.

- [Workbench product design](design/workbench-product-decisions.md): agreed navigation, arrangement and pane-header direction, staged issues and preservation gates.

- [Model exploration](architecture/model-exploration.md): bounded read-only browsing without authored views and its remaining opening/persistence work.
- [Exploration engine investigation](research/automatic-exploration-contract.md): pinned renderer/WASM evidence and the next contract boundary.
- [Flexo MMS integration](research/openmbee-flexo-mms.md): see [local read-only import](../README.md#open-a-local-copy-from-flexo) for current behavior and the research for unresolved interchange and concurrency questions.

Related sources: [domain glossary](../CONTEXT.md), [engine preparation and provenance](../engine-bridge/README.md), [example library](../examples/README.md), [contribution guide](../CONTRIBUTING.md).

Keep current behavior in capabilities and owning contracts; put future acceptance criteria in the roadmap or exploration plan. Verification records observations, not promises. Superseded milestone narratives remain available in Git history rather than parallel archive documents. Local `sandbox/` evidence paths are ignored artifacts and may be absent from another checkout.
