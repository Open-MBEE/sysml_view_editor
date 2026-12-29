import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Unknown events and paths deliberately retain visual coverage.
export function testPlan(event, paths = [], baseRef = 'develop') {
  if (
    event !== 'pull_request' ||
    /^(main|release\/.*|hotfix\/.*)$/.test(baseRef)
  )
    return { full: true, visual: false };
  const documentationOnly =
    paths.length > 0 &&
    paths.every((path) =>
      /^(docs\/.*\.md|[^/]+\.md|LICENSE|NOTICE|\.github\/CODEOWNERS)$/.test(
        path,
      ),
    );
  return { full: false, visual: !documentationOnly };
}

export function browserJobs({ full, visual }) {
  const total = full ? 4 : 1;
  const jobs = Array.from({ length: total }, (_, index) => ({
    suite: full ? 'functional' : 'critical',
    index: index + 1,
    total,
  }));
  // The visual cases share one spec file, so keep that file on its own runner.
  if (full || visual) jobs.push({ suite: 'visual', index: 1, total: 1 });
  return jobs;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const event = process.env.GITHUB_EVENT_NAME;
  let paths = [];
  if (event === 'pull_request') {
    const base = process.env.PR_BASE_SHA;
    if (!/^[a-f0-9]{40}$/.test(base ?? '')) {
      throw new Error(
        'A full PR base SHA is required to select browser coverage',
      );
    }
    paths = execFileSync('git', ['diff', '--name-only', '-z', base, 'HEAD'], {
      encoding: 'utf8',
    })
      .split('\0')
      .filter(Boolean);
  }
  const plan = testPlan(event, paths, process.env.PR_BASE_REF);
  const output = `browsers=${JSON.stringify(browserJobs(plan))}\n`;
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, output);
  process.stdout.write(output);
}
