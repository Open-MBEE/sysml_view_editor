import { useMemo, useState, type ReactNode } from 'react';
import { CodeXml, ScanSearch } from 'lucide-react';
import { Dialog } from '$lib/ui/Dialog';
import { Button } from '$lib/ui/primitives/button';
import { Input } from '$lib/ui/primitives/input';
import {
  NativeSelect,
  NativeSelectOption,
} from '$lib/ui/primitives/native-select';
import type {
  SourceLocation,
  SourceDocument,
  ModelElement,
} from '$lib/workspace/project';
import type { EvaluatedView } from '$lib/workspace/views';
import {
  summarizeViewScope,
  scopeDelta,
  type ScopeRow,
} from '$lib/workspace/views/view-scope';

interface Navigation {
  elements: readonly ModelElement[];
  onSymbol: (symbol: string) => void;
  onElement: (element: ModelElement) => void;
  documents: readonly SourceDocument[];
  drafts: readonly SourceDocument[];
  onSource: (origin: SourceLocation) => void;
}

export function ViewScopeInspector({
  view,
  busy,
  label,
  ...navigation
}: Navigation & { label?: string; view: EvaluatedView; busy: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {label ? (
        <button
          type="button"
          aria-haspopup="dialog"
          className="diagram-representation"
          aria-label={label === 'View scope' ? label : 'View scope · ' + label}
          title="View scope"
          disabled={busy}
          onClick={() => setOpen(true)}
        >
          {label}
        </button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={busy}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
        >
          <ScanSearch aria-hidden="true" />
          View scope
        </Button>
      )}
      <Dialog open={open} title="View scope" onClose={() => setOpen(false)}>
        {open && (
          <ScopeDetails
            view={view}
            navigation={{
              ...navigation,
              onElement: (item) => {
                setOpen(false);
                navigation.onElement(item);
              },
              onSymbol: (id) => {
                setOpen(false);
                navigation.onSymbol(id);
              },
              onSource: (origin) => {
                setOpen(false);
                navigation.onSource(origin);
              },
            }}
          />
        )}
      </Dialog>
    </>
  );
}

const pageSize = 50;

export function ScopeDetails({
  view,
  comparison,
  preview,
  navigation,
}: {
  view: EvaluatedView;
  comparison?: EvaluatedView | null;
  preview?: ReactNode;
  navigation?: Navigation;
}) {
  const scope = useMemo(() => summarizeViewScope(view), [view]);
  const delta = useMemo(
    () => comparison && scopeDelta(comparison, view),
    [comparison, view],
  );
  const [diagram, setDiagram] = useState(false);
  const [group, setGroup] = useState(0);
  if (scope.status !== 'complete')
    return (
      <section className="scope-details">
        <h3>{view.view}</h3>
        <p>Evaluation is {scope.status}. Membership is unavailable.</p>
        {view.diagnostics.map((d, i) => (
          <p key={i}>{d}</p>
        ))}
      </section>
    );
  const groups = scopeGroups(scope);
  const active = groups[group]!;
  return (
    <section className="scope-details" aria-label="Evaluated view scope">
      <div className="scope-heading">
        <h3>{view.view}</h3>
        <span>
          {view.renderStatus === 'available'
            ? view.artifact?.kind
            : `Diagram ${view.renderStatus}`}
        </span>
      </div>
      <div className="scope-metrics">
        {(
          [
            ['Selected subjects', scope.selected?.length],
            ['Rendered nodes', scope.nodeCount],
            ['Edges', scope.edgeCount],
          ] as const
        ).map(([label, count]) => (
          <div key={label}>
            <strong aria-label={label}>{count ?? 'Unknown'}</strong>
            {label}
          </div>
        ))}
      </div>
      {delta && comparison && (
        <p>
          Compared with {comparison.view} by qualified name, {delta.added} added
          and {delta.removed} removed.
        </p>
      )}
      {view.diagnostics.map((d, i) => (
        <p key={i}>{d}</p>
      ))}
      {navigation && (
        <p>
          Showing the applied model. Source links are unavailable for files with
          pending edits.
        </p>
      )}
      {(groups.length > 1 || preview) && (
        <div role="group" aria-label="Scope lists" className="scope-groups">
          {preview && (
            <Button
              type="button"
              size="xs"
              variant={diagram ? 'default' : 'outline'}
              aria-pressed={diagram}
              onClick={() => setDiagram(!diagram)}
            >
              Preview diagram
            </Button>
          )}
          {groups.map(({ name, rows }, i) => (
            <Button
              key={name}
              type="button"
              size="xs"
              variant={!diagram && group === i ? 'default' : 'ghost'}
              aria-pressed={!diagram && group === i}
              onClick={() => {
                setDiagram(false);
                setGroup(i);
              }}
            >
              {name} ({i === 0 && !scope.selected ? '?' : rows.length})
            </Button>
          ))}
        </div>
      )}
      {diagram ? (
        preview
      ) : (
        <>
          <p>
            {group === 0 && !scope.selected
              ? 'The engine did not report membership.'
              : group === 0 && !scope.selected?.length
                ? 'No subjects matched. Review the exposure and filter.'
                : active.description}
          </p>
          {active.rows.length > 0 && (
            <ScopeList
              key={active.name}
              rows={active.rows}
              navigation={navigation}
            />
          )}
        </>
      )}
    </section>
  );
}

