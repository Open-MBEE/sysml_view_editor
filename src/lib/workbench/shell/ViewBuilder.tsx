import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  NativeSelect,
  NativeSelectOption,
} from '$lib/ui/primitives/native-select';
import { Input } from '$lib/ui/primitives/input';
import { Button } from '$lib/ui/primitives/button';
import type { ModelElement, ModelSnapshot } from '$lib/workspace/project';
import { maxExposures } from '$lib/workspace/editing';
import {
  exposures,
  viewDeclaration,
  viewProblem,
  type ViewCommand,
  type Exposure,
} from '$lib/workspace/editing/view-builder';

function initialView(model: ModelSnapshot, selected?: ModelElement) {
  const subject =
    selected && !['viewDef', 'viewUsage'].includes(selected.kind)
      ? selected
      : model.elements.find((item) => item.kind === 'package');
  let owner = subject;
  const seen = new Set<string>();
  while (owner && owner.kind !== 'package' && !seen.has(owner.id)) {
    seen.add(owner.id);
    const ownerId = owner.ownerId;
    owner = model.elements.find((item) => item.id === ownerId);
  }
  owner =
    owner?.kind === 'package'
      ? owner
      : model.elements.find((item) => item.kind === 'package');
  const base = (subject?.name ?? 'Model') + 'View';
  let name = base,
    suffix = 2;
  while (model.elements.some((item) => item.id === owner?.id + '::' + name))
    name = base + suffix++;
  return { name, owner: owner?.id ?? '', subject: subject?.id ?? '' };
}

const families = {
  GeneralView: 'General view',
  InterconnectionView: 'Structure',
  ActionFlowView: 'Action flow',
  StateTransitionView: 'State transitions',
};
const scopes = {
  subject: 'Subject only',
  members: 'Direct members  ·  *',
  recursive: 'Recursive members  ·  **',
};
const filters = {
  none: 'All exposed subjects',
  definitions: 'Part definitions',
  parts: 'Part definitions and usages',
  usages: 'Part usages',
  components: 'Part usages except connections',
  requirements: 'Requirements',
  packages: 'Packages',
};

export function ViewBuilder({
  model,
  selected,
  busy,
  onClose,
  onReview,
  initial,
}: {
  model: ModelSnapshot;
  selected?: ModelElement;
  busy: boolean;
  onClose: () => void;
  onReview: (command: ViewCommand) => void;
  initial?: ViewCommand;
}) {
  const [command, setCommand] = useState<ViewCommand>(
    () =>
      initial ?? {
        kind: 'createView',
        family: 'GeneralView',
        ...initialView(model, selected),
      },
  );
  const subjects = model.elements.filter(
    (item) => !['viewDef', 'viewUsage'].includes(item.kind),
  );
  const rows = exposures(command);
  function updateRows(next: Exposure[]) {
    const [first, ...additional] = next;
    if (first) setCommand({ ...command, ...first, additional });
  }
  function change(index: number, patch: Partial<Exposure>) {
    updateRows(
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  }
  function addExposure() {
    const last = rows.at(-1)!;
    const next = [last.subject, ...subjects.map((s) => s.id)]
      .flatMap((subject) =>
        (Object.keys(scopes) as Exposure['scope'][]).map((scope) => ({
          subject,
          scope,
        })),
      )
      .find(
        (option) =>
          !rows.some(
            (item) =>
              item.subject === option.subject && item.scope === option.scope,
          ),
      );
    if (next) updateRows([...rows, next]);
  }
  const problem = viewProblem(model, command);
  return (
    <form
      className="view-builder"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !problem) onReview(command);
      }}
    >
      <fieldset disabled={busy}>
        <div className="builder-pair">
          <div>
            <label htmlFor="view-name">View name</label>
            <Input
              autoFocus
              id="view-name"
              required
              value={command.name}
              onChange={(e) => setCommand({ ...command, name: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="view-owner">Source package</label>
            <NativeSelect
              id="view-owner"
              value={command.owner}
              onChange={(e) =>
                setCommand({ ...command, owner: e.target.value })
              }
            >
              {model.elements
                .filter((item) => item.kind === 'package')
                .map((item) => (
                  <NativeSelectOption value={item.id} key={item.id}>
                    {item.id}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
          </div>
        </div>
        <div className="builder-pair">
          <div>
            <label htmlFor="view-family">Representation</label>
            <NativeSelect
              id="view-family"
              value={command.family}
              onChange={(e) =>
                setCommand({
                  ...command,
                  family: e.target.value as ViewCommand['family'],
                  filter: 'none',
                })
              }
            >
              {Object.entries(families).map(([id, label]) => (
                <NativeSelectOption key={id} value={id}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div>
            {command.family === 'GeneralView' ? (
              <>
                <label htmlFor="view-filter">Filter</label>
                <NativeSelect
                  id="view-filter"
                  value={command.filter ?? 'none'}
                  onChange={(e) =>
                    setCommand({
                      ...command,
                      filter: e.target.value as ViewCommand['filter'],
                    })
                  }
                >
                  {Object.entries(filters).map(([id, label]) => (
                    <NativeSelectOption key={id} value={id}>
                      {label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </>
            ) : (
              <p className="builder-hint">
                Choose a{' '}
                {command.family === 'ActionFlowView'
                  ? 'matching action'
                  : command.family === 'StateTransitionView'
                    ? 'matching state'
                    : 'part with internal structure'}
                . Review checks the view against your model.
              </p>
            )}
          </div>
        </div>
        <div className="builder-exposures">
          <div className="builder-row-title">
            <h3>Exposures</h3>
            <Button
              variant="outline"
              type="button"
              size="xs"
              disabled={
                rows.length >= Math.min(maxExposures, subjects.length * 3)
              }
              onClick={addExposure}
            >
              <Plus aria-hidden="true" />
              Add exposure
            </Button>
          </div>
          {rows.map((row, i) => (
            <div className="exposure-row" key={i}>
              <div>
                <label htmlFor={`view-subject-${i}`}>
                  Show{i ? ` ${i + 1}` : ''}
                </label>
                <NativeSelect
                  id={`view-subject-${i}`}
                  value={row.subject}
                  onChange={(e) => change(i, { subject: e.target.value })}
                >
                  {subjects.map((s) => (
                    <NativeSelectOption key={s.id} value={s.id}>
                      {s.id}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <label htmlFor={`view-scope-${i}`}>
                  Scope{i ? ` ${i + 1}` : ''}
                </label>
                <NativeSelect
                  id={`view-scope-${i}`}
                  value={row.scope}
                  onChange={(e) =>
                    change(i, { scope: e.target.value as Exposure['scope'] })
                  }
                >
                  {Object.entries(scopes).map(([id, label]) => (
                    <NativeSelectOption key={id} value={id}>
                      {label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              {rows.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove exposure ${i + 1}`}
                  onClick={() => updateRows(rows.filter((_, j) => j !== i))}
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}
          <p>
            To include a subject and its direct members, expose each in a
            separate row.
          </p>
        </div>
        <h3>Generated SysML</h3>
        {problem ? (
          <p className="dialog-error" role="alert">
            {problem}
          </p>
        ) : (
          <pre aria-label="Generated SysML">{viewDeclaration(command)}</pre>
        )}
      </fieldset>
      <div className="dialog-actions">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !!problem}>
          {busy ? 'Evaluating view…' : 'Review source'}
        </Button>
      </div>
    </form>
  );
}
