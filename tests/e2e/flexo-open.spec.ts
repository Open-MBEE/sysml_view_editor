import type { Page, Route } from '@playwright/test';
import {
  test,
  expect,
  waitForLauncher,
  downloadProject,
  fillSource,
  observeExplorations,
} from './support';

const project = '11111111-1111-4111-8111-111111111111';
const branch = '22222222-2222-4222-8222-222222222222';
const otherBranch = '44444444-4444-4444-8444-444444444444';
const commit = '33333333-3333-4333-8333-333333333333';
const projects = '/flexo-api/projects';
const branches = `${projects}/${project}/branches`;
const snapshotPath = `${branches}/${branch}/snapshot`;
const text =
  'package Drawing {\n  part def Mark;\n  part def Canvas { part spot : Mark; }\n}\n';
const snapshot = { project, branch, commit, count: 12, pages: 4, text };

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}

// Only the optional gateway is simulated. The production editor and its
// pinned browser engines still parse and explore the returned notation.
async function installGateway(
  page: Page,
  respond: (route: Route) => Promise<void>,
) {
  const requests: string[] = [];
  await page.route('**/app', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      '<head>',
      '<head><meta name="flexo-gateway" content="enabled">',
    );
    await route.fulfill({ response, body });
  });
  await page.route('**/flexo-api/**', async (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()['x-flexo-client']).toBe('editor');
    expect(request.headers().authorization).toBeUndefined();
    const url = new URL(request.url());
    expect(url.origin).toBe(new URL(page.url()).origin);
    expect(url.search).toBe('');
    requests.push(url.pathname);
    if (url.pathname === projects)
      return route.fulfill({
        json: [{ id: project, name: 'Drawing project' }],
      });
    if (url.pathname === branches)
      return route.fulfill({
        json: [
          { id: branch, name: 'main' },
          { id: otherBranch, name: 'review' },
        ],
      });
    expect([snapshotPath, `${branches}/${otherBranch}/snapshot`]).toContain(
      url.pathname,
    );
    await respond(route);
  });
  return requests;
}

async function selectBranch(page: Page) {
  await button(page, 'Open from Flexo').click();
  const picker = page.getByRole('dialog');
  await picker
    .getByRole('combobox', { name: 'Project', exact: true })
    .selectOption(project);
  await picker
    .getByRole('combobox', { name: 'Branch', exact: true })
    .selectOption(branch);
}

test('the ordinary launcher does not advertise or contact a Flexo gateway', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/flexo-api/'))
      requests.push(request.url());
  });
  await page.goto('/app');
  await waitForLauncher(page);
  await expect(button(page, 'Open from Flexo')).toHaveCount(0);
  expect(requests).toEqual([]);
});

test('@critical retries a failed Flexo snapshot, opens the selected commit and reopens its local copy offline', async ({
  page,
}) => {
  const results = await observeExplorations(page);
  let attempts = 0;
  const requests = await installGateway(page, (route) =>
    ++attempts === 1
      ? route.fulfill({ status: 503, json: { error: 'Snapshot unavailable' } })
      : route.fulfill({ json: snapshot }),
  );
  await page.goto('/app');
  await waitForLauncher(page);
  expect(requests).toEqual([]);
  await selectBranch(page);
  const picker = page.getByRole('dialog');
  await expect(picker.getByRole('alert')).toHaveText('Snapshot unavailable');
  await expect(button(page, 'Open local copy')).toBeDisabled();
  await button(page, 'Retry').click();
  await expect(picker).toContainText(commit);
  await button(page, 'Open local copy').click();
  const canvas = page.getByRole('group', {
    name: 'part def Canvas',
    exact: true,
  });
  await expect(canvas).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('modified');
  await expect(page.getByRole('banner')).toContainText('Flexo copy');
  await expect(page.getByRole('banner')).toContainText(commit.slice(0, 8));
  await expect.poll(() => results.length).toBeGreaterThan(0);
  const { correspondence, artifact } = results.at(-1)!;
  const symbol = (qualifiedName: string) =>
    correspondence.find(
      (item) =>
        !item.symbol.startsWith('edge:') &&
        item.subject.qualifiedName === qualifiedName,
    )!.symbol;
  const spot = symbol('Drawing::Canvas::spot');
  expect(artifact!.nodes.find((node) => node.id === spot)!.parent).toBe(
    symbol('Drawing::Canvas'),
  );
  const { bundle, buffer } = await downloadProject(page);
  expect(bundle.documents).toEqual([{ name: 'generated.sysml', text }]);
  expect(bundle.drafts).toEqual(bundle.documents);

  await page.unroute('**/app');
  await page.reload();
  await waitForLauncher(page);
  await expect(button(page, 'Open from Flexo')).toHaveCount(0);
  const choice = page.waitForEvent('filechooser');
  await button(page, 'Open files or project').click();
  const chooser = await choice;
  await chooser.setFiles({
    name: 'drawing.sysml-project.json',
    mimeType: 'application/json',
    buffer,
  });
  await expect(canvas).toBeVisible();
  expect((await downloadProject(page)).bundle).toEqual(bundle);
  expect(requests).toEqual([projects, branches, snapshotPath, snapshotPath]);
});