function ScopeList({
  rows,
  navigation,
}: {
  rows: readonly ScopeRow[];
  navigation?: Navigation;
}) {
  const [query, setQuery] = useState(''),
    [namespace, setNamespace] = useState(''),
    [limit, setLimit] = useState(pageSize);
  const namespaces = useMemo(() => {
    const totals = new Map<string, number>();
    for (const item of rows)
      totals.set(item.namespace, (totals.get(item.namespace) ?? 0) + 1);
    return [...totals].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  }, [rows]);
  const elements = useMemo(
    () => new Map(navigation?.elements.map((e) => [e.id, e])),
    [navigation?.elements],
  );
  const cleanFiles = useMemo(
    () =>
      new Set(
        navigation?.documents
          .filter(
            (doc) =>
              navigation.drafts.find((d) => d.name === doc.name)?.text ===
              doc.text,
          )
          .map((d) => d.name),
      ),
    [navigation],
  );
  const term = query.trim().toLowerCase();
  const results = rows.filter(
    (r) =>
      (!namespace || r.namespace === namespace) &&
      [r.name, r.origin?.file, ...(r.context ?? [])].some((v) =>
        v?.toLowerCase().includes(term),
      ),
  );
  return (
    <>
      <div className="scope-search">
        <Input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(pageSize);
          }}
          placeholder="Find a name or source file"
          aria-label="Search scope"
        />
        {namespaces.length > 1 && (
          <NativeSelect
            aria-label="Namespace"
            value={namespace}
            onChange={(e) => {
              setNamespace(e.target.value);
              setLimit(pageSize);
            }}
          >
            <NativeSelectOption value="">All namespaces</NativeSelectOption>
            {namespaces.map(([n, count]) => (
              <NativeSelectOption value={n} key={n}>
                {n} ({count})
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </div>
      {results.length === 0 && <p role="status">No matching entries.</p>}
      <ul className="scope-rows">
        {results
          .slice(0, limit)
          .map(({ name, origin, context, symbol, qualifiedName }, i) => {
            const item = qualifiedName
              ? elements.get(qualifiedName)
              : undefined;
            const inspect =
              navigation &&
              (symbol
                ? () => navigation.onSymbol(symbol)
                : item
                  ? () => navigation.onElement(item)
                  : undefined);
            return (
              <li key={i}>
                <div>
                  <span>
                    {inspect ? (
                      <button
                        type="button"
                        className="scope-inspect"
                        aria-label={'Inspect ' + name}
                        onClick={inspect}
                      >
                        {name}
                      </button>
                    ) : (
                      name
                    )}
                  </span>
                  {!!context?.length && <small>{context.join(' › ')}</small>}
                </div>
                {origin &&
                  (navigation ? (
                    <Button
                      variant="ghost"
                      size="xs"
                      type="button"
                      aria-label={`Show source for ${name}`}
                      disabled={!cleanFiles.has(origin.file)}
                      title={
                        cleanFiles.has(origin.file)
                          ? 'Open declaration'
                          : 'The source file is unavailable or has pending edits.'
                      }
                      onClick={() => navigation.onSource(origin)}
                    >
                      <CodeXml aria-hidden="true" />
                      {origin.file}
                    </Button>
                  ) : (
                    <small>{origin.file}</small>
                  ))}
                {!origin && navigation && (
                  <small>No unique source location</small>
                )}
              </li>
            );
          })}
      </ul>
      {results.length > limit && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setLimit(limit + pageSize)}
        >
          Show more ({results.length - limit} remaining)
        </Button>
      )}
    </>
  );
}

function scopeGroups(
  scope: Extract<ReturnType<typeof summarizeViewScope>, { status: 'complete' }>,
) {
  return [
    {
      name: 'Subjects',
      rows: scope.selected ?? [],
      description:
        'Subjects selected by the view after exposure and filtering.',
    },
    {
      name: 'Matching nodes',
      rows: scope.nodes.selected,
      description: 'Rendered occurrences of selected subjects.',
    },
    {
      name: 'Contextual',
      rows: scope.nodes.contextual,
      description: 'The renderer explicitly marked these nodes as context.',
    },
    {
      name: 'Other mapped',
      rows: scope.nodes.other,
      description:
        'These nodes map to declarations outside the selection. A tree can expand a selected part into its members.',
    },
    {
      name: 'Unclassified',
      rows: scope.nodes.unknown,
      description:
        'The engine did not provide a unique mapping or enough selection evidence for these nodes.',
    },
  ].filter((g, i) => i === 0 || g.rows.length > 0);
}
