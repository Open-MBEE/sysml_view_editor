import type { Locator } from '@playwright/test';
import { expect, ready, test } from './support';

const drawing = `package Drawing {
    part def Dot;
    part def Canvas {
        part border : Frame;
    }
    part def Frame {
        part tip : Dot;
        attribute size = 0;
    }
}
`;

async function bottomOfValue(node: Locator) {
  const box = await node.getByText(/^size .* = 0$/).boundingBox();
  return box ? box.y + box.height : Infinity;
}

test('overview keeps attribute values inside their symbols and above nested parts', async ({
  page,
}) => {
  await ready(page);
  await page.locator('input[type=file]').setInputFiles({
    name: 'drawing.sysml',
    mimeType: 'text/plain',
    buffer: Buffer.from(drawing),
  });
  const diagram = page.getByRole('region', { name: 'Diagram', exact: true });
  const symbol = (name: string) =>
    diagram.getByRole('group', { name, exact: true });
  const frame = symbol('part def Frame');
  const tip = symbol('part tip : Dot');
  await expect(tip).toBeVisible();
  await expect(frame).toContainText(/size .* = 0/);
  await expect
    .poll(async () => {
      const child = await tip.boundingBox();
      return !!child && (await bottomOfValue(frame)) <= child.y;
    })
    .toBe(true);
  for (const leaf of [
    symbol('attribute size'),
    symbol('part border : Frame'),
  ]) {
    await expect(leaf).toContainText(/size .* = 0/);
    await expect
      .poll(async () => {
        const bounds = await leaf.boundingBox();
        return (
          !!bounds && (await bottomOfValue(leaf)) <= bounds.y + bounds.height
        );
      })
      .toBe(true);
  }
});
