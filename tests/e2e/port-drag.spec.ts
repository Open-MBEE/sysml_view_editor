import type { Locator, Page } from '@playwright/test';
import {
  test,
  expect,
  ready,
  importAssembly,
  openView,
  observeEvaluations,
  semanticPositions,
  downloadProject,
  startExample,
  expectRenderedPositions,
  fillSource,
  moveNode,
} from './support';

const local = 'Assembly::Station::bay';
const view = 'AssemblyViews::devices';

async function assembly(page: Page) {
  const evaluations = await observeEvaluations(page);
  await ready(page);
  const documents = await importAssembly(page);
  await openView(page, 'devices');
  const part = (name: string) =>
    page.getByRole('group', {
      name: 'part ' + name + ' : Device',
      exact: true,
    });
  const port = (usage: string, label: string) =>
    part(usage).getByRole('button', { name: label + ' : Signal', exact: true });
  const from = port('standby', 'out port output');
  const to = port('primary', 'inout port service');
  const input = port('primary', 'in port input');
  const output = port('primary', 'out port output');
  const source = page.getByRole('textbox', {
    name: 'SysML source',
    exact: true,
  });
  const dialog = page.getByRole('dialog', {
    name: 'Connect ports',
    exact: true,
  });
  await expect(from).toBeVisible();
  return {
    part,
    from,
    to,
    input,
    output,
    source,
    dialog,
    documents,
    evaluations,
  };
}

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

test('drawing a connection seeds both actual usage ports and requires review', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const { from, to, input, source, dialog, documents, evaluations, part } =
    await assembly(page);
  await moveNode(page, part('primary'), { x: 55, y: 12 });
  const baseline = (await downloadProject(page)).bundle;
  const previous = semanticPositions(baseline, evaluations);
  expect(Object.keys(previous).length).toBeGreaterThan(0);
  await input.click();
  await from.dragTo(to);
  await expect(dialog).toBeVisible();
  const name = dialog.getByRole('textbox', {
    name: 'Connection name',
    exact: true,
  });
  await expect(name).toBeFocused();
  await expect(
    dialog.getByRole('combobox', { name: 'From port', exact: true }),
  ).toHaveValue(local + '::standby#output');
  await expect(
    dialog.getByRole('combobox', { name: 'To port', exact: true }),
  ).toHaveValue(local + '::primary#service');
  await name.fill('returnSignal');
  await button(page, 'Review source').click();
  const declaration =
    'connection returnSignal connect ' +
    local +
    '::standby.output to ' +
    local +
    '::primary.service;';
  await expect(
    page.getByRole('dialog', { name: 'Review source change', exact: true }),
  ).toContainText(declaration);
  await button(page, 'Apply change').click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  const { bundle, buffer } = await downloadProject(page);
  const text = bundle.documents[0]!.text;
  expect(text).toContain(declaration);
  expect(text).toContain(
    'connection handoff connect primary.output to standby.input;',
  );
  expect(bundle.documents[1]).toEqual(documents[1]);
  expect(semanticPositions(bundle, evaluations)).toEqual(previous);
  const result = evaluations.findLast(
    (e) =>
      e.view === view && e.modelHash === bundle.presentations[view]!.modelHash,
  )!;
  const symbol = result.correspondence.find(
    (item) => item.subject.qualifiedName === local + '::returnSignal',
  )!.symbol;
  const edge = result.artifact!.edges[Number(symbol.split(':')[1])]!;
  function endpoint(nodeId: string, portId?: string) {
    const usage = result.correspondence.find(
      (entry) => entry.symbol === nodeId,
    )!.subject.qualifiedName;
    const node = result.artifact!.nodes.find((n) => n.id === nodeId)!;
    return usage + '.' + node.ports!.find((p) => p.id === portId)!.name;
  }
  expect(endpoint(edge.from, edge.fromPort)).toBe(local + '::standby.output');
  expect(endpoint(edge.to, edge.toPort)).toBe(local + '::primary.service');
  await button(page, 'Undo source').click();
  await expect(source).toHaveSource(documents[0]!.text);
  await button(page, 'Redo source').click();
  await expect(source).toHaveSource(text);
  await page.reload();
  await startExample(page);
  await page.locator('input[type=file]').setInputFiles({
    name: 'connection.sysml-project.json',
    mimeType: 'application/json',
    buffer,
  });
  await expect(source).toHaveSource(text);
  await openView(page, 'devices');
  await expectRenderedPositions(page, bundle, view);
  const reopened = (await downloadProject(page)).bundle;
  expect(reopened.documents).toEqual(bundle.documents);
  expect(semanticPositions(reopened, evaluations)).toEqual(previous);
});
async function dragToTarget(page: Page, from: Locator, to: Locator) {
  await from.hover();
  await page.mouse.down();
  await to.hover();
}

