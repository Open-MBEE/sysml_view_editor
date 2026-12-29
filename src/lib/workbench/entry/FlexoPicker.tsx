import { useEffect, useId, useRef, useState } from 'react';
import { Database, GitCommitHorizontal } from 'lucide-react';
import { Dialog } from '$lib/ui/Dialog';
import { Button } from '$lib/ui/primitives/button';
import {
  NativeSelect,
  NativeSelectOption,
} from '$lib/ui/primitives/native-select';
import {
  loadFlexo,
  type FlexoChoice,
  type FlexoData,
  type FlexoSelection,
  type FlexoSnapshot,
} from './flexo-client';
import './FlexoPicker.css';

export type { FlexoSnapshot } from './flexo-client';
type Props = {
  busy: boolean;
  onOpen: (snapshot: FlexoSnapshot) => void;
};

export function FlexoPicker({ busy, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  return (
    <div className="flexo-launch">
      <Database aria-hidden="true" size={18} />
      <div>
        <strong>Flexo repository</strong>
        <span>Start from a branch and edit a local copy.</span>
      </div>
      <Button
        ref={trigger}
        variant="outline"
        aria-haspopup="dialog"
        disabled={busy}
        onClick={() => setOpen(true)}
      >
        Open from Flexo
      </Button>
      <Dialog
        open={open}
        title="Open from Flexo"
        fallbackFocus={trigger}
        onClose={close}
      >
        {open && (
          <FlexoForm
            busy={busy}
            onCancel={close}
            onOpen={(snapshot) => {
              close();
              onOpen(snapshot);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

type State = FlexoData & { selection: FlexoSelection; error?: string };

function useFlexo() {
  const [state, setState] = useState<State>({ selection: {} });
  const { selection } = state;
  useEffect(() => {
    const request = new AbortController();
    function finish(update: FlexoData & { error?: string }) {
      if (!request.signal.aborted) {
        setState((current) =>
          current.selection === selection ? { ...current, ...update } : current,
        );
      }
    }
    loadFlexo(selection, request.signal).then(finish, (error: unknown) => {
      finish({
        error:
          error instanceof Error ? error.message : 'Could not load Flexo data.',
      });
    });
    return () => request.abort();
  }, [selection]);
  function select(next: FlexoSelection) {
    // Drop the previous preview immediately, even when reselecting a branch.
    setState({
      selection: next,
      projects: next.project ? state.projects : undefined,
      branches: next.branch ? state.branches : undefined,
    });
  }
  return { state, select };
}

function ChoiceField({
  label,
  items,
  value,
  onChange,
  disabled,
}: {
  label: 'Project' | 'Branch';
  items?: readonly FlexoChoice[];
  value?: FlexoChoice;
  onChange: (item: FlexoChoice) => void;
  disabled: boolean;
}) {
  const id = useId();
  const names = new Set<string>();
  const duplicate = new Set<string>();
  for (const item of items ?? []) {
    if (names.has(item.name)) duplicate.add(item.name);
    names.add(item.name);
  }
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <NativeSelect
        id={id}
        disabled={disabled || items?.length === 0}
        value={value?.id ?? ''}
        title={value?.name}
        onChange={(event) => {
          const item = items?.find(
            (option) => option.id === event.currentTarget.value,
          );
          if (item) onChange(item);
        }}
      >
        <NativeSelectOption value="" disabled>
          Choose a {label.toLowerCase()}
        </NativeSelectOption>
        {items?.map((item) => (
          <NativeSelectOption key={item.id} value={item.id}>
            {duplicate.has(item.name) ? `${item.name} · ${item.id}` : item.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </>
  );
}

function Preview({ state, retry }: { state: State; retry: () => void }) {
  const { projects, branches, selection, snapshot, error } = state;
  const empty =
    projects?.length === 0
      ? 'No projects available.'
      : branches?.length === 0
        ? 'No branches in this project.'
        : '';
  if (error || empty)
    return (
      <div className="flexo-message">
        <span role={error ? 'alert' : 'status'}>{error || empty}</span>
        <Button variant="outline" onClick={retry}>
          Retry
        </Button>
      </div>
    );
  if (snapshot)
    return (
      <div className="flexo-preview" role="status">
        <strong>
          <GitCommitHorizontal size={16} aria-hidden="true" />
          Commit
        </strong>
        <code>{snapshot.commit}</code>
        <span>
          {snapshot.count.toLocaleString('en-US')}{' '}
          {snapshot.count === 1 ? 'element' : 'elements'}
        </span>
      </div>
    );
  const loading = selection.branch
    ? 'Reading branch snapshot…'
    : !projects
      ? 'Loading projects…'
      : selection.project && !branches
        ? 'Loading branches…'
        : '';
  return loading ? (
    <p role="status" className="flexo-message">
      {loading}
    </p>
  ) : null;
}

function FlexoForm({
  busy,
  onOpen,
  onCancel,
}: Props & { onCancel: () => void }) {
  const { state, select } = useFlexo();
  const {
    selection: { project, branch },
    projects,
    branches,
    snapshot,
  } = state;
  return (
    <div className="flexo-picker">
      <p>
        Flexo generates the SysML source for a local copy. Edits stay local and
        leave the server unchanged. Original comments and diagram positions may
        be missing.
      </p>
      <ChoiceField
        label="Project"
        items={projects}
        value={project}
        disabled={busy}
        onChange={(next) => select({ project: next })}
      />
      <ChoiceField
        label="Branch"
        items={branches}
        value={branch}
        disabled={busy || !branches}
        onChange={(next) => select({ project, branch: next })}
      />
      <Preview state={state} retry={() => select({ project, branch })} />
      <div className="dialog-actions">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          disabled={busy || !snapshot}
          onClick={() => {
            if (snapshot) onOpen(snapshot);
          }}
        >
          Open local copy
        </Button>
      </div>
    </div>
  );
}
