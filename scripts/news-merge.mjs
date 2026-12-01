// Runs in the "News auto-merge" workflow (workflow_run → always the version on
// main, never code from the PR). After "News check" finishes on a news/* PR:
//   success → re-verify the PR independently, squash-merge it, start the Pages
//             deploy (merges made with GITHUB_TOKEN don't trigger push workflows),
//             delete the branch.
//   failure → open (or update) a GitHub issue labelled news-failed; a later
//             successful merge for the same day closes it again.
//   A repeat run for a commit that is already merged, or a failed run for a
//   commit the PR has since moved past, does nothing.
import { FILE_RE, validateNewsText } from './news-lib.mjs';
import { REPO, gh, prFiles, summary } from './news-gh.mjs';

const { CONCLUSION, HEAD_BRANCH, HEAD_SHA, RUN_URL } = process.env;
const ALLOWED_AUTHORS = (process.env.ALLOWED_AUTHORS || 'hongleikk-prog').split(',').map((s) => s.trim()).filter(Boolean);
const LABEL = 'news-failed';
const date = /^news\/(\d{4}-\d{2}-\d{2})$/.exec(HEAD_BRANCH || '')?.[1];
const owner = REPO.split('/')[0];

async function openIssue(title, body) {
  await gh('POST', `/repos/${REPO}/labels`, { name: LABEL, color: 'b60205', description: 'Daily news PR failed checks or could not be merged' }, { okStatuses: [422] });
  const open = await gh('GET', `/repos/${REPO}/issues?state=open&labels=${LABEL}&per_page=50`);
  const same = open.find((i) => i.title === title);
  if (same) { await gh('POST', `/repos/${REPO}/issues/${same.number}/comments`, { body }); return same.html_url; }
  const issue = await gh('POST', `/repos/${REPO}/issues`, { title, body, labels: [LABEL] });
  return issue.html_url;
}

async function closeIssue(title, body) {
  const open = await gh('GET', `/repos/${REPO}/issues?state=open&labels=${LABEL}&per_page=50`);
  for (const i of open.filter((x) => x.title === title && !x.pull_request)) {
    await gh('POST', `/repos/${REPO}/issues/${i.number}/comments`, { body });
    await gh('PATCH', `/repos/${REPO}/issues/${i.number}`, { state: 'closed', state_reason: 'completed' });
  }
}

async function fail(reason, pr) {
  const title = `每日新闻失败 / News failed: ${date || HEAD_BRANCH}`;
  const body = [
    `**${reason}**`,
    '',
    pr ? `PR: ${pr.html_url}` : `Branch: \`${HEAD_BRANCH}\` (no open PR found)`,
    `Check run: ${RUN_URL}`,
    '',
    '新闻页会继续显示最近一期成功的新闻。修正后向同一分支推送新提交即可重新检查。',
    'The news page keeps showing the latest successful edition. Push a fix to the same branch to re-run the check.',
  ].join('\n');
  const url = await openIssue(title, body);
  if (pr) await gh('POST', `/repos/${REPO}/issues/${pr.number}/comments`, { body: `${reason}\n\nTracked in ${url}` }).catch(() => {});
  await summary(`✗ ${reason}\n\nIssue: ${url}`);
  console.error(`✗ ${reason} — ${url}`);
}

const prs = await gh('GET', `/repos/${REPO}/pulls?state=open&head=${owner}:${encodeURIComponent(HEAD_BRANCH)}&per_page=5`);
const pr = prs.find((p) => p.head.ref === HEAD_BRANCH && p.head.repo?.full_name === REPO);

