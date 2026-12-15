import {
  validateRequirementsResult,
  type RequirementsEngine,
} from './requirements';
import {
  readExplorationRequest,
  validateExploration,
  type ExplorationEngine,
  type ExplorationRequest,
  type ExplorationResult,
} from './exploration';
import {
  sameSources,
  sourceDigest,
  validateDocuments,
  type AppliedModel,
  type Diagnostic,
  type ModelSnapshot,
} from './project';
import {
  checkPostconditions,
  readSemanticCommand,
  type EditProposal,
  type SemanticCommand,
  type SemanticEngine,
  type TransformationEngine,
} from './editing';
import { serializeProject, type ProjectBundle } from './persistence';
import { validateEvaluation, type EvaluatedView, type Point } from './views';
import {
  viewProblem,
  verifyViewEdit,
  checkViewResult,
} from './editing/view-builder';
import { createHistory } from './history';
import {
  verifyTransformation,
  verifyCreationEdit,
  sourceSplices,
  type Splice,
} from './editing/evidence';
import {
  reconcileView,
  remapName,
  type LayoutNotice,
} from './views/reconciliation';
import {
  validateCreation,
  validateConnection,
  checkConnectionResult,
} from './editing/structure';
import {
  validateDocumentDefinitions,
  validateRenderedDocument,
  documentDiagnostics,
  type DocumentEngine,
  type RenderedDocument,
} from './documents';

