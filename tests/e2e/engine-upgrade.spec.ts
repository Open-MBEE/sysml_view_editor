import { readFile } from 'node:fs/promises';
import {
  test,
  expect,
  downloadProject,
  observeEvaluations,
  expectRenderedPositions,
  semanticPositions,
} from './support';
import type { ProjectBundle } from '../../src/lib/workspace/persistence';

test('opens a project positioned with OpenSysML 0.10 without losing sources, identities or saved geometry', async ({
  page,
}) => {
  const fixture = JSON.parse(
    await readFile(
      new URL(
        '../fixtures/opensysml-0.10-positioned.sysml-project.json',
        import.meta.url,
      ),
      'utf8',
    ),
  ) as ProjectBundle;
  const results = await observeEvaluations(page);
  await page.goto('/app');
  await page.locator('input[type=file]').setInputFiles({
    name: 'legacy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  const root = page.getByRole('group', {
    name: 'part def P::System',
    exact: true,
  });
  await expect(root).toBeVisible();
  await expect
    .poll(() => results.some((r) => r.view === 'V::structure'))
    .toBe(true);
  const evaluation = results.findLast((r) => r.view === 'V::structure')!;
  expect(evaluation.modelHash).toBe(
    fixture.presentations['V::structure']!.modelHash,
  );
  expect(
    evaluation.correspondence
      .filter((c) => !c.symbol.startsWith('edge:'))
      .map((c) => c.subject.qualifiedName)
      .sort(),
  ).toEqual(['P::System', 'P::System::primary', 'P::System::standby']);
  const saved = (await downloadProject(page)).bundle;
  expect(saved).toEqual(fixture);
  await expectRenderedPositions(page, fixture, 'V::structure');
  expect(semanticPositions(saved, results)).toEqual(
    semanticPositions(fixture, results),
  );
});

type Correspondence =
  import('../../src/lib/workspace/views').EvaluatedView['correspondence'];
// OpenSysML 0.14 rejects a second fixed subject value in a satisfy-by.
// Keep the original documents and their hashes as a negative control.
const bindingChanges: Record<
  string,
  { subjects: number[]; satisfactions: number[]; hash: string }
> = {
  'requirements-traceability': {
    subjects: [15, 22, 29],
    satisfactions: [31, 32, 33],
    hash: 'dc8195d04c5cafe0a83581135faa18b74f49d718c1293bf2c85945cbf93a6561',
  },
  'inspection-rover': {
    subjects: [26, 30, 34, 38],
    satisfactions: [40, 41, 42, 43],
    hash: 'db24c876dfe94f81154867deadb32621c5c1743877e799cc945dc1d936b15b33',
  },
  'air-compressor': {
    subjects: [45, 46, 47, 48, 49, 50],
    satisfactions: [52, 53, 54, 55, 56, 57],
    hash: '1e754ce5055dfa8724cf63549fd41f0acc8cc2d592900b4ad01c61f976a716bd',
  },
};
const requirementsFile = 'requirements.sysml';
const insertion = 'default ';

function correctedBindings(
  documents: ProjectBundle['documents'],
  lines: number[],
) {
  const edits: number[] = [];
  const corrected = documents.map((doc) => {
    if (doc.name !== requirementsFile) return doc;
    const original = doc.text.split('\n');
    const text = original
      .map((line, i) => {
        if (!lines.includes(i + 1)) return line;
        expect(line).toMatch(/subject \w+ = /);
        const at = line.indexOf(' = ') + 1;
        const prefix =
          original.slice(0, i).join('\n') + '\n' + line.slice(0, at);
        edits.push(Buffer.byteLength(prefix));
        return line.slice(0, at) + insertion + line.slice(at);
      })
      .join('\n');
    return { ...doc, text };
  });
  expect(edits).toHaveLength(lines.length);
  return { corrected, edits };
}

// Translate legacy byte spans through exactly those insertions, including
// enclosed declarations and occurrence contexts. Names and symbols stay fixed.
function shiftedPositions(items: Correspondence, edits: number[]) {
  const shift = (n: number) =>
    n + edits.filter((at) => at <= n).length * insertion.length;
  const shiftId = (id: string) =>
    id.replace(/^requirements\.sysml@(\d+):(\d+)$/, (_, start, length) => {
      const offset = shift(Number(start));
      return (
        requirementsFile +
        '@' +
        offset +
        ':' +
        (shift(Number(start) + Number(length)) - offset)
      );
    });
  return items.map((item) => {
    const { origin } = item.subject;
    const subject = { ...item.subject, id: shiftId(item.subject.id) };
    if (origin?.file === requirementsFile) {
      const offset = shift(origin.offset);
      subject.origin = {
        ...origin,
        offset,
        length: shift(origin.offset + origin.length) - offset,
        ...(origin.nameOffset === undefined
          ? {}
          : { nameOffset: shift(origin.nameOffset) }),
      };
    }
    return { ...item, subject, context: item.context.map(shiftId) };
  });
}

