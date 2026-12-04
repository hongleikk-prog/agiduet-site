// CI check for a news PR. Runs from a checkout of main (trusted code) and reads
// the PR's news file as data only. Fails (exit 1) unless ALL of these hold:
//   • the PR changes exactly one file: news/YYYY-MM-DD.json (added or modified)
//   • head branch is news/YYYY-MM-DD (same date), base is main
//   • the file passes news-lib validation (schema, https, lengths, no HTML,
//     date field == file name, exactly ai/world/sg × 3, no china section,
//     title_en + summary_en present, non-empty and English (no Chinese),
//     no personal or team names)
//   • the date is not in the future and at most 7 days old (SGT)
//   • no source link is dead: 404/410 (after HEAD and GET) or DNS failure
//     (after one retry) = error;
//     403/429/5xx/timeouts only warn (many news sites block bots)
// Local use: node scripts/news-ci.mjs --file news/2026-12-01.json [--no-links]
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FILE_RE, validateNewsText, todaySGT } from './news-lib.mjs';
import { prFiles, summary } from './news-gh.mjs';

const args = process.argv.slice(2);
const errors = [];
const warnings = [];
let filePath, text, date;

if (args.includes('--file')) {
  filePath = args[args.indexOf('--file') + 1];
  text = await readFile(filePath, 'utf8');
} else {
  const { PR_NUMBER, PR_DIR, HEAD_REF, BASE_REF, PR_TITLE } = process.env;
  const files = await prFiles(PR_NUMBER);
  const names = files.map((f) => `${f.status} ${f.filename}`);
  if (files.length !== 1) errors.push(`PR must change exactly one file (news/YYYY-MM-DD.json); it changes ${files.length}: ${names.join(', ')}`);
  for (const f of files) {
    if (!FILE_RE.test(f.filename)) errors.push(`not allowed to change ${f.filename} — only news/YYYY-MM-DD.json`);
    if (!['added', 'modified'].includes(f.status)) errors.push(`${f.filename}: status "${f.status}" not allowed (only added/modified)`);
    if (f.previous_filename) errors.push(`${f.filename}: renames not allowed`);
  }
  if (BASE_REF !== 'main') errors.push(`base branch must be main, got ${BASE_REF}`);
  const ok = files.length === 1 && FILE_RE.test(files[0].filename);
  if (ok) {
    filePath = files[0].filename;
    if (HEAD_REF !== `news/${FILE_RE.exec(filePath)[1]}`) errors.push(`branch must be news/${FILE_RE.exec(filePath)[1]}, got ${HEAD_REF}`);
    if (PR_TITLE !== `news: ${FILE_RE.exec(filePath)[1]}`) warnings.push(`PR title should be "news: ${FILE_RE.exec(filePath)[1]}", got "${PR_TITLE}"`);
    text = await readFile(join(PR_DIR, filePath), 'utf8');
  }
}

let data;
if (text !== undefined) {
  const m = /(\d{4}-\d{2}-\d{2})\.json$/.exec(filePath);
  date = m ? m[1] : null;
  if (!date) errors.push(`file name must be YYYY-MM-DD.json: ${filePath}`);
  const res = validateNewsText(text, date);
  if (!res.ok) errors.push(...res.errors.map((e) => `schema: ${e}`));
  else data = res.data;
  for (const s of data?.sections ?? []) for (const it of s.items) {
    if (/(^|\.)example\.(com|org|net)$/i.test(new URL(it.source_url).hostname)) errors.push(`example URL not allowed: ${it.source_url}`);
    if (/【示例】/.test(it.title)) errors.push(`example item not allowed: ${it.title}`);
  }
  const today = todaySGT();
  const weekAgo = todaySGT(new Date(Date.now() - 7 * 864e5));
  if (date && date > today) errors.push(`date ${date} is in the future (today in SGT is ${today})`);
  if (date && date < weekAgo) errors.push(`date ${date} is more than 7 days old`);
}

async function checkLink(url) {
  const attempt = async (method) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    try {
      return await fetch(url, { method, redirect: 'follow', signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; agiduet-news-linkcheck/1.0; +https://www.agiduet.com/)', accept: 'text/html,*/*' } });
    } finally { clearTimeout(timer); }
  };
  const once = async () => {
    let res = await attempt('HEAD');
    // Some sites answer HEAD with 404/405 but GET with 200, so 404/410 is only
    // trusted after a GET as well.
    if ([403, 404, 405, 410, 429, 501].includes(res.status) || res.status >= 500) res = await attempt('GET');
    if (res.status === 404 || res.status === 410) return { level: 'error', msg: `${res.status} ${url}` };
    if (res.status >= 400) return { level: 'warn', msg: `${res.status} ${url} (site may block bots)` };
    return { level: 'ok', msg: `${res.status} ${url}` };
  };
  const dnsFail = (e) => ['ENOTFOUND', 'EAI_NONAME'].includes(e.cause?.code || e.code);
  try {
    try { return await once(); } catch (e) {
      if (!dnsFail(e)) throw e;
      await new Promise((r) => setTimeout(r, 3000)); // one retry: a single DNS blip should not fail the PR
      return await once();
    }
  } catch (e) {
    const code = e.cause?.code || e.code || e.name;
    if (dnsFail(e)) return { level: 'error', msg: `DNS failure (${code}) ${url}` };
    return { level: 'warn', msg: `${code === 'AbortError' ? 'timeout' : code || e.message} ${url}` };
  }
}

const linkLines = [];
if (data && !args.includes('--no-links')) {
  const urls = data.sections.flatMap((s) => s.items.map((i) => i.source_url));
  const results = await Promise.all(urls.map(checkLink));
  for (const r of results) {
    linkLines.push(`${r.level === 'ok' ? '✓' : r.level === 'warn' ? '⚠' : '✗'} ${r.msg}`);
    if (r.level === 'error') errors.push(`dead link: ${r.msg}`);
    if (r.level === 'warn') warnings.push(`link: ${r.msg}`);
  }
}

const report = [
  `### News check: ${filePath || '(no news file)'}`,
  errors.length ? `**✗ ${errors.length} error(s)**\n\n${errors.map((e) => `- ${e}`).join('\n')}` : '**✓ passed**',
  warnings.length ? `\nWarnings:\n${warnings.map((w) => `- ${w}`).join('\n')}` : '',
  linkLines.length ? `\nLinks:\n\`\`\`\n${linkLines.join('\n')}\n\`\`\`` : '',
].join('\n');
console.log(report);
await summary(report);
process.exit(errors.length ? 1 : 0);
