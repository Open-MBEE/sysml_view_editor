import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserJobs, testPlan } from './ci-test-plan.mjs';

test('scheduled, manual and release pushes keep the complete browser suite', () => {
  for (const event of ['schedule', 'workflow_dispatch', 'push', undefined]) {
    assert.deepEqual(testPlan(event), { full: true, visual: false });
  }
});

test('documentation-only PRs retain critical workflows without screenshots', () => {
  assert.deepEqual(
    testPlan('pull_request', [
      'README.md',
      'docs/testing.md',
      '.github/CODEOWNERS',
    ]),
    { full: false, visual: false },
  );
});

test('code, assets, examples, tooling and unknown paths retain visual coverage', () => {
  for (const path of [
    'src/lib/ui/workbench.css',
    'public/logo.svg',
    'examples/example.sysml',
    'tests/e2e/visual.spec.ts',
    'package-lock.json',
    'playwright.config.ts',
    '.github/workflows/ci.yml',
    'docs/diagram.html',
    'new-surface/file',
  ]) {
    assert.deepEqual(testPlan('pull_request', ['README.md', path]), {
      full: false,
      visual: true,
    });
  }
  assert.deepEqual(testPlan('pull_request', []), { full: false, visual: true });
});

test('release-targeted PRs require the full suite before merging', () => {
  for (const branch of ['main', 'release/0.2', 'hotfix/parser']) {
    assert.deepEqual(testPlan('pull_request', ['README.md'], branch), {
      full: true,
      visual: false,
    });
  }
});

test('full runs split functional files across four jobs and run visuals once', () => {
  const jobs = browserJobs(testPlan('workflow_dispatch'));
  assert.deepEqual(jobs, [
    { suite: 'functional', index: 1, total: 4 },
    { suite: 'functional', index: 2, total: 4 },
    { suite: 'functional', index: 3, total: 4 },
    { suite: 'functional', index: 4, total: 4 },
    { suite: 'visual', index: 1, total: 1 },
  ]);
  assert.deepEqual(browserJobs(testPlan('pull_request', [], 'main')), jobs);
});

test('ordinary PRs keep the critical subset and only add visuals for code', () => {
  const critical = { suite: 'critical', index: 1, total: 1 };
  assert.deepEqual(browserJobs(testPlan('pull_request', ['README.md'])), [
    critical,
  ]);
  assert.deepEqual(browserJobs(testPlan('pull_request', ['src/app.ts'])), [
    critical,
    { suite: 'visual', index: 1, total: 1 },
  ]);
});
