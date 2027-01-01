import type { PortPair } from '../diagrams/PortCanvas';
import { Diagram } from '../diagrams/Diagram';
import { supportsDiagram } from '../diagrams/supports-diagram';
import { ViewBuilder } from './ViewBuilder';
import { ScopeDetails } from '../properties/ViewScope';
import { Input } from '$lib/ui/primitives/input';
import { Button } from '$lib/ui/primitives/button';
import { useState, type RefObject } from 'react';
import { Dialog } from '$lib/ui/Dialog';
import type {
  ModelSnapshot,
  ModelElement,
  SourceDocument,
} from '$lib/workspace/project';
import type { EditProposal, SemanticCommand } from '$lib/workspace/editing';
import type { EvaluatedView } from '$lib/workspace/views';
import { NewPartForm, NewConnectionForm } from './StructuralAuthoring';
export function WorkbenchDialogs({
  portPair,
  kind,
  fallbackFocus,
  model,
  selected,
  view,
  selectedSymbol,
  proposal,
  documents,
  busy,
  error,
  onClose,
  onNewProject,
  onAddFile,
  onReviewView,
  onEditView,
  onAccept,
}: {
  kind: 'file' | 'project' | 'view' | 'part' | 'connection' | 'proposal' | null;
  fallbackFocus?: RefObject<HTMLElement | null>;
  model: ModelSnapshot | null;
  selected?: ModelElement;
  view: EvaluatedView | null;
  selectedSymbol?: string;
  portPair?: PortPair;
  proposal?: EditProposal;
  documents: readonly SourceDocument[];
  busy: boolean;
  error: string;
  onClose: () => void;
  onAddFile: (name: string, text: string) => void;
  onNewProject: (name: string) => void;
  onEditView: () => void;
  onReviewView: (command: SemanticCommand) => void;
  onAccept: () => void;
}) {
  return (
    <Dialog
      fallbackFocus={fallbackFocus}
      open={kind !== null}
      title={
        kind === 'file'
          ? 'Add source file'
          : kind === 'project'
            ? 'New project'
            : kind === 'view'
              ? 'New view'
              : kind === 'part'
                ? 'New part'
                : kind === 'connection'
                  ? 'Connect ports'
                  : 'Review source change'
      }
      onClose={onClose}
    >
      {kind === 'file' && (
        <AddFileForm onClose={onClose} onAdd={onAddFile} busy={busy} />
      )}
      {kind === 'project' && (
        <NewProjectForm onClose={onClose} onCreate={onNewProject} />
      )}
      {kind === 'view' && model && (
        <ViewBuilder
          initial={
            proposal?.command.kind === 'createView'
              ? proposal.command
              : undefined
          }
          model={model}
          selected={selected}
          busy={busy}
          onClose={onClose}
          onReview={onReviewView}
        />
      )}
      {kind === 'part' && model && (
        <NewPartForm
          model={model}
          selected={selected}
          view={view}
          busy={busy}
          onClose={onClose}
          onReview={onReviewView}
        />
      )}
      {kind === 'connection' && model && (
        <NewConnectionForm
          portPair={portPair}
          model={model}
          selected={selected}
          selectedSymbol={selectedSymbol}
          view={view}
          busy={busy}
          onClose={onClose}
          onReview={onReviewView}
        />
      )}
      {kind === 'proposal' && proposal && (
        <ProposalReview
          proposal={proposal}
          view={view}
          documents={documents}
          onClose={onClose}
          onEditView={onEditView}
          onAccept={onAccept}
        />
      )}
      {error && (
        <p className="dialog-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
function NewProjectForm({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (name: string) => void;
}) {
  const [name, setName] = useState('My project');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onCreate(name);
      }}
    >
      <p>Start with one SysML source file.</p>
      <label htmlFor="project-name">Project name</label>
      <Input
        id="project-name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={120}
        required
      />
      <div className="dialog-actions">
        <Button variant="ghost" type="button" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="default">Create project</Button>
      </div>
    </form>
  );
}
function AddFileForm({
  onClose,
  onAdd,
  busy,
}: {
  onClose: () => void;
  onAdd: (name: string, text: string) => void;
  busy: boolean;
}) {
  const [name, setName] = useState('new.sysml');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onAdd(name.trim(), text);
      }}
    >
      <p>
        Create an empty file or import a .sysml file. It stays a draft until you
        apply source.
      </p>
      <label>
        Import source file
        <Input
          type="file"
          accept=".sysml"
          disabled={reading || busy}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setReading(true);
            setError('');
            try {
              if (file.size > 5 * 1024 * 1024)
                throw new Error('Project sources exceed 5 MiB.');
              const content = await file.text();
              setName(file.name);
              setText(content);
            } catch (reason) {
              setError(
                reason instanceof Error ? reason.message : String(reason),
              );
            } finally {
              setReading(false);
            }
          }}
        />
      </label>
      <label>
        File name
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="dialog-actions">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || reading || !!error}>
          Add file
        </Button>
      </div>
    </form>
  );
}

function ProposalReview({
  proposal,
  view,
  documents,
  onClose,
  onEditView,
  onAccept,
}: {
  proposal: EditProposal;
  view: EvaluatedView | null;
  documents: readonly SourceDocument[];
  onClose: () => void;
  onEditView: () => void;
  onAccept: () => void;
}) {
  return (
    <>
      <p
        tabIndex={proposal.viewPreview ? -1 : undefined}
        ref={
          proposal.viewPreview
            ? (node) => {
                node?.focus();
              }
            : undefined
        }
      >
        Review the exact source changes. All project sources have been
        validated.
      </p>
      {proposal.viewPreview && (
        <ScopeDetails
          view={proposal.viewPreview}
          comparison={view}
          preview={
            supportsDiagram(proposal.viewPreview) &&
            proposal.viewPreview.artifact?.nodes.length ? (
              <div className="review-diagram">
                <Diagram
                  embedded
                  view={proposal.viewPreview}
                  busy={false}
                  disabled
                  layoutMode="diagram"
                  onSelect={() => undefined}
                  onMove={() => undefined}
                />
              </div>
            ) : null
          }
        />
      )}
      {!!proposal.layoutNotices.length && (
        <section aria-label="Layout preservation">
          <h3>Diagram positions</h3>
          <ul>
            {proposal.layoutNotices.map((notice) => (
              <li key={notice.view}>
                {notice.view}: {notice.retained} retained
                {notice.invalidated
                  ? `, ${notice.invalidated} will be arranged again. ${notice.reason ?? ''}`
                  : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
      {proposal.documents
        .filter(
          (document) =>
            document.text !==
            documents.find((item) => item.name === document.name)?.text,
        )
        .map((document) => (
          <section key={document.name}>
            <h3>{document.name}</h3>
            <div className="source-review">
              <section>
                <h4>Before</h4>
                <pre>
                  {documents.find((item) => item.name === document.name)?.text}
                </pre>
              </section>
              <section>
                <h4>After</h4>
                <pre>{document.text}</pre>
              </section>
            </div>
          </section>
        ))}
      <div className="dialog-actions">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        {proposal.command.kind === 'createView' && (
          <Button variant="outline" onClick={onEditView}>
            Edit view
          </Button>
        )}
        <Button
          variant="default"
          onClick={onAccept}
          autoFocus={!proposal.viewPreview}
        >
          Apply change
        </Button>
      </div>
    </>
  );
}