test('escape, invalid targets and cancellation preserve source and diagram; click and keyboard still work', async ({
  page,
}) => {
  const { from, to, input, output, dialog } = await assembly(page);
  const baseline = (await downloadProject(page)).bundle;
  await dragToTarget(page, from, to);
  await expect(input).toHaveCSS('outline-style', 'dashed');
  await expect(to).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Escape');
  await expect(input).not.toHaveCSS('outline-style', 'dashed');
  await page.mouse.up();
  await expect(dialog).not.toBeVisible();
  await from.dragTo(output);
  await expect(dialog).not.toBeVisible();
  await input.dragTo(to);
  await expect(dialog).not.toBeVisible();
  await from.dragTo(to);
  await expect(dialog).toBeVisible();
  await button(page, 'Cancel').click();
  await expect(from).toBeFocused();
  await input.click();
  const connect = button(page, 'Connect selected port');
  await connect.focus();
  await connect.press('Enter');
  await expect(dialog.getByRole('combobox', { name: 'To port' })).toHaveValue(
    local + '::primary#input',
  );
  await page.keyboard.press('Escape');
  await expect(connect).toBeFocused();
  expect((await downloadProject(page)).bundle).toEqual(baseline);
});

test('locked diagrams and unapplied drafts do not start port gestures', async ({
  page,
}) => {
  const { from, to, source, documents, dialog } = await assembly(page);
  await button(page, 'Lock diagram').click();
  await from.dragTo(to);
  await expect(dialog).not.toBeVisible();
  await button(page, 'Unlock diagram').click();
  await dragToTarget(page, from, to);
  await expect(to).toHaveCSS('outline-style', 'solid');
  const draft = documents[0]!.text + '// draft\n';
  await fillSource(source, draft);
  await expect(button(page, 'Apply source')).toBeEnabled();
  await page.mouse.up();
  await expect(dialog).not.toBeVisible();
  await from.dragTo(to);
  await expect(dialog).not.toBeVisible();
  await expect(source).toHaveSource(draft);
  const { bundle } = await downloadProject(page);
  expect(bundle.documents).toEqual(documents);
  expect(bundle.drafts[0]!.text).toBe(draft);
});
test('different port types and a self-drop cannot open a connection', async ({
  page,
}) => {
  const { from, source, documents, dialog, part } = await assembly(page);
  const text = documents[0]!.text
    .replace('port def Signal;', 'port def Signal;\n    port def Service;')
    .replace('port service : Signal;', 'port service : Service;');
  await fillSource(source, text);
  await button(page, 'Apply source').click();
  const service = (usage: string) =>
    part(usage).getByRole('button', {
      name: 'inout port service : Service',
      exact: true,
    });
  const primary = service('primary');
  const standby = service('standby');
  await expect(primary).toBeVisible();
  await expect(button(page, 'Apply source')).toBeDisabled();
  await dragToTarget(page, from, primary);
  await expect(primary).toHaveCSS('cursor', 'not-allowed');
  await page.mouse.up();
  await expect(dialog).not.toBeVisible();
  await dragToTarget(page, standby, primary);
  await expect(primary).toHaveCSS('outline-style', 'solid');
  await standby.hover();
  await page.mouse.up();
  await expect(dialog).not.toBeVisible();
  await standby.dragTo(primary);
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole('combobox', { name: 'From port', exact: true }),
  ).toHaveValue(local + '::standby#service');
  await expect(
    dialog.getByRole('combobox', { name: 'To port', exact: true }),
  ).toHaveValue(local + '::primary#service');
  await page.keyboard.press('Escape');
  await expect(source).toHaveSource(text);
});
