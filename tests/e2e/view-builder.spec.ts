import { readFile } from 'node:fs/promises';
import {
  test,
  expect,
  ready,
  startExample,
  diagramSymbol,
  moveNode,
  semanticPositions,
  expectRenderedPositions,
  namedViewButton,
  downloadProject,
  fillSource,
  observeEvaluations,
  copySourceSelection,
} from './support';

test('inspects selected subjects separately from expanded nodes and protects dirty source', async ({
  page,
}) => {
  await ready(page);
  const text = await readFile(
    new URL('../fixtures/general-view-filter-scope.sysml', import.meta.url),
    'utf8',
  );
  await page.locator('input[type=file]').setInputFiles({
    name: 'scope.sysml',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  await namedViewButton(page, 'ScopeViews::tree').click();
  const inspect = page.getByRole('button', {
    name: 'View scope · Overview tree',
    exact: true,
  });
  await expect(inspect).toBeEnabled();
  await inspect.click();
  const dialog = page.getByRole('dialog', { name: 'View scope' });
  await expect(dialog.getByLabel('Selected subjects')).toHaveText('1');
  await expect(dialog.getByLabel('Rendered nodes')).toHaveText('4');
  await dialog.getByRole('button', { name: 'Other mapped (3)' }).click();
  await dialog.getByRole('searchbox').fill('::b');
  await expect(
    dialog.getByText('ScopeDemo::Sat::b', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText('ScopeDemo::Sat::a', { exact: true }),
  ).toHaveCount(0);
  await dialog
    .getByRole('button', { name: 'Show source for ScopeDemo::Sat::b' })
    .click();
  await expect(dialog).toBeHidden();
  const source = page.getByRole('textbox', {
    name: 'SysML source',
    exact: true,
  });
  await expect
    .poll(() => copySourceSelection(source))
    .toContain('part b : Wheel;');
  const draft = text + '\n// pending';
  await fillSource(source, draft);
  await inspect.click();
  await expect(
    dialog.getByRole('button', {
      name: 'Show source for ScopeDemo::Sat',
      exact: true,
    }),
  ).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(inspect).toBeFocused();
  await page.getByRole('tab', { name: 'Relationships', exact: true }).click();
  await page.getByRole('button', { name: 'View scope', exact: true }).click();
  await dialog
    .getByRole('button', { name: 'Inspect ScopeDemo::Sat', exact: true })
    .click();
  await expect(
    page.getByRole('complementary', { name: 'Properties' }),
  ).toContainText('ScopeDemo::Sat');
  await expect(source).toHaveSource(draft);
  expect((await downloadProject(page)).bundle.documents).toEqual([
    { name: 'scope.sysml', text },
  ]);
});

test('builds a filtered multi-exposure view and reviews actual membership before applying', async ({
  page,
}) => {
  const evaluations = await observeEvaluations(page);
  await ready(page);
  const text = await readFile(
    new URL('../fixtures/general-view-filter-scope.sysml', import.meta.url),
    'utf8',
  );
  await page.locator('input[type=file]').setInputFiles({
    name: 'scope.sysml',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  const tree = 'ScopeViews::tree';
  await namedViewButton(page, tree).click();
  const wheel = () =>
    evaluations
      .findLast((e) => e.view === tree)
      ?.correspondence.find(
        (link) => link.subject.qualifiedName === 'ScopeDemo::Sat::b',
      );
  await expect.poll(wheel).toBeDefined();
  await moveNode(page, diagramSymbol(page, wheel()!.symbol));
  const before = (await downloadProject(page)).bundle;
  const positions = semanticPositions(before, evaluations);
  const usage = 'ScopeDemo::Sat::b';
  expect(
    positions[JSON.stringify([tree, usage, ['ScopeDemo::Sat', usage]])],
  ).toBeDefined();
  await expectRenderedPositions(page, before, tree);
  await page.getByRole('button', { name: 'New view', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('View name').fill('SatReview');
  await dialog
    .getByLabel('Show', { exact: true })
    .selectOption('ScopeDemo::Sat');
  await expect(dialog.getByLabel('Filter', { exact: true })).toBeVisible({
    timeout: 5000,
  });
  await dialog.getByLabel('Filter', { exact: true }).selectOption('parts');
  await dialog.getByRole('button', { name: 'Add exposure' }).click();
  await dialog
    .getByLabel('Show 2', { exact: true })
    .selectOption('ScopeDemo::Sat');
  await dialog.getByLabel('Scope 2', { exact: true }).selectOption('members');
  await expect(dialog.getByLabel('Generated SysML')).toContainText(
    'expose ScopeDemo::Sat::*;',
  );
  await dialog.getByRole('button', { name: 'Review source' }).click();
  await expect(dialog.getByLabel('Selected subjects')).toHaveText('4');
  await expect(dialog).toContainText('ScopeDemo::Sat::c');
  await expect(dialog).toContainText('3 added and 0 removed');
  await dialog.getByRole('button', { name: 'Preview diagram' }).click();
  const diagram = dialog.getByRole('region', { name: 'Diagram', exact: true });
  await expect(
    diagram.getByText('ScopeDemo::Sat::b : Wheel', { exact: true }),
  ).toBeVisible();
  await expect(diagram.getByRole('group', { name: /Edge from/ })).toHaveCount(
    3,
  );
  await dialog.getByRole('button', { name: 'Edit view' }).click();
  await expect(dialog.getByLabel('Scope 2', { exact: true })).toHaveValue(
    'members',
  );
  await dialog.getByRole('button', { name: 'Review source' }).click();
  await dialog.getByRole('button', { name: 'Apply change' }).click();
  const id = 'ScopeDemo::SatReview';
  await expect(namedViewButton(page, id)).toHaveAttribute(
    'aria-current',
    'page',
  );
  const { bundle: after, buffer } = await downloadProject(page);
  expect(after.documents[0]!.text).toContain(
    'filter @SysML::PartDefinition or @SysML::PartUsage;',
  );
  expect(after.documents[0]!.text).toContain('expose ScopeDemo::Sat::*;');
  expect(after.drafts).toEqual(after.documents);
  const members = [
    'ScopeDemo::Sat',
    'ScopeDemo::Sat::a',
    'ScopeDemo::Sat::b',
    'ScopeDemo::Sat::c',
  ];
  expect(
    evaluations
      .findLast((e) => e.view === id)!
      .selected!.map((s) => s.qualifiedName)
      .sort(),
  ).toEqual(members);
  await page.getByRole('button', { name: 'Undo source', exact: true }).click();
  await expect(namedViewButton(page, id)).toHaveCount(0);
  expect((await downloadProject(page)).bundle.documents).toEqual([
    { name: 'scope.sysml', text },
  ]);
  await page.getByRole('button', { name: 'Redo source', exact: true }).click();
  await expect(namedViewButton(page, id)).toBeVisible();
  expect((await downloadProject(page)).bundle.documents).toEqual(
    after.documents,
  );
  await page.reload();
  await startExample(page);
  const previous = evaluations.length;
  await page.locator('input[type=file]').setInputFiles({
    name: 'reopened.sysml-project.json',
    mimeType: 'application/json',
    buffer,
  });
  await namedViewButton(page, id).click();
  await expect
    .poll(() =>
      evaluations
        .slice(previous)
        .findLast((e) => e.view === id)
        ?.selected?.map((s) => s.qualifiedName)
        .sort(),
    )
    .toEqual(members);
  await namedViewButton(page, tree).click();
  await expect(namedViewButton(page, tree)).toHaveAttribute(
    'aria-current',
    'page',
  );
  const reopened = (await downloadProject(page)).bundle;
  expect(semanticPositions(reopened, evaluations)).toEqual(positions);
  await expectRenderedPositions(page, reopened, tree);
});

test('previews recursive membership with and without connections without writing a draft', async ({
  page,
}) => {
  await ready(page);
  const source = `package Drive {
    port def Power;
    part def Battery { out port supply : Power; }
    part def Motor { in port feed : Power; }
    part def Bike {
      part battery : Battery;
      part motor : Motor;
      connection power connect battery.supply to motor.feed;
    }
    view wiring : StandardViewDefinitions::InterconnectionView { expose Drive::Bike; }
  }`;
  await page.locator('input[type=file]').setInputFiles({
    name: 'drive.sysml',
    mimeType: 'text/plain',
    buffer: Buffer.from(source),
  });
  await namedViewButton(page, 'Drive::wiring').click();
  await page.getByRole('button', { name: 'New view', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('View name').fill('wiring');
  await expect(
    dialog.getByRole('button', { name: 'Review source' }),
  ).toBeDisabled();
  await dialog.getByLabel('View name').fill('DriveInventory');
  await dialog.getByLabel('Show', { exact: true }).selectOption('Drive::Bike');
  await dialog.getByLabel('Scope', { exact: true }).selectOption('recursive');
  for (const [filter, count] of [
    ['usages', '3'],
    ['components', '2'],
  ] as const) {
    await dialog.getByLabel('Filter', { exact: true }).selectOption(filter);
    await dialog.getByRole('button', { name: 'Review source' }).click();
    await expect(dialog.getByLabel('Selected subjects')).toHaveText(count);
    const scope = dialog.getByRole('region', { name: 'Evaluated view scope' });
    for (const name of ['battery', 'motor'])
      await expect(
        scope.getByText('Drive::Bike::' + name, { exact: true }),
      ).toBeVisible();
    await expect(
      scope.getByText('Drive::Bike::power', { exact: true }),
    ).toHaveCount(filter === 'usages' ? 1 : 0);
    await dialog.getByRole('button', { name: 'Edit view' }).click();
  }
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  const bundle = (await downloadProject(page)).bundle;
  expect(bundle.documents).toEqual([{ name: 'drive.sysml', text: source }]);
  expect(bundle.drafts).toEqual(bundle.documents);
});

for (const [family, subject, kind] of [
  ['ActionFlowView', 'CompressorBehavior::CompressAir', 'action'],
  ['StateTransitionView', 'CompressorBehavior::OperatingMode', 'state'],
] as const) {
  test(`@critical creates and opens a reviewed ${family}`, async ({ page }) => {
    const evaluations = await observeEvaluations(page);
    await ready(page);
    await page.getByRole('button', { name: 'New view', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const name = kind + 'Review';
    const id = 'CompressorViews::' + name;
    await dialog.getByLabel('View name').fill(name);
    await dialog.getByLabel('Source package').selectOption('CompressorViews');
    await dialog.getByLabel('Representation').selectOption(family);
    await dialog.getByLabel('Show', { exact: true }).selectOption(subject);
    await dialog.getByRole('button', { name: 'Review source' }).click();
    await expect(dialog.getByLabel('Selected subjects')).toHaveText('1');
    await expect(dialog.getByText(subject, { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Apply change' }).click();
    await expect(namedViewButton(page, id)).toHaveAttribute(
      'aria-current',
      'page',
    );
    const result = evaluations.findLast((e) => e.view === id);
    expect(result?.selected?.map((s) => s.qualifiedName)).toEqual([subject]);
    expect(result?.artifact?.kind).toBe(kind);
    const { bundle } = await downloadProject(page);
    const source = bundle.documents.find(
      (doc) => doc.name === 'views.sysml',
    )!.text;
    expect(source.replace(/\s+/g, ' ')).toContain(
      `view ${name} : StandardViewDefinitions::${family} { expose ${subject}; }`,
    );
    expect(bundle.drafts).toEqual(bundle.documents);
  });
}