test('Flexo cancel, declined replacement and invalid generated source preserve a local draft', async ({
  page,
}) => {
  let notation = text;
  await installGateway(page, (route) =>
    route.fulfill({ json: { ...snapshot, text: notation } }),
  );
  await page.goto('/app');
  await waitForLauncher(page);
  await button(page, 'New project').click();
  await page
    .getByRole('textbox', { name: 'Project name', exact: true })
    .fill('Bench');
  await button(page, 'Create project').click();
  const source = page.getByRole('textbox', {
    name: 'SysML source',
    exact: true,
  });
  await expect(source).toHaveSource('package Bench {\n\n}\n');
  const before = (await downloadProject(page)).bundle;
  const draft = before.documents[0]!.text + '// local draft\npart';
  await fillSource(source, draft);
  await expect(page.getByRole('banner')).toContainText('modified');
  await button(page, 'Projects').click();
  await waitForLauncher(page);
  await selectBranch(page);
  await expect(button(page, 'Open local copy')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Open from Flexo')).toBeFocused();
  await selectBranch(page);
  let confirmation = '';
  page.once('dialog', async (dialog) => {
    confirmation = dialog.message();
    await dialog.dismiss();
  });
  await button(page, 'Open local copy').click();
  await expect
    .poll(() => confirmation)
    .toBe(
      'Replace this project and discard changes that have not been downloaded?',
    );
  await waitForLauncher(page);

  notation = 'package Broken { part def';
  await selectBranch(page);
  page.once('dialog', (dialog) => dialog.accept());
  await button(page, 'Open local copy').click();
  await expect(page.getByRole('alert')).toHaveText(
    'Source has errors; the last applied model is retained.',
  );
  await button(page, 'Resume project').click();
  await expect(source).toHaveSource(draft);
  expect((await downloadProject(page)).bundle).toEqual({
    ...before,
    drafts: [{ name: 'model.sysml', text: draft }],
  });
});

test('switching branches invalidates the preview and rejects a snapshot from the previous branch', async ({
  page,
}) => {
  await installGateway(page, (route) => route.fulfill({ json: snapshot }));
  await page.goto('/app');
  await waitForLauncher(page);
  await selectBranch(page);
  const picker = page.getByRole('dialog', {
    name: 'Open from Flexo',
    exact: true,
  });
  await expect(picker).toContainText(commit);
  await expect(button(page, 'Open local copy')).toBeEnabled();
  await picker
    .getByRole('combobox', { name: 'Branch', exact: true })
    .selectOption(otherBranch);
  await expect(picker.getByRole('alert')).toHaveText(
    'Flexo returned incomplete or mismatched data.',
  );
  await expect(picker).not.toContainText(commit);
  await expect(button(page, 'Open local copy')).toBeDisabled();
  await button(page, 'Cancel').click();
  await expect(button(page, 'Open from Flexo')).toBeFocused();
  await expect(button(page, 'Resume project')).toHaveCount(0);
});
