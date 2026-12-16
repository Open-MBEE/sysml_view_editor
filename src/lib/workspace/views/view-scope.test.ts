import { it, expect } from 'vitest';
import type { EvaluatedView } from './index';
import { scopeDelta, summarizeViewScope } from './view-scope';

const subject = {
  id: 'A',
  qualifiedName: "'P::Q'::A",
  origin: { file: 'p.sysml', offset: 20, length: 10 },
};
const other = { id: 'B', qualifiedName: 'P::B' };
const view: EvaluatedView = {
  modelHash: 'revision',
  view: 'P::Test',
  schemaVersion: 1,
  status: 'complete',
  renderStatus: 'available',
  diagnostics: [],
  selected: [subject],
  correspondence: [
    { symbol: 'n1', subject, context: ['first'] },
    { symbol: 'n2', subject, context: ['second'] },
    { symbol: 'n3', subject: other, context: [] },
    { symbol: 'ambiguous', subject, context: ['first'] },
    { symbol: 'ambiguous', subject: other, context: ['second'] },
  ],
  artifact: {
    kind: 'tree',
    nodes: [
      ...['n1', 'n2', 'n3', 'ambiguous'].map((id) => ({
        id,
        name: id,
        kind: 'partUsage',
      })),
      { id: 'n4', name: 'Related', kind: 'partUsage', exposure: 'contextual' },
    ],
    edges: [],
  },
};

it('distinguishes membership, occurrences, explicit context and ambiguous evidence', () => {
  const summary = summarizeViewScope(view);
  expect(summary).toMatchObject({
    status: 'complete',
    selected: [{ namespace: "'P::Q'" }],
    nodeCount: 5,
    edgeCount: 0,
    nodes: {
      selected: [
        { symbol: 'n1', context: ['first'] },
        { symbol: 'n2', context: ['second'] },
      ],
      other: [{ name: 'P::B' }],
      contextual: [{ name: 'Related' }],
      unknown: [{ name: 'ambiguous' }],
    },
  });
  if (summary.status === 'complete')
    expect(summary.nodes.unknown[0]?.origin).toBeUndefined();
});

it('separates missing and empty selections, unavailable diagrams and incomplete evaluations', () => {
  expect(summarizeViewScope({ ...view, selected: undefined })).toMatchObject({
    selected: undefined,
    nodes: { selected: [], other: [] },
  });
  expect(
    summarizeViewScope({
      ...view,
      selected: [],
      artifact: undefined,
      renderStatus: 'unavailable',
    }),
  ).toMatchObject({ selected: [], nodeCount: undefined, edgeCount: undefined });
  expect(
    summarizeViewScope({
      ...view,
      artifact: undefined,
      renderStatus: 'unsupported',
    }),
  ).toMatchObject({
    selected: [{ name: subject.qualifiedName }],
    nodeCount: undefined,
  });
  for (const status of ['invalid', 'indeterminate'] as const)
    expect(
      summarizeViewScope({ ...view, status, artifact: undefined }),
    ).toEqual({ status });
});

it('suppresses source jumps for conflicting evidence on the same subject', () => {
  const result = summarizeViewScope({
    ...view,
    selected: [{ ...subject, origin: { ...subject.origin, offset: 77 } }],
  });
  expect(result).toMatchObject({
    selected: [{ origin: undefined }],
    nodes: { selected: [{ origin: undefined }, { origin: undefined }] },
  });
});

it('compares qualified names with multiplicity across revisions only when known', () => {
  expect(
    scopeDelta(
      { ...view, selected: [subject, subject] },
      { ...view, selected: [{ ...subject, id: 'renumbered' }, other] },
    ),
  ).toEqual({ added: 1, removed: 1 });
  expect(
    scopeDelta(view, { ...view, selected: [{ id: 'unnamed' }] }),
  ).toBeUndefined();
  expect(scopeDelta(view, { ...view, selected: undefined })).toBeUndefined();
});
