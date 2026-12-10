// scripts/release-notes.sh, on a throwaway git repository: app commits first, then the rest; the
// body under each subject without the attribution lines; no merge commits; the compare link.
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { check, eq } = require('./helpers.cjs');

const script = path.resolve(__dirname, '../scripts/release-notes.sh');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasker-notes-'));
const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com' } });
const commit = (file, msg) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.appendFileSync(path.join(dir, file), msg + '\n'); git('add', '-A'); git('commit', '-q', '-m', msg); };
const notes = (...a) => execFileSync('bash', [script, ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_REPOSITORY: 'someone/tasker' } });

try {
  console.log('release notes');
  git('init', '-q', '-b', 'main');
  commit('README.md', 'Before the last release');
  git('tag', 'v1');
  commit('docs/a.md', 'Docs: a page');
  commit('app/index.html', 'App: a button\n\nIt does one thing.\n\nAnd a second paragraph.\n\nCo-Authored-By: Someone <x@example.com>\nClaude-Session: https://example.com/s');
  git('checkout', '-q', '-b', 'side'); commit('app/engine.js', 'App: from a branch'); git('checkout', '-q', 'main');
  git('merge', '-q', '--no-ff', 'side', '-m', 'Merge branch side');
  commit('scripts/x.sh', 'Scripts: a helper');

  const out = notes('v1', 'v2');
  const app = out.indexOf('## Changes to the app'), other = out.indexOf('## Documentation and development');
  check(app >= 0 && other > app, 'two sections, the app first');
  const appPart = out.slice(app, other), otherPart = out.slice(other);
  check(appPart.includes('- **App: a button**') && appPart.includes('- **App: from a branch**') && !appPart.includes('Docs:'), 'commits that change app/ are under the app');
  check(otherPart.includes('- **Docs: a page**') && otherPart.includes('- **Scripts: a helper**') && !otherPart.includes('App:'), 'the rest under documentation and development');
  check(out.includes('  It does one thing.\n\n  And a second paragraph.'), 'the body is indented under its subject, paragraphs kept');
  check(!/Co-Authored-By|Claude-Session/.test(out), 'without the attribution lines');
  check(!/Merge branch/.test(out), 'without merge commits');
  check(!out.includes('Before the last release'), 'only the commits since the previous release');
  check(out.trim().endsWith('All commits: https://github.com/someone/tasker/compare/v1...v2'), 'a link to all the commits, at the end');

  git('tag', 'v2'); commit('docs/b.md', 'Docs: after v2');
  check(!notes('v1', 'v2').includes('after v2'), 'once the new tag exists, the notes end at it');
  const first = notes('', 'v0');
  check(first.includes('Before the last release') && !first.includes('All commits'), 'the first release: every commit, and no compare link');
  eq(notes('v2', 'v3').includes('## Changes to the app'), false, 'a section with nothing in it is left out');
} catch (e) { console.log('FATAL', e.message); process.exitCode = 1; }
finally { fs.rmSync(dir, { recursive: true, force: true }); }
