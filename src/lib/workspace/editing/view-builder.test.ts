import { it, expect } from 'vitest';
import { readSemanticCommand, checkPostconditions } from './index';
import {
  checkViewResult,
  viewDeclaration,
  viewProblem,
  verifyViewEdit,
  type ViewCommand,
} from './view-builder';
import type { EvaluatedView } from '../views';
import type { ModelSnapshot } from '../project';

const command: ViewCommand = {
  kind: 'createView',
  name: 'Inventory',
  owner: 'P',
  subject: 'P::Drive',
  family: 'GeneralView',
};
const model: ModelSnapshot = {
  modelHash: 'test',
  diagnostics: [],
  elements: [
    { id: 'P', name: 'P', kind: 'package', ownerId: null },
    { id: 'P::Drive', name: 'Drive', kind: 'partDef', ownerId: 'P' },
  ],
};
const result: EvaluatedView = {
  status: 'complete',
  renderStatus: 'unsupported',
  schemaVersion: 1,
  diagnostics: [],
  correspondence: [],
  modelHash: 'new',
  view: 'P::Inventory',
  selected: [{ id: 'id', qualifiedName: command.subject }],
};

it('validates the transport boundary and accepts the original simple command', () => {
  expect(readSemanticCommand(command)).toEqual(command);
  for (const patch of [
    { filter: 'custom' },
    { family: 'InjectedView' },
    { scope: '::**' },
    { additional: [{ scope: 'subject', subject: 'P; expose Q' }] },
    { additional: Array(16).fill({ subject: 'P', scope: 'members' }) },
  ])
    expect(() => readSemanticCommand({ ...command, ...patch })).toThrow();
});

it('rejects collisions, duplicate exposures, missing owners and unsupported filter combinations', () => {
  for (const patch of [
    { name: 'Drive' },
    { owner: 'P::Drive' },
    { subject: 'P::Missing' },
    { additional: [{ scope: 'subject', subject: 'P::Drive' }] },
    { filter: 'parts', family: 'ActionFlowView' },
  ] as const)
    expect(viewProblem(model, { ...command, ...patch })).toBeTruthy();
  expect(
    viewProblem(model, {
      ...command,
      additional: [{ scope: 'members', subject: command.subject }],
    }),
  ).toBeUndefined();
});

it('rejects both view definitions and view usages in additional exposures', () => {
  for (const kind of ['viewDef', 'viewUsage']) {
    const view = { id: 'P::Existing', name: 'Existing', kind, ownerId: 'P' };
    expect(
      viewProblem(
        { ...model, elements: [...model.elements, view] },
        {
          ...command,
          additional: [{ scope: 'subject', subject: view.id }],
        },
      ),
    ).toBe('Choose an existing model subject.');
  }
});

it('checks the exact insertion, including the promoted-package case', () => {
  const spec: ViewCommand = {
    ...command,
    scope: 'recursive',
    filter: 'components',
  };
  const text = viewDeclaration(spec);
  expect(text).toContain('filter not (@SysML::ConnectionUsage);');
  expect(text).toContain('expose P::Drive::**;');
  const edit = { text, start: 10, end: 10, unit: 'p.sysml' };
  verifyViewEdit(spec, edit);
  verifyViewEdit(spec, { ...edit, end: 11, text: '{\n' + text + '\n}' });
  expect(() =>
    verifyViewEdit(spec, { ...edit, text: text.replace('Drive', 'Other') }),
  ).toThrow(/match/);
  expect(() =>
    verifyViewEdit(spec, { ...edit, text: text + ' part extra;' }),
  ).toThrow(/match/);
});

it('requires a complete selection and checks directly requested subject bindings', () => {
  checkViewResult(command, result);
  checkViewResult({ ...command, filter: 'parts' }, { ...result, selected: [] });
  expect(() =>
    checkViewResult(command, { ...result, selected: undefined }),
  ).toThrow(/complete/);
  expect(() =>
    checkViewResult(command, { ...result, status: 'indeterminate' }),
  ).toThrow(/complete/);
  expect(() =>
    checkViewResult(command, {
      ...result,
      selected: [{ id: 'other', qualifiedName: 'Q::Drive' }],
    }),
  ).toThrow(/did not select/);
  const created = {
    id: result.view,
    name: command.name,
    kind: 'viewUsage',
    ownerId: 'P',
  };
  const after = { ...model, elements: [...model.elements, created] };
  checkPostconditions(model, after, command);
  expect(() =>
    checkPostconditions(
      model,
      {
        ...after,
        elements: [
          { ...model.elements[0]!, kind: 'partDef' },
          ...after.elements.slice(1),
        ],
      },
      command,
    ),
  ).toThrow(/unrelated/);
});

it('accepts only the exact rendering usage owned by a part-usage view', () => {
  const filtered = { ...command, filter: 'usages' } as const;
  const created = {
    id: result.view,
    name: command.name,
    kind: 'viewUsage',
    ownerId: 'P',
  };
  const rendering = {
    id: result.view + '::asTreeDiagram',
    name: 'asTreeDiagram',
    kind: 'renderingUsage',
    ownerId: result.view,
  };
  const after = { ...model, elements: [...model.elements, created, rendering] };
  checkPostconditions(model, after, filtered);
  expect(() => checkPostconditions(model, after, command)).toThrow();
  for (const patch of [
    { ownerId: 'P' },
    { kind: 'partUsage' },
    { id: 'P::other' },
  ])
    expect(() =>
      checkPostconditions(
        model,
        {
          ...after,
          elements: [...model.elements, created, { ...rendering, ...patch }],
        },
        filtered,
      ),
    ).toThrow(/rendering/);
});
