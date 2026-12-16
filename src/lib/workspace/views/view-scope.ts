import type { EvaluatedView } from './index';
import type { SourceLocation } from '../project';

export interface ScopeRow {
  readonly name: string;
  readonly symbol?: string;
  readonly qualifiedName?: string;
  readonly origin?: SourceLocation;
  readonly context?: readonly string[];
  readonly namespace: string;
}

function namespace(name?: string) {
  if (!name) return '(unnamed)';
  // Separators inside quoted names are part of the name.
  let quoted = false;
  for (let i = 0; i < name.length; i++) {
    if (quoted && name[i] === '\\') {
      i++;
      continue;
    }
    if (name[i] === "'") quoted = !quoted;
    if (!quoted && name.startsWith('::', i)) return name.slice(0, i);
  }
  return '(unqualified)';
}

type Subject = NonNullable<EvaluatedView['selected']>[number];
function row(subject: Subject, context?: readonly string[]): ScopeRow {
  return {
    qualifiedName: subject.qualifiedName,
    name: subject.qualifiedName || subject.id,
    origin: subject.origin,
    context,
    namespace: namespace(subject.qualifiedName),
  };
}

/** Count evaluated subjects separately from occurrences in the renderer.
 * Only explicit native evidence warrants the "contextual" label. */
export function summarizeViewScope(view: EvaluatedView) {
  if (view.status !== 'complete') return { status: view.status } as const;
  const graph = view.renderStatus === 'available' ? view.artifact : undefined;
  // The same identity with competing source spans cannot support an exact jump.
  const origins = new Map<string, string | null>();
  function record(subject: Subject) {
    if (!subject.origin) return;
    const { file, offset, length } = subject.origin;
    const key = JSON.stringify([file, offset, length]);
    origins.set(
      subject.id,
      origins.has(subject.id) && origins.get(subject.id) !== key ? null : key,
    );
  }
  view.selected?.forEach(record);
  for (const link of view.correspondence) record(link.subject);
  function entry(
    subject: Subject,
    context?: readonly string[],
    symbol?: string,
  ) {
    const item = row(subject, context);
    if (origins.get(subject.id) === null) return { ...item, origin: undefined };
    return { ...item, symbol };
  }
  const selected = view.selected?.map((subject) => entry(subject));
  const ids = new Set(view.selected?.map((subject) => subject.id));
  const links = uniqueLinks(view.correspondence);
  const nodes: {
    selected: ScopeRow[];
    contextual: ScopeRow[];
    other: ScopeRow[];
    unknown: ScopeRow[];
  } = { selected: [], contextual: [], other: [], unknown: [] };
  for (const node of graph?.nodes ?? []) {
    const link = links.get(node.id);
    const group =
      node.exposure ??
      (!link?.subject.id || !selected
        ? 'unknown'
        : ids.has(link.subject.id)
          ? 'selected'
          : 'other');
    nodes[group].push(
      link
        ? entry(link.subject, link.context, link.symbol)
        : { name: node.name || node.id, namespace: namespace() },
    );
  }
  return {
    status: 'complete',
    selected,
    nodes,
    nodeCount: graph?.nodes.length,
    edgeCount: graph?.edges.length,
  } as const;
}

/** Compare qualified names as a multiset. Engine IDs can change across revisions. */
export function scopeDelta(before: EvaluatedView, after: EvaluatedView) {
  if (
    before.status !== 'complete' ||
    after.status !== 'complete' ||
    !before.selected ||
    !after.selected
  )
    return;
  const counts = new Map<string, number>();
  for (const [subjects, weight] of [
    [before.selected, -1],
    [after.selected, 1],
  ] as const)
    for (const { qualifiedName: name } of subjects) {
      if (!name) return;
      counts.set(name, (counts.get(name) ?? 0) + weight);
    }
  let added = 0,
    removed = 0;
  for (const count of counts.values()) {
    if (count > 0) added += count;
    else removed -= count;
  }
  return { added, removed };
}

function uniqueLinks(correspondence: EvaluatedView['correspondence']) {
  const links = new Map<
    string,
    EvaluatedView['correspondence'][number] | null
  >();
  for (const link of correspondence)
    links.set(link.symbol, links.has(link.symbol) ? null : link);
  return links;
}
