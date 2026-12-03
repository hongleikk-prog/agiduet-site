// Runs scripts/news-merge.mjs against a fake GitHub API (no network) and checks
// which calls it makes. Run with: node --test scripts/news-merge.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const DATE = '2026-12-01';
const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);

function newsText() {
  const item = (n) => ({ title: `标题 ${n}`, summary: `摘要 ${n}`, title_en: `Title ${n}`, summary_en: `Summary ${n}`, source_name: 'Reuters', source_url: `https://www.reuters.com/x/${n}`, published_at: `${DATE}T07:00:00+08:00` });
  return JSON.stringify({ date: DATE, updated_at: `${DATE}T08:00:00+08:00`, sections: ['ai', 'world', 'sg'].map((id) => ({ id, items: [1, 2, 3].map((n) => item(`${id}${n}`)) })) });
}

// Fake API: a list of [method, path-regex, response]. Unmatched calls answer [].
const mock = `
const routes = JSON.parse(process.env.FAKE_ROUTES);
globalThis.__calls = [];
globalThis.fetch = async (url, opts = {}) => {
  const path = url.replace('https://api.github.com', '');
  const method = opts.method || 'GET';
  process.stderr.write('CALL ' + method + ' ' + path + '\\n');
  const r = routes.find(([m, re]) => m === method && new RegExp(re).test(path));
  const body = r ? r[2] : [];
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(text, { status: 200, headers: { 'content-type': 'application/json' } });
};`;

function run(env, routes) {
  const res = spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(mock), join(here, 'news-merge.mjs')], {
    env: { ...process.env, GITHUB_STEP_SUMMARY: '', REPO: 'o/r', GH_TOKEN: 'x', HEAD_BRANCH: `news/${DATE}`, HEAD_SHA: SHA, RUN_URL: 'https://example.invalid/run', FAKE_ROUTES: JSON.stringify(routes), ...env },
    encoding: 'utf8',
  });
  assert.equal(res.status, 0, res.stderr);
  return res.stderr.split('\n').filter((l) => l.startsWith('CALL ')).map((l) => l.slice(5));
}

const openPr = (sha = SHA) => ({ number: 7, html_url: 'https://github.com/o/r/pull/7', head: { ref: `news/${DATE}`, sha, repo: { full_name: 'o/r' } }, base: { ref: 'main' }, user: { login: 'hongleikk-prog' } });
const file = [{ filename: `news/${DATE}.json`, status: 'added' }];
const issue = { number: 3, title: `每日新闻失败 / News failed: ${DATE}` };

test('success: merges, dispatches deploy, closes the old news-failed issue', () => {
  const calls = run({ CONCLUSION: 'success' }, [
    ['GET', 'pulls\\?state=open', [openPr()]],
    ['GET', '/pulls/7/files', file],
    ['GET', '/contents/', newsText()],
    ['GET', '/issues\\?state=open', [issue]],
  ]);
  assert.ok(calls.some((c) => c.startsWith('PUT /repos/o/r/pulls/7/merge')));
  assert.ok(calls.some((c) => c.startsWith('POST /repos/o/r/actions/workflows/pages.yml/dispatches')));
  assert.ok(calls.includes('PATCH /repos/o/r/issues/3'), calls.join('\n'));
});

test('repeat run for an already merged commit opens no issue', () => {
  const calls = run({ CONCLUSION: 'success' }, [
    ['GET', 'pulls\\?state=open', []],
    ['GET', 'pulls\\?state=closed', [{ ...openPr(), merged_at: `${DATE}T00:10:00Z` }]],
  ]);
  assert.ok(!calls.some((c) => c.startsWith('POST /repos/o/r/issues')), calls.join('\n'));
  assert.ok(!calls.some((c) => c.startsWith('PUT ')));
});

test('failed run for a commit the PR has moved past opens no issue', () => {
  const calls = run({ CONCLUSION: 'failure' }, [['GET', 'pulls\\?state=open', [openPr(OTHER)]]]);
  assert.ok(!calls.some((c) => c.startsWith('POST /repos/o/r/issues')), calls.join('\n'));
});

test('failed run for the current commit opens a news-failed issue', () => {
  const calls = run({ CONCLUSION: 'failure' }, [['GET', 'pulls\\?state=open', [openPr()]]]);
  assert.ok(calls.includes('POST /repos/o/r/issues'), calls.join('\n'));
});

test('a PR changing another file is not merged', () => {
  const calls = run({ CONCLUSION: 'success' }, [
    ['GET', 'pulls\\?state=open', [openPr()]],
    ['GET', '/pulls/7/files', [...file, { filename: '.github/workflows/news-check.yml', status: 'modified' }]],
  ]);
  assert.ok(!calls.some((c) => c.startsWith('PUT ')));
  assert.ok(calls.includes('POST /repos/o/r/issues'));
});
