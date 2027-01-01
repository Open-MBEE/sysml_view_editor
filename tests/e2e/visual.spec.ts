import { selectExplorationScope } from './support';
import { openProjectData } from './support';
import { activeWorkspaceTab, openNamedView } from './support';
import { openRoverReport } from './document-support';
import { readFile } from 'node:fs/promises';
import { noViews, assemblyExploration, documents } from './exploration-support';
import {
  test,
  expect,
  hideExplorer,
  ready,
  waitForRoverStartup,
  importAssembly,
  showAssemblyDiagram,
  modelTreeItem,
  openWorkshop,
  importWorkshop,
  sourceHeaderGeometry,
  dragSeparator,
  downloadProject,
  fillSource,
  readSource,
  copySourceSelection,
  observeEvaluations,
  overviewRoutingGeometry,
  diagramSymbol,
  expectSeparateSiblings,
} from './support';
import {
  importRequirementsTraceability,
  waitForRequirements,
  centerRequirementCard,
  expectRequirementsFit,
  zoomRequirementForReading,
  requirementCard,
} from './requirements-support';

for (const theme of ['light', 'dark']) {
  test(`workbench and appearance dialog in ${theme}`, async ({ page }) => {
    const evaluations = await observeEvaluations(page);
    await page.goto('/app');
    await page
      .getByRole('button', { name: 'Load example', exact: true })
      .click();
    await waitForRoverStartup(page);
    const trigger = page.getByRole('button', {
      name: 'Appearance',
      exact: true,
    });
    await trigger.click();
    const dialog = page.getByRole('dialog', {
      name: 'Appearance',
      exact: true,
    });
    await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    // Routing completeness is checked in the overview; readable entry can
    // intentionally show only the first group of a larger diagram.
    await page.getByRole('button', { name: 'Fit view', exact: true }).click();
    const architecture = evaluations.findLast(
      (result) => result.view === 'RoverViews::architecture',
    )!;
    await expect
      .poll(
        async () =>
          (await overviewRoutingGeometry(page, [], architecture.artifact)).hits,
      )
      .toEqual([]);
    await expect(page).toHaveScreenshot(`workbench-${theme}.png`);
    await trigger.click();
    await dialog.getByText('Element base colors', { exact: true }).click();
    await expect(dialog).toHaveScreenshot(`appearance-${theme}.png`);
  });
}

for (const theme of ['light', 'dark']) {
  test(`nested assembly in ${theme}`, async ({ page }) => {
    await ready(page);
    await importAssembly(page);
    await showAssemblyDiagram(page);
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Appearance',
      exact: true,
    });
    await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Diagram', exact: true }),
    ).toHaveScreenshot(`assembly-${theme}.png`);
  });
}