// A second check run for a commit that was already merged (e.g. the PR was
// reopened or edited while the first run was still going) finds no open PR.
// That is not a failure: stay quiet instead of opening a news-failed issue.
if (!pr) {
  const closed = await gh('GET', `/repos/${REPO}/pulls?state=closed&head=${owner}:${encodeURIComponent(HEAD_BRANCH)}&per_page=10`).catch(() => []);
  const merged = closed.find((p) => p.head.ref === HEAD_BRANCH && p.head.sha === HEAD_SHA && p.merged_at);
  if (merged) {
    console.log(`#${merged.number} (${HEAD_SHA.slice(0, 7)}) was already merged; nothing to do`);
    await summary(`Already merged: ${merged.html_url}`);
    process.exit(0);
  }
}

if (CONCLUSION !== 'success') {
  // A failed run for an older commit doesn't matter once a newer commit was pushed:
  // that push starts its own check, which reports for itself.
  if (pr && pr.head.sha !== HEAD_SHA) {
    console.log(`check ${CONCLUSION} for ${HEAD_SHA.slice(0, 7)}, but the PR has moved to ${pr.head.sha.slice(0, 7)}; ignoring`);
    process.exit(0);
  }
  await fail(`News check ${CONCLUSION}`, pr);
  process.exit(0);
}

try {
  if (!date) throw new Error(`branch ${HEAD_BRANCH} is not news/YYYY-MM-DD`);
  if (!pr) throw new Error('no open PR from this branch');
  if (pr.base.ref !== 'main') throw new Error(`PR base is ${pr.base.ref}, not main`);
  if (pr.head.sha !== HEAD_SHA) throw new Error(`PR head moved (${pr.head.sha.slice(0, 7)} ≠ checked ${HEAD_SHA.slice(0, 7)}); waiting for the new check`);
  if (!ALLOWED_AUTHORS.includes(pr.user.login)) throw new Error(`PR author ${pr.user.login} is not allowed to auto-merge news`);
  // Re-verify independently of the check workflow (which runs a YAML file from the PR).
  const files = await prFiles(pr.number);
  if (files.length !== 1 || files[0].filename !== `news/${date}.json` || !['added', 'modified'].includes(files[0].status)) {
    throw new Error(`PR must change only news/${date}.json; it changes: ${files.map((f) => f.filename).join(', ')}`);
  }
  const text = await gh('GET', `/repos/${REPO}/contents/${files[0].filename}?ref=${HEAD_SHA}`, null, { raw: true });
  const res = validateNewsText(text, FILE_RE.exec(files[0].filename)[1]);
  if (!res.ok) throw new Error(`schema re-check failed: ${res.errors.slice(0, 5).join('; ')}`);
} catch (e) {
  if (/head moved/.test(e.message)) { console.log(e.message); process.exit(0); }
  await fail(`Not merged: ${e.message}`, pr);
  process.exit(0);
}

try {
  await gh('PUT', `/repos/${REPO}/pulls/${pr.number}/merge`, { merge_method: 'squash', sha: HEAD_SHA, commit_title: `news: ${date} (#${pr.number})` });
} catch (e) {
  await fail(`Merge failed (${e.status}): ${e.message}. If this is 403, check the job's 'permissions:' block in .github/workflows/news-merge.yml. If it is 405, check whether a branch protection rule or ruleset now on main blocks github-actions[bot] (none existed when this was set up).`, pr);
  process.exit(0);
}
await gh('POST', `/repos/${REPO}/actions/workflows/pages.yml/dispatches`, { ref: 'main' }).catch(async (e) => {
  await fail(`Merged, but could not start the Pages deploy: ${e.message}. The scheduled build will publish it.`, pr);
});
await gh('DELETE', `/repos/${REPO}/git/refs/heads/${HEAD_BRANCH}`, null, { okStatuses: [404, 422] }).catch(() => {});
// Close the news-failed issue for this day, if an earlier attempt opened one.
await closeIssue(`每日新闻失败 / News failed: ${date}`, `Fixed: ${pr.html_url} was merged and the deploy started.`).catch(() => {});
await summary(`✓ Merged ${pr.html_url} and started the Pages deploy.`);
console.log(`✓ merged #${pr.number} (${date}), deploy dispatched`);
