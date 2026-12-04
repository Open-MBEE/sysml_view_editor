import {
  test,
  expect,
  ready,
  fillSource,
  readSource,
  downloadProject,
  diagramCamera,
  openNamedView,
  moveNode,
  expectRenderedPositions,
} from './support';

test('@critical adds a source file without replacing drafts, rejects duplicates and preserves apply history and reopen', async ({
  page,
}) => {
  await ready(page, { split: true, inspection: false });
  const source = page.getByRole('textbox', {
    name: 'SysML source',
    exact: true,
  });
  await moveNode(
    page,
    page.getByRole('group', { name: 'part pump : Pump', exact: true }),
  );
  const draft = (await readSource(source)) + '\n// retained before adding file';
  await fillSource(source, draft);
  const before = (await downloadProject(page)).bundle;
  const trigger = page.getByRole('button', { name: 'Add file', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', {
    name: 'Add source file',
    exact: true,
  });
  await expect(dialog.getByLabel('Import source file')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(
    dialog.getByRole('button', { name: 'Close', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByLabel('Import source file')).toBeFocused();
  await dialog.getByLabel('File name').fill(before.drafts[0]!.name);
  await dialog.getByRole('button', { name: 'Add file', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('unique relative');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(trigger).toBeFocused();
  expect((await downloadProject(page)).bundle).toEqual(before);
  await trigger.click();
  const text =
    'package Added { part extra : CompressorComponents::Pump; view added : StandardViewDefinitions::InterconnectionView { expose extra; } }';
  await dialog.getByLabel('Import source file').setInputFiles({
    name: 'extra.sysml',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  await expect(dialog.getByLabel('File name')).toHaveValue('extra.sysml');
  await dialog.getByRole('button', { name: 'Add file', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => readSource(source)).toBe(text);
  const added = (await downloadProject(page)).bundle;
  expect(added.documents).toEqual(before.documents);
  expect(added.drafts).toEqual([
    ...before.drafts,
    { name: 'extra.sysml', text },
  ]);
  await page.getByRole('button', { name: 'Apply source', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Apply source', exact: true }),
  ).toBeDisabled();
  expect((await downloadProject(page)).bundle.documents).toEqual(added.drafts);
  await page.getByRole('button', { name: 'Undo source', exact: true }).click();
  expect((await downloadProject(page)).bundle.documents).toEqual(
    before.documents,
  );
  await page.getByRole('button', { name: 'Redo source', exact: true }).click();
  const applied = (await downloadProject(page)).bundle;
  expect(applied.documents).toEqual(added.drafts);
  expect(
    applied.presentations['CompressorViews::pneumatics']?.positions,
  ).toEqual(before.presentations['CompressorViews::pneumatics']?.positions);
  await page.reload();
  await page.locator('input[type=file]').setInputFiles({
    name: 'added.sysml-project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(applied)),
  });
  await expect(
    page.getByRole('button', { name: 'Download project', exact: true }),
  ).toBeEnabled();
  expect((await downloadProject(page)).bundle).toEqual(applied);
  await openNamedView(page, 'CompressorViews::pneumatics');
  await expectRenderedPositions(page, applied, 'CompressorViews::pneumatics');
  await openNamedView(page, 'Added::added');
  await expect(
    page.getByRole('button', {
      name: 'out port outlet : AirOutlet',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('group', {
      name: 'part Added::extra : CompressorComponents::Pump',
      exact: true,
    }),
  ).toBeVisible();
});

test('@critical diagram maximize and browser fullscreen preserve camera, drafts and layout', async ({
  page,
}) => {
  await ready(page, { split: true, inspection: false });
  const source = page.getByRole('textbox', {
    name: 'SysML source',
    exact: true,
  });
  await fillSource(source, (await readSource(source)) + '\n// display draft');
  const before = (await downloadProject(page)).bundle;
  const camera = await diagramCamera(page);
  const maximize = page.getByRole('button', {
    name: 'Maximize diagram',
    exact: true,
  });
  await maximize.focus();
  await page.keyboard.press('Enter');
  await expect(source).toBeHidden();
  const restore = page.getByRole('button', {
    name: 'Restore diagram layout',
    exact: true,
  });
  await expect(restore).toBeFocused();
  await expect.poll(() => diagramCamera(page)).toEqual(camera);
  await restore.click();
  await expect(source).toBeVisible();
  const fullscreen = page.getByRole('button', {
    name: 'Fullscreen diagram',
    exact: true,
  });
  await fullscreen.click();
  await expect(
    page.getByRole('button', { name: 'Exit diagram fullscreen', exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(true);
  await expect.poll(() => diagramCamera(page)).toEqual(camera);
  expect(
    await page.evaluate(
      () => getComputedStyle(document.fullscreenElement!).backgroundColor,
    ),
  ).not.toBe('rgba(0, 0, 0, 0)');
  // Browser-native Escape is platform-managed; exiting through the API emits
  // the same fullscreenchange that updates controls after native Escape.
  await page.evaluate(() => document.exitFullscreen());
  await expect(fullscreen).toBeFocused();
  await expect(source).toBeVisible();
  expect((await downloadProject(page)).bundle).toEqual(before);
});

test('browsing applied views never reports an unapplied draft', async ({
  page,
}) => {
  await ready(page, { split: true, inspection: false });
  const before = (await downloadProject(page)).bundle;
  await page.evaluate(() => {
    const observed: string[] = [];
    Object.assign(window, { draftStatusObserved: observed });
    new MutationObserver(() => {
      if (
        document.body.textContent?.includes('Applied revision · draft pending')
      )
        observed.push('draft pending');
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  await openNamedView(page, 'CompressorViews::pneumatics');
  await page.getByRole('button', { name: 'Fit view', exact: true }).click();
  await page.getByRole('button', { name: 'Read at 100%', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Apply source', exact: true }),
  ).toBeDisabled();
  expect((await downloadProject(page)).bundle.documents).toEqual(
    before.documents,
  );
  expect((await downloadProject(page)).bundle.drafts).toEqual(before.drafts);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { draftStatusObserved: string[] })
          .draftStatusObserved,
    ),
  ).toEqual([]);
});

test('invalid added source retains the accepted model and both drafts', async ({
  page,
}) => {
  await ready(page, { split: true, inspection: false });
  const before = (await downloadProject(page)).bundle;
  await page.getByRole('button', { name: 'Add file', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Add source file',
    exact: true,
  });
  await dialog.getByLabel('Import source file').setInputFiles({
    name: 'invalid.sysml',
    mimeType: 'text/plain',
    buffer: Buffer.from('package Broken { part def'),
  });
  await expect(dialog.getByLabel('File name')).toHaveValue('invalid.sysml');
  await dialog.getByRole('button', { name: 'Add file', exact: true }).click();
  const added = (await downloadProject(page)).bundle;
  await page.getByRole('button', { name: 'Apply source', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Apply source', exact: true }),
  ).toBeEnabled();
  const failed = (await downloadProject(page)).bundle;
  expect(failed.documents).toEqual(before.documents);
  expect(failed.drafts).toEqual(added.drafts);
  await page
    .getByRole('button', { name: 'Discard draft', exact: true })
    .click();
  await expect(
    page
      .getByRole('tablist', { name: 'Source files', exact: true })
      .getByRole('tab', { name: 'invalid.sysml', exact: true }),
  ).toHaveCount(0);
  expect((await downloadProject(page)).bundle.drafts).toEqual(before.drafts);
  await expect(
    page.getByRole('region', { name: 'Diagram', exact: true }),
  ).toBeVisible();
});

test('fullscreen refusal keeps the diagram usable and preserves the project', async ({
  page,
}) => {
  await ready(page, { inspection: false });
  const before = (await downloadProject(page)).bundle;
  // Controlled platform rejection; the successful path above uses the real API.
  await page.evaluate(() => {
    HTMLElement.prototype.requestFullscreen = () =>
      Promise.reject(new Error('Denied'));
  });
  await page
    .getByRole('button', { name: 'Fullscreen diagram', exact: true })
    .click();
  await expect(
    page.getByText(
      'Fullscreen is unavailable. You can still maximize the diagram.',
      { exact: true },
    ),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Maximize diagram', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Restore diagram layout', exact: true }),
  ).toBeVisible();
  expect((await downloadProject(page)).bundle).toEqual(before);
});

test('fullscreen keeps dialogs visible and leaves fullscreen when revealing Inspector', async ({
  page,
}) => {
  await ready(page, { inspection: false });
  await page
    .getByRole('button', { name: 'Fullscreen diagram', exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(true);
  await page
    .getByRole('button', { name: 'Exit diagram fullscreen', exact: true })
    .hover();
  const tooltip = page.getByRole('tooltip', {
    name: 'Exit diagram fullscreen',
    exact: true,
  });
  await expect(tooltip).toBeVisible();
  expect(
    await tooltip.evaluate((element) =>
      document.fullscreenElement?.contains(element),
    ),
  ).toBe(true);
  await page.getByRole('button', { name: 'New part', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New part', exact: true });
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((element) =>
      document.fullscreenElement?.contains(element),
    ),
  ).toBe(true);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page
    .getByRole('button', { name: 'Inspect selection', exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(false);
  await expect(
    page.getByRole('complementary', { name: 'Properties', exact: true }),
  ).toBeVisible();
});

test('document source reveal exits fullscreen when Source is already open in split layout', async ({
  page,
}) => {
  const { openRoverReport } = await import('./document-support');
  const { copySourceSelection } = await import('./support');
  const { pane } = await openRoverReport(page);
  await page
    .getByRole('button', { name: 'Show source and model', exact: true })
    .click();
  const source = page.getByRole('textbox', {
    name: 'SysML source',
    exact: true,
  });
  await expect(source).toBeVisible();
  const before = (await downloadProject(page)).bundle;
  await openNamedView(page, 'RoverViews::architecture');
  await page
    .getByRole('button', { name: 'Fullscreen diagram', exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(true);
  await page
    .getByRole('tab', { name: 'InspectionReport', exact: true })
    .click();
  await pane.getByRole('link', { name: 'rover', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement), {
      timeout: 3000,
    })
    .toBe(false);
  await expect(source).toBeVisible();
  await expect(source).toBeFocused();
  await expect
    .poll(() => copySourceSelection(source))
    .toBe('part rover : InspectionRover;');
  expect((await downloadProject(page)).bundle).toEqual(before);
});