test('workbench and keyboard-operated appearance at a narrow viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await ready(page, { split: false });
  await expect(page).toHaveScreenshot('workbench-narrow.png');
  const trigger = page.getByRole('button', { name: 'Appearance', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Appearance', exact: true });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await expect(
    dialog.getByRole('button', { name: 'Done', exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await expect(dialog).toHaveScreenshot('appearance-narrow.png');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

for (const appearance of [
  { theme: 'light', narrow: false },
  { theme: 'dark', narrow: true },
]) {
  test(`structural authoring dialogs in ${appearance.theme}${appearance.narrow ? ' narrow' : ''}`, async ({
    page,
  }) => {
    if (appearance.narrow)
      await page.setViewportSize({ width: 768, height: 900 });
    await ready(page);
    await importAssembly(page);
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByLabel('Theme', { exact: true })
      .selectOption(appearance.theme);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    for (const [action, title, file] of [
      ['New part', 'New part', 'part'],
      ['Connect ports', 'Connect ports', 'connection'],
    ]) {
      const trigger = page
        .getByRole('group', { name: 'Model header', exact: true })
        .getByRole('button', { name: action!, exact: true });
      await trigger.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: title!, exact: true });
      await expect(dialog).toBeInViewport({ ratio: 1 });
      await expect(
        dialog.getByRole('button', { name: 'Review source', exact: true }),
      ).toBeInViewport({ ratio: 1 });
      await expect(dialog).toHaveScreenshot(
        `authoring-${file}-${appearance.narrow ? (appearance.theme === 'dark' ? 'narrow-dark' : 'narrow') : appearance.theme}.png`,
      );
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
      await expect(trigger).toBeFocused();
    }
  });
}

// Pair light desktop with dark compact layouts instead of multiplying every
// surface across both themes and widths. Functional scenarios own behavior.
for (const theme of ['light', 'dark']) {
  for (const narrow of [false, true]) {
    if (narrow !== (theme === 'dark')) continue;
    test(`resized workspace panels in ${theme}${narrow ? ' narrow' : ''}`, async ({
      page,
    }) => {
      if (narrow) await page.setViewportSize({ width: 768, height: 900 });
      await ready(page);
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      await page
        .getByRole('dialog')
        .getByLabel('Theme', { exact: true })
        .selectOption(theme);
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      if (narrow) {
        await hideExplorer(page);
        const showInspector = page.getByRole('button', {
          name: 'Show Inspector',
          exact: true,
        });
        if (await showInspector.isVisible()) await showInspector.click();
      } else {
        await page
          .getByRole('separator', { name: 'Resize Explorer', exact: true })
          .focus();
        await page.keyboard.press('ArrowRight');
      }
      await page
        .getByRole('button', { name: 'Show Issues', exact: true })
        .click();
      const handle = page.getByRole('separator', {
        name: 'Resize Issues',
        exact: true,
      });
      await expect(
        page.getByRole('button', { name: 'Hide Issues', exact: true }),
      ).toBeFocused();
      await handle.focus();
      await expect(handle).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(
        page.getByRole('region', { name: 'Issues', exact: true }),
      ).toBeVisible();
      await expect(page).toHaveScreenshot(
        `panels-${theme}${narrow ? '-narrow' : ''}.png`,
      );
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const narrow of [false, true]) {
    if (narrow !== (theme === 'dark')) continue;
    test(`model ownership tree in ${theme}${narrow ? ' narrow' : ''}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: narrow ? 768 : 1440, height: 1100 });
      await ready(page, { split: false });
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      await page
        .getByRole('dialog')
        .getByLabel('Theme', { exact: true })
        .selectOption(theme);
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      const explorerDivider = page.getByRole('separator', {
        name: 'Resize Explorer',
        exact: true,
      });
      await explorerDivider.focus();
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
      await expect(explorerDivider).toBeFocused();
      const behavior = modelTreeItem(page, 'CompressorBehavior');
      await behavior.focus();
      await page.keyboard.press('ArrowRight');
      for (const name of ['SensePressure', 'ControlMotor', 'PumpAir']) {
        await modelTreeItem(page, 'CompressorBehavior::' + name).focus();
        await page.keyboard.press('ArrowRight');
      }
      await behavior.focus();
      await page
        .getByTitle('CompressorBehavior', { exact: true })
        .scrollIntoViewIfNeeded();
      // Leave one row of margin after native scrolling, whose integer endpoint
      // can clip a fractional line-height at the Explorer's top edge.
      await page.getByTitle('CompressorBehavior', { exact: true }).hover();
      await page.mouse.wheel(0, -32);
      await expect(
        page.getByTitle('CompressorBehavior', { exact: true }),
      ).toBeInViewport({ ratio: 1 });
      await page
        .getByRole('button', { name: 'Download project', exact: true })
        .hover();
      await expect(
        page.getByRole('complementary', {
          name: 'Project navigation',
          exact: true,
        }),
      ).toHaveScreenshot(`model-tree-${theme}${narrow ? '-narrow' : ''}.png`);
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const narrow of [false, true]) {
    if (narrow !== (theme === 'dark')) continue;
    test(`source editor and search in ${theme}${narrow ? ' narrow' : ''}`, async ({
      page,
    }) => {
      if (narrow) await page.setViewportSize({ width: 768, height: 900 });
      await ready(page);
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      await page
        .getByRole('dialog')
        .getByLabel('Theme', { exact: true })
        .selectOption(theme);
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      const sourcePane = page.getByRole('region', {
        name: 'Source editor',
        exact: true,
      });
      const axis = narrow ? 'height' : 'width';
      const available =
        (await sourcePane.boundingBox())![axis] +
        (await page
          .getByRole('region', { name: 'Diagram', exact: true })
          .boundingBox())![axis];
      await page
        .getByRole('button', { name: 'Show source only', exact: true })
        .click();
      await expect
        .poll(async () => (await sourcePane.boundingBox())![axis])
        .toBeGreaterThanOrEqual(available - 1);
      const source = page.getByRole('textbox', {
        name: 'SysML source',
        exact: true,
      });
      const keyword = source.getByText('package', { exact: true });
      await expect(keyword).toHaveCSS(
        'color',
        theme === 'light' ? 'rgb(109, 58, 198)' : 'rgb(196, 164, 255)',
      );
      await source.press('ControlOrMeta+f');
      const editor = page.getByRole('region', {
        name: 'Source editor',
        exact: true,
      });
      await editor
        .getByRole('textbox', { name: 'Find', exact: true })
        .fill('Compressor');
      await expect(
        editor.getByRole('textbox', { name: 'Replace', exact: true }),
      ).toBeInViewport({ ratio: 1 });
      await expect(page).toHaveScreenshot(
        `source-editor-${theme}${narrow ? '-narrow' : ''}.png`,
      );
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const narrow of [false, true]) {
    if (narrow !== (theme === 'dark')) continue;
    test(`navigable source diagnostics in ${theme}${narrow ? ' narrow' : ''}`, async ({
      page,
    }) => {
      if (narrow) await page.setViewportSize({ width: 768, height: 900 });
      await openWorkshop(page);
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      await page
        .getByRole('dialog')
        .getByLabel('Theme', { exact: true })
        .selectOption(theme);
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      const original = (await downloadProject(page)).bundle.documents[0]!.text;
      await fillSource(
        page.getByRole('textbox', { name: 'SysML source', exact: true }),
        original.replace('part def Motor;', 'part def Motor :> Missing;'),
      );
      await page
        .getByRole('button', { name: 'Apply source', exact: true })
        .click();
      const link = page
        .getByRole('region', { name: 'Issues', exact: true })
        .getByRole('button', { name: /Open model.sysml at line/ })
        .first();
      await expect(link).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Apply source', exact: true }),
      ).toBeEnabled();
      await expect(
        page.getByRole('textbox', { name: 'SysML source', exact: true }),
      ).toHaveAttribute('aria-readonly', 'false');
      await link.focus();
      await expect(link).toBeFocused();
      await expect(page).toHaveScreenshot(
        `diagnostics-${theme}${narrow ? '-narrow' : ''}.png`,
      );
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const narrow of [false, true]) {
    if (narrow !== (theme === 'dark')) continue;
    test(`local recovery dialog in ${theme}${narrow ? ' narrow' : ''}`, async ({
      page,
    }) => {
      if (narrow) await page.setViewportSize({ width: 768, height: 900 });
      await ready(page, { split: false });
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      const trigger = page.getByRole('button', {
        name: 'Local recovery',
        exact: true,
      });
      await trigger.focus();
      await trigger.press('Enter');
      const dialog = page.getByRole('dialog', {
        name: 'Local recovery',
        exact: true,
      });
      await expect(
        dialog.getByText(
          'Local recovery is ready. Unsaved source drafts and diagram positions are saved after edits.',
          { exact: true },
        ),
      ).toBeVisible();
      await expect(dialog).toBeInViewport({ ratio: 1 });
      await expect(
        dialog.getByRole('checkbox', {
          name: 'Save recovery locally',
          exact: true,
        }),
      ).toBeChecked();
      // Fractional dialog bounds can include an outer pixel of the diagram.
      // Isolate this dialog capture; full-page tests cover the actual diagram.
      await expect(dialog).toHaveScreenshot(
        `local-recovery-${theme}${narrow ? '-narrow' : ''}.png`,
        { stylePath: 'tests/e2e/recovery-dialog.css' },
      );
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
      await expect(trigger).toBeFocused();
    });

    test(`engine symbol information in ${theme}${narrow ? ' narrow' : ''}`, async ({
      page,
    }) => {
      if (narrow) await page.setViewportSize({ width: 768, height: 900 });
      await openWorkshop(page);
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Show source only', exact: true })
        .click();
      const source = page.getByRole('textbox', {
        name: 'SysML source',
        exact: true,
      });
      const original = (await downloadProject(page)).bundle.documents[0]!.text;
      await fillSource(
        source,
        original.replace(
          'part def Motor;',
          'part def Motor { doc /* Shared compressor drive.\n\nThis definition powers the primary and standby usages while keeping each usage distinct. */ }',
        ),
      );
      await source.press('ControlOrMeta+Home');
      await source.press('ControlOrMeta+f');
      const find = page
        .getByRole('region', { name: 'Source editor', exact: true })
        .getByRole('textbox', { name: 'Find', exact: true });
      await find.fill('');
      await find.pressSequentially('Motor');
      await find.press('Enter');
      await find.press('Escape');
      await expect.poll(() => copySourceSelection(source)).toBe('Motor');
      await source.press('ArrowRight');
      await source.press('ArrowLeft');
      await page.mouse.move(0, 0);
      await source.press('F1');
      const information = page.getByRole('tooltip', {
        name: 'Symbol information',
        exact: true,
      });
      await expect(information).toContainText('Workshop::Motor');
      await expect(information).toContainText('Shared compressor drive.');
      await expect(information).toContainText('keeping each usage distinct.');
      await expect(source).toHaveAttribute(
        'aria-describedby',
        'source-help source-symbol-info',
      );
      await expect(information).toBeInViewport({ ratio: 1 });
      await expect(page).toHaveScreenshot(
        `symbol-information-${theme}${narrow ? '-narrow' : ''}.png`,
      );
      await source.press('Escape');
      await expect(information).not.toBeVisible();
      await expect(source).toBeFocused();
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const width of [1440, 768, 390]) {
    if (!(
      (theme === 'light' && [1440, 390].includes(width)) ||
      (theme === 'dark' && width === 768)
    ))
      continue;
    test(`OpenMBEE entry surfaces in ${theme} at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      await expect(
        page.getByRole('heading', {
          name: 'OpenMBEE View Editor',
          exact: true,
          level: 1,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'Open app', exact: true }),
      ).toBeInViewport({ ratio: 1 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await expect(page).toHaveScreenshot(`landing-${theme}-${width}.png`, {
        fullPage: true,
      });
      await page.getByRole('link', { name: 'Open app', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Open a project', exact: true }),
      ).toBeFocused();
      await expect(
        page.getByRole('button', { name: 'Load example', exact: true }),
      ).toBeEnabled();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.mouse.move(0, 0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await expect(page).toHaveScreenshot(`launcher-${theme}-${width}.png`, {
        fullPage: true,
      });
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const narrow of [false, true]) {
    if (narrow !== (theme === 'dark')) continue;
    test(`selected structural nodes in ${theme}${narrow ? ' narrow' : ''}`, async ({
      page,
    }) => {
      if (narrow) await page.setViewportSize({ width: 768, height: 900 });
      await ready(page, { split: false });
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
      await dialog.getByRole('button', { name: 'Done', exact: true }).click();
      const tank = page.getByRole('group', {
        name: 'part tank : Tank',
        exact: true,
      });
      await tank.getByText('tank', { exact: true }).click();
      await expect(tank).toHaveClass(/selected/);
      await page
        .getByRole('button', { name: 'Read at 100%', exact: true })
        .click();
      await page.mouse.move(0, 0);
      await expect(
        page.getByRole('region', { name: 'Diagram', exact: true }),
      ).toHaveScreenshot(
        `selected-structure-${theme}${narrow ? '-narrow' : ''}.png`,
      );
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const width of [390, 600]) {
    if (width !== (theme === 'light' ? 390 : 600)) continue;
    test(`mobile project header in ${theme} at ${width}`, async ({ page }) => {
      await ready(page, { split: false });
      await page.setViewportSize({ width, height: 900 });
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
      await dialog.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(dialog).not.toBeVisible();
      await page.mouse.move(0, 0);
      await expect(page.getByRole('banner')).toHaveScreenshot(
        `mobile-header-${theme}-${width}.png`,
      );
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const width of [1440, 768]) {
    if (width !== (theme === 'light' ? 1440 : 768)) continue;
    test(`requirement hierarchy and declared satisfaction in ${theme} at ${width}`, async ({
      page,
    }) => {
      const evaluations = await observeEvaluations(page);
      await ready(page, { split: false });
      await importRequirementsTraceability(page);
      const result = await waitForRequirements(page, evaluations);
      await expect(
        page.getByRole('region', { name: 'Issues', exact: true }),
      ).not.toBeVisible();
      await page.setViewportSize({ width, height: 900 });
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
      await dialog.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(dialog).not.toBeVisible();
      await requirementCard(page, result, 'TraceRequirements::MinimumCapacity')
        .getByRole('button', {
          name: 'Inspect REQ-CAP TraceRequirements::MinimumCapacity',
          exact: true,
        })
        .click();
      await expect(
        page.getByRole('complementary', { name: 'Properties', exact: true }),
      ).toContainText(
        'are model content, not evidence that a test has passed.',
      );
      await expect(
        page.getByRole('button', { name: 'Download project', exact: true }),
      ).toBeEnabled();
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      if (width === 1440)
        await expect(page).toHaveScreenshot(
          `requirements-overview-${theme}.png`,
        );
      if (width === 768) await hideExplorer(page);
      const selectedRequirement = requirementCard(
        page,
        result,
        'TraceRequirements::MinimumCapacity',
      );
      // Establish a final-pane camera origin before the normalized reading zoom.
      await page.getByRole('button', { name: 'Fit view', exact: true }).click();
      await expectRequirementsFit(page);
      await zoomRequirementForReading(page, selectedRequirement);
      await selectedRequirement.focus();
      await selectedRequirement.press('Enter');
      await expect(selectedRequirement).toBeFocused();
      await centerRequirementCard(page, selectedRequirement);
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(`requirements-${theme}-${width}.png`);
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const width of [1440, 768]) {
    if (width !== (theme === 'light' ? 1440 : 768)) continue;
    test(`read-only model exploration in ${theme} at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await noViews(page);
      await page
        .getByRole('button', { name: 'Show model only', exact: true })
        .click();
      const before = (await downloadProject(page)).bundle;
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      await expect(appearance).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Appearance', exact: true }),
      ).toBeFocused();
      if (width === 768) {
        await hideExplorer(page);
        await expect(
          page.getByRole('button', { name: 'Show Explorer', exact: true }),
        ).toBeFocused();
      }
      const scope = page.getByRole('button', {
        name: 'Change exploration scope',
        exact: true,
      });
      const representation = page.getByRole('combobox', {
        name: 'Exploration representation',
        exact: true,
      });
      await page.getByRole('button', { name: 'Fit view', exact: true }).click();
      await scope.focus();
      await expect(scope).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(representation).toBeFocused();
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `exploration-overview-${theme}-${width}.png`,
      );
      await selectExplorationScope(page, 'P::System');
      await expect(scope).toBeEnabled();
      await representation.selectOption('interconnection');
      await expect(
        page.getByRole('group', {
          name: 'part primary : Q::Motor',
          exact: true,
        }),
      ).toBeVisible();
      await expect(representation).toBeEnabled();
      await scope.focus();
      await expect(scope).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(representation).toBeFocused();
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `exploration-structure-${theme}-${width}.png`,
      );
      expect((await downloadProject(page)).bundle).toEqual(before);
    });
  }
}

for (const theme of ['light', 'dark'])
  for (const width of [1440, 768]) {
    if (width !== (theme === 'light' ? 1440 : 768)) continue;
    test(`assembly exploration routing in ${theme} at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await assemblyExploration(page);
      await page
        .getByRole('button', { name: 'Show model only', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
      await dialog.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'Appearance', exact: true }),
      ).toBeFocused();
      if (width === 768) {
        await hideExplorer(page);
        await expect(
          page.getByRole('button', { name: 'Show Explorer', exact: true }),
        ).toBeFocused();
      }
      await page.getByRole('button', { name: 'Fit view', exact: true }).click();
      await expect
        .poll(async () => {
          const g = await overviewRoutingGeometry(page);
          return { hits: g.hits, count: g.labelCount };
        })
        .toEqual({ hits: [], count: 13 });
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `assembly-exploration-overview-${theme}-${width}.png`,
      );
      const scope = page.getByRole('button', {
        name: 'Change exploration scope',
        exact: true,
      });
      await selectExplorationScope(page, 'Assembly::Station');
      await expect(scope).toBeEnabled();
      const representation = page.getByRole('combobox', {
        name: 'Exploration representation',
        exact: true,
      });
      await representation.selectOption('interconnection');
      await expect(representation).toBeEnabled();
      await expect(
        page.getByRole('group', { name: 'part primary : Device', exact: true }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Fit view', exact: true }).click();
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `assembly-exploration-structure-${theme}-${width}.png`,
      );
    });
  }

for (const theme of ['light', 'dark'])
  for (const width of [1440, 768]) {
    if (width !== (theme === 'light' ? 1440 : 768)) continue;
    test(`initial exploration retry in ${theme} at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await ready(page, { split: false });
      let requests = 0;
      await page.route('**/vendor/opensysml/sysml-wasm.wasm', async (route) => {
        requests++;
        if (requests === 2)
          await route.fulfill({
            status: 503,
            body: 'Controlled initial exploration failure',
          });
        else await route.continue();
      });
      await page.locator('input[type=file]').setInputFiles(
        documents.map((file) => ({
          name: file.name,
          mimeType: 'text/plain',
          buffer: Buffer.from(file.text),
        })),
      );
      await expect(
        page.getByText('OpenSysML browser assets are unavailable.', {
          exact: true,
        }),
      ).toBeVisible();
      await page
        .getByRole('button', { name: 'Show model only', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
      await dialog.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'Appearance', exact: true }),
      ).toBeFocused();
      if (width === 768) await hideExplorer(page);
      await page
        .getByRole('button', { name: 'Explore model', exact: true })
        .focus();
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('tooltip')).not.toBeVisible();
      const retry = page.getByRole('button', {
        name: 'Explore model',
        exact: true,
      });
      await retry.focus();
      await expect(retry).toBeFocused();
      await expect(page).toHaveScreenshot(
        `initial-exploration-retry-${theme}-${width}.png`,
      );
    });
  }

for (const theme of ['light', 'dark']) {
  test(`default rover architecture at narrow width in ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    const evaluations = await observeEvaluations(page);
    await page.goto('/app');
    await page
      .getByRole('button', { name: 'Load example', exact: true })
      .click();
    await waitForRoverStartup(page);
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Appearance',
      exact: true,
    });
    await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Appearance', exact: true }),
    ).toBeFocused();
    await hideExplorer(page);
    await expect(
      page.getByRole('button', { name: 'Show Explorer', exact: true }),
    ).toBeFocused();
    await page.mouse.move(0, 0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).not.toBeVisible();
    await activeWorkspaceTab(page).focus();
    await page.getByRole('button', { name: 'Fit view', exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).not.toBeVisible();
    const architecture = evaluations.findLast(
      (result) => result.view === 'RoverViews::architecture',
    )!;
    await expect
      .poll(
        async () =>
          (await overviewRoutingGeometry(page, [], architecture.artifact)).hits,
      )
      .toEqual([]);
    await expect(page).toHaveScreenshot(
      `default-rover-architecture-${theme}-768.png`,
    );
  });
}

for (const theme of ['light', 'dark'])
  for (const width of [1440, 768]) {
    if (width !== (theme === 'light' ? 1440 : 768)) continue;
    test(`rover guided behavior and traceability in ${theme} at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/app');
      await page
        .getByRole('button', { name: 'Load example', exact: true })
        .click();
      await waitForRoverStartup(page);
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
      await dialog.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'Appearance', exact: true }),
      ).toBeFocused();
      if (width === 768) await hideExplorer(page);
      const selector = activeWorkspaceTab(page);
      for (const view of ['mission', 'lifecycle', 'requirements']) {
        await openNamedView(page, 'RoverViews::' + view);
        await expect(selector).toBeEnabled();
        await page
          .getByRole('button', { name: 'Fit view', exact: true })
          .click();
        await page.mouse.move(0, 0);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('tooltip')).not.toBeVisible();
        await selector.focus();
        if (view !== 'requirements') {
          const unlabelled =
            view === 'mission'
              ? Array.from({ length: 8 }, (_, index) => `edge:${index}`)
              : ['edge:0'];
          await expect
            .poll(
              async () =>
                (await overviewRoutingGeometry(page, unlabelled)).hits,
            )
            .toEqual([]);
        }
        await page.evaluate(() => document.fonts.ready);
        await expect(page).toHaveScreenshot(
          `rover-${view}-${theme}-${width}.png`,
        );
      }
    });
  }

for (const theme of ['light', 'dark']) {
  for (const width of [1440, 768]) {
    if (width !== (theme === 'light' ? 1440 : 768)) continue;
    for (const representation of [
      'Requirements table',
      'Traceability matrix',
    ]) {
      test(`${representation} ${theme} ${width}`, async ({ page }) => {
        await ready(page);
        await importRequirementsTraceability(page);
        await expect(
          page.getByRole('button', { name: 'Download project', exact: true }),
        ).toBeEnabled();
        await page
          .getByRole('button', { name: 'Appearance', exact: true })
          .click();
        const dialog = page.getByRole('dialog', {
          name: 'Appearance',
          exact: true,
        });
        await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
        await dialog.getByRole('button', { name: 'Done', exact: true }).click();
        await page.setViewportSize({ width, height: 900 });
        await openProjectData(page, representation);
        const panel = page.getByRole('region', {
          name: representation,
          exact: true,
        });
        await expect(panel.getByRole('table')).toBeVisible();
        await expect(
          panel.getByRole('button', { name: 'Export CSV', exact: true }),
        ).toBeEnabled();
        await expect(page).toHaveScreenshot(
          `${representation === 'Requirements table' ? 'requirements-table' : 'traceability-matrix'}-${theme}-${width}.png`,
        );
      });
    }
  }
}

for (const theme of ['light', 'dark']) {
  for (const width of [1440, 768]) {
    if (width !== (theme === 'light' ? 1440 : 768)) continue;
    test(`editor guide in ${theme} at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await ready(page);
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', { name: 'Appearance' });
      await appearance.getByLabel('Theme').selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      await page.getByRole('button', { name: 'Guide to the editor' }).click();
      const guide = page.getByRole('dialog', { name: 'Editor guide' });
      await expect(guide).toContainText('Find your files and views');
      await expect(page).toHaveScreenshot(`editor-guide-${theme}-${width}.png`);
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const width of [1440, 768]) {
    if (width !== (theme === 'light' ? 1440 : 768)) continue;
    test(`recovery conflict and saved-copy choices in ${theme} at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await ready(page, { split: false });
      const project = (await downloadProject(page)).bundle;
      // Controlled foreign record with a fixed save time; the real manager and
      // IndexedDB compare-and-swap produce the conflict, never a mocked UI state.
      const raw = JSON.stringify({
        format: 'sysml-view-recovery',
        version: 1,
        savedAt: Date.UTC(2026, 10, 10, 9, 30),
        project: JSON.stringify({ ...project, name: 'Other tab recovery' }),
        activeFile: project.drafts[0]!.name,
        activeView: null,
      });
      await page.evaluate(async (raw) => {
        await new Promise<void>((resolve, reject) => {
          const request = indexedDB.open('sysml-view-recovery', 1);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const database = request.result;
            const transaction = database.transaction('recovery', 'readwrite');
            transaction.objectStore('recovery').put(raw, 'latest');
            transaction.oncomplete = () => {
              database.close();
              resolve();
            };
            transaction.onerror = () => reject(transaction.error);
          };
        });
      }, raw);
      await page
        .getByRole('button', { name: 'Show source only', exact: true })
        .click();
      await fillSource(
        page.getByRole('textbox', { name: 'SysML source', exact: true }),
        project.drafts[0]!.text + '\n// work retained in this tab\n',
      );
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      const trigger = page.getByRole('button', {
        name: 'Local recovery',
        exact: true,
      });
      await trigger.click();
      const dialog = page.getByRole('dialog', {
        name: 'Local recovery',
        exact: true,
      });
      await expect(dialog).toContainText(
        'Retry recovery only checks the saved copy; it does not replace your current project.',
      );
      await expect(dialog).toBeInViewport({ ratio: 1 });
      await expect(dialog).toHaveScreenshot(
        `recovery-conflict-${theme}-${width}.png`,
        { stylePath: 'tests/e2e/recovery-dialog.css' },
      );
      await dialog
        .getByRole('button', { name: 'Retry recovery', exact: true })
        .click();
      await expect(dialog).toContainText('Saved copy: Other tab recovery.');
      await expect(dialog.locator('time')).toHaveAttribute(
        'datetime',
        '2026-11-10T09:30:00.000Z',
      );
      await dialog
        .getByText(
          `${project.drafts.length} source files · 0 unapplied drafts`,
          { exact: true },
        )
        .click();
      await expect(
        dialog.getByRole('list', {
          name: 'Recovery source files',
          exact: true,
        }),
      ).toBeVisible();
      await expect(dialog).toBeInViewport({ ratio: 1 });
      await expect(dialog).toHaveScreenshot(
        `recovery-choices-${theme}-${width}.png`,
        { stylePath: 'tests/e2e/recovery-dialog.css' },
      );
      await dialog.getByRole('button', { name: 'Done', exact: true }).focus();
      await page.keyboard.press('Tab');
      await expect
        .poll(() =>
          dialog.evaluate((element) =>
            element.contains(document.activeElement),
          ),
        )
        .toBe(true);
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    });
  }
}

for (const theme of ['light', 'dark']) {
  for (const width of [1440, 768]) {
    if (width !== (theme === 'light' ? 1440 : 768)) continue;
    test(`inherited structural occurrences ${theme} ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const evaluations = await observeEvaluations(page);
      await page.goto('/app');
      await page.locator('input[type=file]').setInputFiles({
        name: 'inherited.sysml-project.json',
        mimeType: 'application/json',
        buffer: await readFile(
          new URL(
            '../fixtures/inherited-members-legacy.sysml-project.json',
            import.meta.url,
          ),
        ),
      });
      await expect(activeWorkspaceTab(page)).toHaveAttribute(
        'title',
        'view:' + 'Views::both',
      );
      await expect
        .poll(() => evaluations.some((view) => view.view === 'Views::both'))
        .toBe(true);
      const view = evaluations.findLast((view) => view.view === 'Views::both')!;
      const inherited = view.correspondence.filter(
        (entry) => entry.subject.qualifiedName === 'Demo::Sat::c',
      );
      expect(inherited).toHaveLength(2);
      expect(inherited[0]!.context).not.toEqual(inherited[1]!.context);
      await page
        .getByRole('button', { name: 'Show model only', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const dialog = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await dialog.getByLabel('Theme', { exact: true }).selectOption(theme);
      await dialog.getByRole('button', { name: 'Done', exact: true }).click();
      await expect(dialog).toBeHidden();
      for (const entry of inherited)
        await expect(diagramSymbol(page, entry.symbol)).toBeVisible();
      await expectSeparateSiblings(page, view.artifact!);
      await expect(
        page.getByRole('region', { name: 'Diagram', exact: true }),
      ).toHaveScreenshot(`inherited-occurrences-${theme}-${width}.png`);
    });
  }
}

for (const theme of ['light', 'dark'])
  for (const width of [1440, 800]) {
    if (width !== (theme === 'light' ? 1440 : 800)) continue;
    test(`source value inspection in ${theme} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 1000 });
      const evaluations = await observeEvaluations(page);
      const buffer = await readFile(
        new URL('../fixtures/source-values.sysml', import.meta.url),
      );
      await page.goto('/app');
      // ABeeZee bundles Latin only. Pin the Unicode fallback in this visual
      // fixture so Greek evidence pointers do not depend on the host desktop.
      await page.addStyleTag({
        content:
          ':root { font-family: "ABeeZee", "Liberation Sans", sans-serif; }',
      });
      await page.locator('input[type=file]').setInputFiles({
        name: 'values.sysml',
        mimeType: 'text/plain',
        buffer,
      });
      await expect(activeWorkspaceTab(page)).toBeEnabled();
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      const view = evaluations.findLast(
        (view) => view.view === 'ReadingViews::configurations',
      )!;
      const binding = view.correspondence.find(
        (entry) =>
          entry.subject.qualifiedName === 'Reading::small::evidence' &&
          view.artifact!.nodes.some((node) => node.id === entry.symbol),
      )!;
      const node = diagramSymbol(page, binding.symbol);
      await node.focus();
      await node.press('Enter');
      await page
        .getByRole('button', { name: 'Inspect selection', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Read at 100%', exact: true })
        .click();
      const details = page.getByRole('region', {
        name: 'Declared source values',
        exact: true,
      });
      await expect(details.locator('pre')).toHaveText(
        '"records/α-evidence.json"',
      );
      await expect(details).toContainText('Reading::small::evidence');
      await expect(page).toHaveScreenshot(
        `source-values-${theme}-${width}.png`,
      );
    });
  }

for (const theme of ['light', 'dark'])
  for (const width of [1440, 390]) {
    if (width !== (theme === 'light' ? 1440 : 390)) continue;
    test(`pane-local source controls in ${theme} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto('/app');
      await importWorkshop(page);
      await page
        .getByRole('button', { name: 'Show source and model', exact: true })
        .click();
      const source = page.getByRole('region', {
        name: 'Source editor',
        exact: true,
      });
      const editor = source.getByRole('textbox', {
        name: 'SysML source',
        exact: true,
      });
      const original = await readSource(editor);
      await fillSource(
        editor,
        original + '\n// Keep this file draft visible in the source header.\n',
      );
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      await page.mouse.move(0, 0);
      await expect(
        source.getByLabel('Unapplied draft in model.sysml', { exact: true }),
      ).toBeVisible();
      await expect
        .poll(async () => (await sourceHeaderGeometry(page)).actionCount)
        .toBe(2);
      await expect
        .poll(async () => (await sourceHeaderGeometry(page)).minInset)
        .toBeGreaterThanOrEqual(0);
      await expect
        .poll(async () => (await sourceHeaderGeometry(page)).reachable)
        .toBe(true);
      await expect
        .poll(async () => (await sourceHeaderGeometry(page)).editorHeight)
        .toBeGreaterThanOrEqual(80);
      await expect(page).toHaveScreenshot(
        `source-pane-header-${theme}-${width}.png`,
      );
      if (width === 390) {
        await dragSeparator(page, 'Resize Source and Diagram', 'y', 2000);
        await expect
          .poll(async () => (await sourceHeaderGeometry(page)).editorHeight)
          .toBeGreaterThanOrEqual(80);
        await expect
          .poll(async () => (await sourceHeaderGeometry(page)).editorHeight)
          .toBeLessThanOrEqual(82);
        await expect
          .poll(async () => (await sourceHeaderGeometry(page)).minInset)
          .toBeGreaterThanOrEqual(0);
        await expect
          .poll(async () => (await sourceHeaderGeometry(page)).reachable)
          .toBe(true);
        await page.mouse.move(0, 0);
        await expect(page).toHaveScreenshot(`source-pane-minimum-${theme}.png`);
      }
    });
  }

for (const theme of ['light', 'dark'])
  for (const width of [1440, 390]) {
    if (width !== (theme === 'light' ? 1440 : 390)) continue;
    test(`composed Model header in ${theme} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto('/app');
      await importWorkshop(page);
      await page
        .getByRole('button', { name: 'Show source and model', exact: true })
        .click();
      const source = page.getByRole('textbox', {
        name: 'SysML source',
        exact: true,
      });
      await fillSource(
        source,
        (await readSource(source)) + '\n// pending source remains unapplied\n',
      );
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      const header = page.getByRole('group', {
        name: 'Model header',
        exact: true,
      });
      await expect(header).toContainText('Applied revision · draft pending');
      await expect(activeWorkspaceTab(page)).toHaveAttribute(
        'title',
        'view:' + 'WorkshopViews::overview',
      );
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `model-header-diagram-${theme}-${width}.png`,
      );
      await openProjectData(page, 'Requirements table');
      await expect(
        page
          .getByRole('region', { name: 'Requirements table', exact: true })
          .getByRole('status'),
      ).toHaveText('0 requirements');
      await expect(
        header.getByText('Project-wide requirements', { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('combobox', { name: 'Named view', exact: true }),
      ).toHaveCount(0);
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `model-header-table-${theme}-${width}.png`,
      );
    });
  }

for (const theme of ['light', 'dark']) {
  for (const width of [1440, 390]) {
    if (width !== (theme === 'light' ? 1440 : 390)) continue;
    test(`sectioned Explorer in ${theme} at ${width}px`, async ({ page }) => {
      await ready(page, { split: false });
      await page.setViewportSize({ width, height: 900 });
      const show = page.getByRole('button', {
        name: 'Show Explorer',
        exact: true,
      });
      if (await show.isVisible()) await show.click();
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      const nav = page.getByRole('complementary', {
        name: 'Project navigation',
        exact: true,
      });
      for (const section of ['Files', 'Views', 'Model'])
        await expect(
          nav.getByRole('button', { name: section, exact: true }),
        ).toHaveAttribute('aria-expanded', 'true');
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `explorer-sections-${theme}-${width}.png`,
      );
      await nav.getByRole('button', { name: 'Files', exact: true }).click();
      await nav.getByRole('button', { name: 'Views', exact: true }).click();
      await nav
        .getByRole('button', { name: 'Expand all model elements', exact: true })
        .click();
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `explorer-model-${theme}-${width}.png`,
      );
    });
  }
}

test('workbench selection and focus in forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.goto('/app');
  await importWorkshop(page);
  await page
    .getByRole('button', { name: 'Show source and model', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Open workspace tab', exact: true })
    .focus();
  await expect(activeWorkspaceTab(page)).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page).toHaveScreenshot(
    'workbench-forced-colors-selection-focus.png',
  );
});

for (const theme of ['light', 'dark'])
  for (const width of [1440, 390]) {
    if (width !== (theme === 'light' ? 1440 : 390)) continue;
    test(`generated document and embedded view in ${theme} at ${width}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const { pane } = await openRoverReport(page);
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      if (width === 390) await hideExplorer(page);
      const embedded = pane.getByRole('group', {
        name: 'Embedded diagram RoverViews::architecture',
        exact: true,
      });
      await expect(embedded).toHaveAttribute('data-state', 'rendered');
      await pane
        .getByRole('heading', { name: 'Inspection Rover Report', exact: true })
        .scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `document-report-${theme}-${width}.png`,
      );
      await embedded.scrollIntoViewIfNeeded();
      await embedded
        .getByRole('button', { name: 'Fit view', exact: true })
        .click();
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `document-embedded-${theme}-${width}.png`,
      );
    });
  }

for (const theme of ['light', 'dark'])
  for (const width of [1440, 390]) {
    if (width !== (theme === 'light' ? 1440 : 390)) continue;
    test(`workspace content picker in ${theme} at ${width}`, async ({
      page,
    }) => {
      await ready(page, { split: false, inspection: false });
      // The reference keeps the desktop camera when narrowing the window.
      // Nodes can be visible before the initial fit has finished.
      if (width === 390)
        await expect(
          page.getByLabel('Current zoom', { exact: true }),
        ).toHaveText('69%');
      await page.setViewportSize({ width, height: 900 });
      await hideExplorer(page);
      await page
        .getByRole('button', { name: 'Appearance', exact: true })
        .click();
      const appearance = page.getByRole('dialog', {
        name: 'Appearance',
        exact: true,
      });
      await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
      await appearance
        .getByRole('button', { name: 'Done', exact: true })
        .click();
      await expect(appearance).not.toBeVisible();
      const trigger = page.getByRole('button', {
        name: 'Open workspace tab',
        exact: true,
      });
      await trigger.focus();
      await trigger.press('Enter');
      const picker = page.getByRole('dialog', {
        name: 'Open workspace tab',
        exact: true,
      });
      await expect(picker).toBeVisible();
      await expect(
        picker.getByRole('button', { name: 'Requirements table', exact: true }),
      ).toBeVisible();
      const bounds = await picker.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(
        `workspace-picker-${theme}-${width}.png`,
      );
      await page.keyboard.press('Escape');
      await expect(picker).not.toBeVisible();
      await expect(trigger).toBeFocused();
    });
  }

for (const [width, theme] of [
  [1440, 'light'],
  [1440, 'dark'],
  [390, 'light'],
  [390, 'dark'],
] as const) {
  test(`file dialog and diagram expansion at ${width}px in ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await ready(page, { split: false, inspection: false });
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    const appearance = page.getByRole('dialog', {
      name: 'Appearance',
      exact: true,
    });
    await appearance.getByLabel('Theme', { exact: true }).selectOption(theme);
    await appearance.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: 'Add file', exact: true }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Add source file',
      exact: true,
    });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveScreenshot(`add-file-${width}-${theme}.png`);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page
      .getByRole('button', { name: 'Maximize diagram', exact: true })
      .click();
    await expect(
      page.getByRole('button', { name: 'Restore diagram layout', exact: true }),
    ).toBeVisible();
    await expect(page).toHaveScreenshot(
      `diagram-expanded-${width}-${theme}.png`,
    );
  });
}
