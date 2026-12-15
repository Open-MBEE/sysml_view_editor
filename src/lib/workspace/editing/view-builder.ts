import type { ModelElement, ModelSnapshot } from '../project';
import type { EvaluatedView } from '../views';
import type { SemanticCommand } from './index';
import type { Splice } from './evidence';

export type ViewCommand = Extract<SemanticCommand, { kind: 'createView' }>;
export type Exposure = NonNullable<ViewCommand['additional']>[number];

const suffixes = { subject: '', members: '::*', recursive: '::**' };
const filters = {
  none: '',
  parts: '@SysML::PartDefinition or @SysML::PartUsage',
  definitions: '@SysML::PartDefinition',
  usages: '@SysML::PartUsage',
  components: '@SysML::PartUsage',
  requirements: '@SysML::RequirementDefinition or @SysML::RequirementUsage',
  packages: '@SysML::Package',
};

export function exposures(command: ViewCommand): Exposure[] {
  return [
    { subject: command.subject, scope: command.scope ?? 'subject' },
    ...(command.additional ?? []),
  ];
}

export function isViewSubject(element: ModelElement) {
  return element.kind !== 'viewDef' && element.kind !== 'viewUsage';
}

export function viewProblem(model: ModelSnapshot, command: ViewCommand) {
  if (!/^[A-Za-z_]\w*$/.test(command.name))
    return 'Use a simple SysML identifier for the view name.';
  const elements = new Map(
    model.elements.map((element) => [element.id, element]),
  );
  if (elements.get(command.owner)?.kind !== 'package')
    return 'Choose a source package.';
  if (elements.has(command.owner + '::' + command.name))
    return 'This name is already in use in the source package.';
  if (
    command.family !== 'GeneralView' &&
    command.filter &&
    command.filter !== 'none'
  )
    return 'Choose General view to use a filter.';
  const seen = new Set<string>();
  for (const { subject, scope } of exposures(command)) {
    const target = elements.get(subject);
    if (!target || !isViewSubject(target))
      return 'Choose an existing model subject.';
    if (
      ![command.owner, subject].every((id) =>
        /^[A-Za-z_]\w*(?:::[A-Za-z_]\w*)*$/.test(id),
      )
    )
      return 'The builder supports simple qualified names. Edit quoted names in source.';
    const key = subject + suffixes[scope];
    if (seen.has(key))
      return 'Each exposure must use a different subject or scope.';
    seen.add(key);
  }
}

// OpenSysML indexes an explicit rendering as a usage owned by the new view.
export function viewRendering(command: ViewCommand) {
  return command.filter === 'usages' || command.filter === 'components'
    ? 'asTreeDiagram'
    : undefined;
}

/** One source generator for the live preview and the Toolkit insertion. */
export function viewDeclaration(command: ViewCommand) {
  const filter = filters[command.filter ?? 'none'];
  const rendering = viewRendering(command);
  return [
    `view ${command.name} : StandardViewDefinitions::${command.family} {`,
    ...(filter ? [`    filter ${filter};`] : []),
    ...(command.filter === 'components'
      ? ['    filter not (@SysML::ConnectionUsage);']
      : []),
    ...exposures(command).map(
      ({ subject, scope }) => `    expose ${subject}${suffixes[scope]};`,
    ),
    ...(rendering ? [`    render Views::${rendering};`] : []),
    '}',
  ].join('\n');
}

/** Toolkit may indent the insertion or expand an empty package's semicolon. */
export function verifyViewEdit(command: ViewCommand, edit: Splice) {
  const canonical = (source: string) => source.trim().replace(/\s+/g, ' ');
  const declaration = viewDeclaration(command);
  const expected =
    edit.start === edit.end ? declaration : '{ ' + declaration + ' }';
  if (canonical(edit.text) !== canonical(expected))
    throw new Error(
      'The proposed declaration does not match the requested view.',
    );
}

export function checkViewResult(command: ViewCommand, view: EvaluatedView) {
  if (view.status !== 'complete' || !view.selected)
    throw new Error(
      view.diagnostics[0] ??
        'OpenSysML could not determine the complete view scope.',
    );
  // A direct, unfiltered exposure must resolve to the requested identity.
  // Wildcards and filters deliberately delegate membership to the engine.
  if (!command.filter || command.filter === 'none') {
    const names = new Set(view.selected.map((s) => s.qualifiedName));
    for (const { subject, scope } of exposures(command))
      if (scope === 'subject' && !names.has(subject))
        throw new Error(
          `OpenSysML did not select ${subject}. Check the source package and exposure.`,
        );
  }
}