export interface WorkspaceState {
  readonly project: ProjectBundle | null;
  readonly model: AppliedModel | null;
  readonly revision: number;
  readonly busy: boolean;
  readonly dirty: boolean;
  readonly unapplied: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly diagnostics: readonly Diagnostic[];
  readonly diagnosticDocuments: ProjectBundle['documents'];
  readonly view: EvaluatedView | null;
  readonly exploration: ExplorationResult | null;
  readonly renderedDocument: RenderedDocument | null;
  readonly layoutNotices: readonly LayoutNotice[];
}
interface Accepted {
  project: ProjectBundle;
  model: AppliedModel;
}
function immutable<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) immutable(child);
    Object.freeze(value);
  }
  return value;
}
export function createWorkspace(dependencies: {
  semantic: SemanticEngine;
  transformations: TransformationEngine;
  exploration?: ExplorationEngine;
  requirements?: RequirementsEngine;
  documents?: DocumentEngine;
}) {
  let state: WorkspaceState = immutable({
    project: null,
    model: null,
    revision: 0,
    busy: false,
    dirty: false,
    unapplied: false,
    canUndo: false,
    canRedo: false,
    diagnostics: [],
    diagnosticDocuments: [],
    view: null,
    exploration: null,
    renderedDocument: null,
    layoutNotices: [],
  });
  const listeners = new Set<(value: WorkspaceState) => void>();
  const history = createHistory<Accepted>();
  const proposals = new Map<string, EditProposal>();
  let generation = 0,
    proposalSequence = 0,
    disposed = false,
    controller: AbortController | undefined;
  let saved = '';
  function publish(patch: Partial<WorkspaceState>) {
    const next = { ...state, ...patch };
    state = immutable({
      ...next,
      unapplied:
        !!next.project &&
        !sameSources(next.project.documents, next.project.drafts),
      dirty: !!next.project && serializeProject(next.project) !== saved,
      canUndo: history.canUndo,
      canRedo: history.canRedo,
    });
    for (const listener of listeners) listener(state);
  }
  function alive() {
    if (disposed) throw new Error('Workspace has been disposed.');
  }
  function begin() {
    alive();
    controller?.abort();
    controller = new AbortController();
    const token = ++generation;
    publish({ busy: true });
    return { token, signal: controller.signal };
  }
  function current(token: number) {
    if (disposed || token !== generation)
      throw new Error('Operation is stale; current project was retained.');
  }
  function finish(token: number) {
    if (!disposed && token === generation) publish({ busy: false });
  }
  function accepted(): Accepted {
    if (!state.project || !state.model)
      throw new Error('Open a project first.');
    return { project: state.project, model: state.model };
  }
  function writable() {
    alive();
    if (state.busy || state.unapplied)
      throw new Error(
        'Finish the current operation and apply or discard drafts first.',
      );
    return accepted();
  }
  function validate(model: ModelSnapshot) {
    if (
      !model.modelHash ||
      model.diagnostics.some((item) => item.severity === 'error')
    )
      throw new Error('Source has errors; the last applied model is retained.');
  }
  async function parse(
    documents: ProjectBundle['documents'],
    signal: AbortSignal,
  ) {
    const model = await dependencies.semantic.parse(documents, signal);
    if (model.diagnostics.some((item) => item.severity === 'error')) {
      if (!signal.aborted)
        publish({
          diagnostics: model.diagnostics,
          diagnosticDocuments: documents,
        });
      validate(model);
    }
    validate(model);
    if (model.documents)
      validateDocumentDefinitions(model.documents, documents);
    return { ...model, sourceHash: await sourceDigest(documents) };
  }
  function restore(
    value: Accepted,
    layoutNotices: readonly LayoutNotice[] = [],
  ) {
    proposals.clear();
    publish({
      project: value.project,
      model: value.model,
      revision: state.revision + 1,
      view: null,
      exploration: null,
      renderedDocument: null,
      diagnostics: value.model.diagnostics,
      diagnosticDocuments: value.project.documents,
      layoutNotices,
    });
  }
  async function reconcile(
    before: Accepted,
    model: AppliedModel,
    documents: ProjectBundle['documents'],
    edits: readonly Splice[],
    signal: AbortSignal,
    command?: SemanticCommand,
  ) {
    const presentations: Record<
      string,
      ProjectBundle['presentations'][string]
    > = {};
    const layoutNotices: LayoutNotice[] = [];
    for (const [oldId, presentation] of Object.entries(
      before.project.presentations,
    )) {
      const id = remapName(oldId, command);
      try {
        if (
          presentation.sourceHash !== before.model.sourceHash ||
          presentation.modelHash !== before.model.modelHash
        )
          throw new Error(
            'Saved layout no longer matches the applied revision.',
          );
        if (
          !model.elements.some(
            (item) => item.id === id && item.kind === 'viewUsage',
          )
        )
          throw new Error('View declaration was removed.');
        const oldView = validateEvaluation(
          await dependencies.semantic.evaluate(
            before.project.documents,
            before.model.modelHash,
            oldId,
            signal,
          ),
          before.model.modelHash,
          oldId,
          before.project.documents,
        );
        const newView = validateEvaluation(
          await dependencies.semantic.evaluate(
            documents,
            model.modelHash,
            id,
            signal,
          ),
          model.modelHash,
          id,
          documents,
        );
        const mapped = reconcileView({
          oldView,
          newView,
          presentation,
          before: before.model,
          after: model,
          edits,
          command,
        });
        presentations[id] = mapped.presentation;
        layoutNotices.push(mapped.notice);
      } catch (error) {
        if (signal.aborted) throw error;
        layoutNotices.push({
          view: id,
          retained: 0,
          invalidated: Object.keys(presentation.positions).length,
          reason:
            error instanceof Error
              ? error.message
              : 'Layout could not be reconciled.',
        });
      }
    }
    return { presentations, layoutNotices };
  }
  function moveSymbols(positions: Readonly<Record<string, Point>>) {
    alive();
    const { project, model } = accepted();
    const view = state.view;
    if (
      state.busy ||
      state.unapplied ||
      view?.status !== 'complete' ||
      !view.artifact
    )
      throw new Error(
        'Choose an available symbol in the current applied view.',
      );
    const moved: Record<string, Point> = {};
    for (const [symbol, position] of Object.entries(positions)) {
      if (!view.artifact.nodes.some((node) => node.id === symbol))
        throw new Error(
          'Choose an available symbol in the current applied view.',
        );
      if (
        !Number.isFinite(position.x) ||
        !Number.isFinite(position.y) ||
        Math.abs(position.x) > 1e7 ||
        Math.abs(position.y) > 1e7
      )
        throw new Error('Invalid position.');
      moved[symbol] = { ...position };
    }
    // Source revision alone cannot protect a proposal from newer geometry.
    proposals.clear();
    publish({
      project: {
        ...project,
        presentations: {
          ...project.presentations,
          [view.view]: {
            sourceHash: model.sourceHash,
            modelHash: model.modelHash,
            positions: {
              ...project.presentations[view.view]?.positions,
              ...moved,
            },
          },
        },
      },
    });
  }
  return {
    snapshot: () => state,
    async requirements(signal?: AbortSignal) {
      alive();
      const { project, model } = accepted();
      if (!dependencies.requirements)
        throw new Error('Requirements inspection is unavailable.');
      const result = await dependencies.requirements.requirements(
        project.documents,
        model.modelHash,
        signal,
      );
      if (
        disposed ||
        signal?.aborted ||
        state.model !== model ||
        state.project?.documents !== project.documents
      )
        throw new Error(
          'Requirements response is stale; current project was retained.',
        );
      return validateRequirementsResult(
        result,
        model.modelHash,
        project.documents,
      );
    },
    cancelPending() {
      alive();
      controller?.abort();
      generation++;
      proposals.clear();
      publish({ busy: false });
    },
    subscribe(listener: (value: WorkspaceState) => void) {
      alive();
      listeners.add(listener);
      listener(state);
      return () => {
        listeners.delete(listener);
      };
    },
    async open(project: ProjectBundle, options: { unsaved?: boolean } = {}) {
      // Round-trip through the format reader before accepting caller-owned data.
      const candidate = JSON.parse(serializeProject(project)) as ProjectBundle;
      const { token, signal } = begin();
      try {
        const model = await parse(candidate.documents, signal);
        current(token);
        history.clear();
        proposals.clear();
        saved = options.unsaved ? '' : serializeProject(candidate);
        restore({ project: candidate, model });
      } finally {
        finish(token);
      }
    },
    addDraftFile(name: string, text: string) {
      alive();
      if (state.busy) throw new Error('Finish the current operation first.');
      const { project } = accepted();
      const drafts = validateDocuments([...project.drafts, { name, text }]);
      proposals.clear();
      generation++;
      publish({
        project: { ...project, drafts },
        diagnostics: [],
        diagnosticDocuments: [],
      });
    },
    updateDraft(file: string, text: string) {
      alive();
      const { project } = accepted();
      if (!project.drafts.some((item) => item.name === file))
        throw new Error('Unknown source file.');
      controller?.abort();
      generation++;
      proposals.clear();
      const drafts = validateDocuments(
        project.drafts.map((item) =>
          item.name === file ? { name: file, text } : item,
        ),
      );
      publish({
        project: { ...project, drafts },
        diagnostics: [],
        diagnosticDocuments: [],
        busy: false,
      });
    },
    discardDrafts() {
      alive();
      if (state.busy) throw new Error('Finish the current operation first.');
      const { project } = accepted();
      proposals.clear();
      publish({
        project: { ...project, drafts: project.documents },
        diagnostics: [
          ...(state.model?.diagnostics ?? []),
          ...documentDiagnostics(state.renderedDocument),
        ],
        diagnosticDocuments: project.documents,
      });
    },
    async apply() {
      if (state.busy) throw new Error('Finish the current operation first.');
      const before = accepted();
      const documents = before.project.drafts;
      const { token, signal } = begin();
      try {
        const model = await parse(documents, signal);
        const layout = await reconcile(
          before,
          model,
          documents,
          sourceSplices(before.project.documents, documents),
          signal,
        );
        current(token);
        history.record({
          ...before,
          project: { ...before.project, drafts: before.project.documents },
        });
        restore(
          {
            project: {
              ...before.project,
              documents,
              drafts: documents,
              presentations: layout.presentations,
            },
            model,
          },
          layout.layoutNotices,
        );
      } finally {
        finish(token);
      }
    },
    async prepare(command: SemanticCommand): Promise<EditProposal> {
      const before = writable(),
        baseRevision = state.revision;
      const captured = immutable(structuredClone(readSemanticCommand(command)));
      const { token, signal } = begin();
      try {
        if (captured.kind === 'createView') {
          const problem = viewProblem(before.model, captured);
          if (problem) throw new Error(problem);
        }
        validateCreation(before.model, captured);
        if (captured.kind === 'connectPorts') {
          const view = validateEvaluation(
            await dependencies.semantic.evaluate(
              before.project.documents,
              before.model.modelHash,
              captured.view,
              signal,
            ),
            before.model.modelHash,
            captured.view,
            before.project.documents,
          );
          current(token);
          validateConnection(before.model, view, captured);
        }
        const transformed = await verifyTransformation(
          before.project.documents,
          await dependencies.transformations.propose(
            before.project.documents,
            captured,
            signal,
          ),
        );
        const documents = transformed.documents;
        if (captured.kind !== 'rename')
          verifyCreationEdit(
            before.project.documents,
            transformed,
            captured.owner,
          );
        if (
          documents.length !== before.project.documents.length ||
          documents.some(
            (item, i) => item.name !== before.project.documents[i]?.name,
          )
        )
          throw new Error('A semantic command changed project membership.');
        if (captured.kind === 'createView')
          verifyViewEdit(captured, transformed.evidence.splices[0]!);
        const model = await parse(documents, signal);
        current(token);
        checkPostconditions(before.model, model, captured);
        let viewPreview: EvaluatedView | undefined;
        if (captured.kind === 'createView') {
          const id = captured.owner + '::' + captured.name;
          viewPreview = validateEvaluation(
            await dependencies.semantic.evaluate(
              documents,
              model.modelHash,
              id,
              signal,
            ),
            model.modelHash,
            id,
            documents,
          );
          current(token);
          checkViewResult(captured, viewPreview);
        }
        if (captured.kind === 'connectPorts') {
          const view = validateEvaluation(
            await dependencies.semantic.evaluate(
              documents,
              model.modelHash,
              captured.view,
              signal,
            ),
            model.modelHash,
            captured.view,
            documents,
          );
          current(token);
          checkConnectionResult(model, view, captured);
        }
        const layout = await reconcile(
          before,
          model,
          documents,
          transformed.evidence.splices,
          signal,
          captured,
        );
        current(token);
        const proposal = immutable({
          id: String(++proposalSequence),
          baseRevision,
          command: captured,
          ...(viewPreview ? { viewPreview } : {}),
          documents,
          snapshot: model,
          presentations: layout.presentations,
          layoutNotices: layout.layoutNotices,
        });
        proposals.set(proposal.id, proposal);
        return proposal;
      } finally {
        finish(token);
      }
    },
    accept(proposal: EditProposal) {
      const before = writable();
      if (
        proposals.get(proposal.id) !== proposal ||
        proposal.baseRevision !== state.revision
      )
        throw new Error(
          'Proposal is stale or was not issued by this workspace.',
        );
      history.record(before);
      restore(
        {
          project: {
            ...before.project,
            documents: proposal.documents,
            drafts: proposal.documents,
            presentations: proposal.presentations,
          },
          model: proposal.snapshot,
        },
        proposal.layoutNotices,
      );
    },
    async explore(input: ExplorationRequest) {
      alive();
      if (state.busy) throw new Error('Finish the current operation first.');
      const request = readExplorationRequest(input);
      const { project, model } = accepted();
      if (!dependencies.exploration)
        throw new Error('Model exploration is unavailable.');
      if (request.scope.kind !== 'project') {
        const scope = request.scope;
        const matches = model.elements.filter(
          (item) => item.id === scope.subject,
        );
        if (
          matches.length !== 1 ||
          (scope.kind === 'package' && matches[0]!.kind !== 'package')
        )
          throw new Error(
            'Choose one project declaration in the requested scope.',
          );
      }
      const { token, signal } = begin();
      try {
        const result = validateExploration(
          await dependencies.exploration.explore(
            project.documents,
            model.modelHash,
            request,
            signal,
          ),
          model.modelHash,
          request,
          project.documents,
        );
        current(token);
        if (
          result.status !== 'complete' ||
          result.renderStatus !== 'available' ||
          !result.artifact
        )
          throw new Error(
            result.diagnostics.join(' ') ||
              'Exploration is unavailable; the previous diagram was retained.',
          );
        publish({ exploration: result, view: null });
      } finally {
        finish(token);
      }
    },
    async openView(id: string) {
      alive();
      if (state.busy) throw new Error('Finish the current operation first.');
      const { project, model } = accepted();
      if (
        !model.elements.some(
          (item) => item.id === id && item.kind === 'viewUsage',
        )
      )
        throw new Error('Choose a declared view.');
      const { token, signal } = begin();
      try {
        const result = await dependencies.semantic.evaluate(
          project.documents,
          model.modelHash,
          id,
          signal,
        );
        current(token);
        publish({
          view: validateEvaluation(
            result,
            model.modelHash,
            id,
            project.documents,
          ),
          exploration: null,
        });
      } finally {
        finish(token);
      }
    },
    async openDocument(name: string) {
      alive();
      if (state.busy) throw new Error('Finish the current operation first.');
      const { project, model } = accepted();
      if (!dependencies.documents)
        throw new Error('Document rendering is unavailable.');
      if (!model.documents?.some((item) => item.qualifiedName === name))
        throw new Error('Choose a declared document.');
      const { token, signal } = begin();
      try {
        const result = validateRenderedDocument(
          await dependencies.documents.renderDocument(
            project.documents,
            model.modelHash,
            name,
            'html',
            signal,
          ),
          model.modelHash,
          name,
          'html',
          project.documents,
        );
        current(token);
        // Planning/evaluation failures join the model diagnostics of the same revision.
        publish({
          renderedDocument: result,
          diagnostics: [...model.diagnostics, ...documentDiagnostics(result)],
          diagnosticDocuments: project.documents,
        });
      } finally {
        finish(token);
      }
    },
    closeDocument() {
      alive();
      if (!state.renderedDocument) return;
      const { project, model } = accepted();
      publish({
        renderedDocument: null,
        diagnostics: model.diagnostics,
        diagnosticDocuments: project.documents,
      });
    },
    /** Evaluate a declared view for an embedded, read-only rendering without replacing the open view. */
    async previewView(id: string, signal?: AbortSignal) {
      alive();
      const { project, model } = accepted();
      if (
        !model.elements.some(
          (item) => item.id === id && item.kind === 'viewUsage',
        )
      )
        throw new Error('Choose a declared view.');
      return validateEvaluation(
        await dependencies.semantic.evaluate(
          project.documents,
          model.modelHash,
          id,
          signal,
        ),
        model.modelHash,
        id,
        project.documents,
      );
    },
    moveSymbol(symbol: string, position: Point) {
      moveSymbols({ [symbol]: position });
    },
    moveSymbols,
    undo() {
      const before = writable(),
        previous = history.undo(before);
      if (previous) restore(previous);
    },
    redo() {
      const before = writable(),
        next = history.redo(before);
      if (next) restore(next);
    },
    serialize() {
      const { project } = accepted();
      return serializeProject(project);
    },
    markSaved(serialized: string) {
      alive();
      if (!state.project || serialized !== serializeProject(state.project))
        throw new Error('Saved content no longer matches this project.');
      saved = serialized;
      publish({});
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      controller?.abort();
      generation++;
      proposals.clear();
      listeners.clear();
    },
  };
}
export type Workspace = ReturnType<typeof createWorkspace>;