test('retains 0.10 declaration-to-position identities across structural, requirements and behavior fixtures', async ({
  page,
}) => {
  const { readdir } = await import('node:fs/promises');
  const { readModelSnapshot } = await import('../../src/lib/workspace/project');
  const { validateEvaluation } = await import('../../src/lib/workspace/views');
  const { readWorkerReply } =
    await import('../../src/lib/engines/workers/schema');

  // #18 intentionally adds inherited descendants and resolves declared edges
  // to their actual ports. Retain every original identity in the old fixture;
  // assert the reviewed additions separately instead of replacing that fixture.
  // The engine also draws the definition typing each requirement's subject.
  const inherited = Object.assign(
    {},
    ...(await Promise.all(
      [
        'inherited-members-compressor-correspondence.json',
        'requirement-subject-types-correspondence.json',
      ].map(async (name) =>
        JSON.parse(
          await readFile(
            new URL('../fixtures/' + name, import.meta.url),
            'utf8',
          ),
        ),
      ),
    )),
  ) as Record<
    string,
    {
      correspondence: Correspondence;
      edges?: Record<string, unknown>[];
    }
  >;
  const fixture = JSON.parse(
    await readFile(
      new URL(
        '../fixtures/opensysml-0.10-correspondence.json',
        import.meta.url,
      ),
      'utf8',
    ),
  ) as {
    samples: Record<
      string,
      {
        documents: ProjectBundle['documents'];
        views: {
          view: string;
          modelHash: string;
          kind: string;
          correspondence: Correspondence;
          edges?: Record<string, unknown>[];
        }[];
      }
    >;
  };
  const worker =
    '/assets/' +
    (await readdir(new URL('../../build/assets/', import.meta.url))).find(
      (n) => n.startsWith('semantic.worker-') && n.endsWith('.js'),
    )!;
  await page.goto('/app');
  async function request(input: unknown) {
    const reply = readWorkerReply(
      await page.evaluate(
        ({ worker, input }) =>
          new Promise((resolve) => {
            const w = new Worker(worker, { type: 'module' });
            const timer = setTimeout(() => {
              w.terminate();
              resolve({ error: 'Compatibility worker timed out.' });
            }, 60000);
            w.onmessage = (e) => {
              clearTimeout(timer);
              w.terminate();
              resolve(e.data);
            };
            w.onerror = (e) => {
              clearTimeout(timer);
              w.terminate();
              resolve({ error: e.message });
            };
            w.postMessage(input);
          }),
        { worker, input },
      ),
    );
    if ('error' in reply) throw new Error(reply.error);
    return reply.value;
  }
  for (const [name, sample] of Object.entries(fixture.samples)) {
    const common = {
      protocolVersion: 1,
      base: '/vendor/opensysml/',
      documents: sample.documents,
    };
    const update = bindingChanges[name];
    const { corrected, edits } = correctedBindings(
      sample.documents,
      update?.subjects ?? [],
    );
    if (update) {
      const original = readModelSnapshot(
        await request({ ...common, operation: 'parse' }),
      );
      for (const view of sample.views)
        expect(original.modelHash).toBe(view.modelHash);
      const errors = original.diagnostics.filter((d) => d.severity === 'error');
      expect(
        errors.map((d) => d.line).sort((a, b) => Number(a) - Number(b)),
      ).toEqual(update.satisfactions);
      for (const error of errors) {
        expect(error.file).toBe(requirementsFile);
        expect(error.message).toContain('cannot override the binding value');
      }
    }
    common.documents = corrected;
    const model = readModelSnapshot(
      await request({ ...common, operation: 'parse' }),
    );
    expect(
      model.diagnostics.filter((d) => d.severity === 'error'),
      name,
    ).toEqual([]);
    for (const view of sample.views) {
      expect(model.modelHash).toBe(update?.hash ?? view.modelHash);
      const result = validateEvaluation(
        await request({
          ...common,
          operation: 'evaluate',
          modelHash: model.modelHash,
          view: view.view,
        }),
        model.modelHash,
        view.view,
        common.documents,
      );
      expect(result.status, view.view).toBe('complete');
      expect(result.artifact?.kind, view.view).toBe(view.kind);
      const current = result.correspondence.filter(
        (c) => !c.symbol.startsWith('edge:'),
      );
      const legacySymbols = new Set(view.correspondence.map((c) => c.symbol));
      expect(
        current.filter((c) => legacySymbols.has(c.symbol)),
        view.view,
      ).toEqual(shiftedPositions(view.correspondence, edits));
      expect(
        current.filter((c) => !legacySymbols.has(c.symbol)),
        view.view + ' inherited additions',
      ).toEqual(
        shiftedPositions(inherited[view.view]?.correspondence ?? [], edits),
      );
      if (view.edges) {
        const pick = (edge: Record<string, unknown>) =>
          Object.fromEntries(
            Object.entries(edge).filter(([key]) =>
              ['from', 'to', 'fromPort', 'toPort', 'kind', 'label'].includes(
                key,
              ),
            ),
          );
        const sort = (items: Record<string, unknown>[]) =>
          items.sort((a, b) =>
            JSON.stringify(a).localeCompare(JSON.stringify(b)),
          );
        expect(
          sort(result.artifact!.edges.map((edge) => pick({ ...edge }))),
          view.view + ' declared endpoints',
        ).toEqual(sort((inherited[view.view]?.edges ?? view.edges).map(pick)));
      }
    }
  }
});
