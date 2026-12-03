// Validation + loading for daily news files (news/YYYY-MM-DD.json).
// Shared by the site build (invalid files are skipped, build keeps going)
// and by CI (invalid file = failed check). Zero dependencies.
// The rules here mirror news/schema.json — keep them in sync.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export const SECTION_IDS = ['ai', 'world', 'sg'];
export const ITEMS_PER_SECTION = 3;
export const FILE_RE = /^news\/(\d{4}-\d{2}-\d{2})\.json$/;
export const NAME_RE = /^(\d{4}-\d{2}-\d{2})\.json$/;
export const LIMITS = { title: 80, summary: 80, title_en: 120, summary_en: 220, source_name: 30, source_url: 2000, fileBytes: 64 * 1024 };

// Names and team labels that must never appear in a daily news JSON file
// (titles, summaries, source names/URLs, or any other field). Media source
// names are fine; this list is personal names, assistant names, and phrases
// that locate or introduce the team. latin terms are matched case-insensitively.
export const PERSONAL_INFO_TERMS = [
  '骆红雷',
  '红雷',
  'Honglei Luo',
  'Honglei',
  'hongleikk',
  'honglei',
  '早报邮件',
  '小豆',
  '网站建设',
  'AI 团队',
  'AI团队',
  '新加坡团队',
];

/** Return the disallowed terms found in `text` (news JSON or a single field). */
export function findPersonalInfo(text) {
  if (typeof text !== 'string' || !text) return [];
  const lower = text.toLowerCase();
  const hits = [];
  for (const term of PERSONAL_INFO_TERMS) {
    const matched = /[A-Za-z]/.test(term) ? lower.includes(term.toLowerCase()) : text.includes(term);
    if (matched) hits.push(term);
  }
  // If both "honglei" and "hongleikk" (or "红雷" and "骆红雷") match, keep the longer term.
  return hits.filter((term, i) => !hits.some((other, j) => (
    j !== i && other.toLowerCase().includes(term.toLowerCase()) && other.length > term.length
  )));
}

// ISO 8601 with explicit offset or Z, e.g. 2026-12-01T08:07:00+08:00
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// Control chars (except none — summaries are single-line) and bidi overrides.
const BAD_CHARS = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;
const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;
const ITEM_FIELDS = ['title', 'summary', 'title_en', 'summary_en', 'source_name', 'source_url', 'published_at'];
const EN_FIELD_HINT = 'each item needs title_en and summary_en (English title and summary). See news/README.md';

const chars = (s) => [...s].length; // count code points, so 80 字 means 80 characters

export function validDate(s) {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function checkText(errors, path, v, max) {
  if (typeof v !== 'string') return errors.push(`${path}: must be a string`);
  const s = v.trim();
  if (!s) return errors.push(`${path}: empty`);
  if (s !== v) errors.push(`${path}: leading/trailing whitespace`);
  if (chars(s) > max) errors.push(`${path}: ${chars(s)} chars, max ${max}`);
  if (BAD_CHARS.test(s)) errors.push(`${path}: control or bidi characters not allowed`);
  if (/<[a-z!/]/i.test(s)) errors.push(`${path}: looks like HTML — plain text only`);
}

/** English title/summary: same plain-text rules, plus must look like English (Latin letters, no Chinese). */
function checkEnglish(errors, path, v, max) {
  const before = errors.length;
  checkText(errors, path, v, max);
  if (errors.length > before) return; // avoid stacking a language error on an empty/invalid string
  if (CJK_RE.test(v)) errors.push(`${path}: must be English and must not contain Chinese characters. ${EN_FIELD_HINT}`);
  else if (!/[A-Za-z]/.test(v)) errors.push(`${path}: must contain English letters. ${EN_FIELD_HINT}`);
}

function checkUrl(errors, path, v) {
  if (typeof v !== 'string' || !v) return errors.push(`${path}: empty`);
  if (v.length > LIMITS.source_url) return errors.push(`${path}: too long`);
  let u;
  try { u = new URL(v); } catch { return errors.push(`${path}: not a valid URL`); }
  if (u.protocol !== 'https:') errors.push(`${path}: must be https`);
  if (u.username || u.password) errors.push(`${path}: credentials not allowed`);
  if (!u.hostname.includes('.') || /^(localhost|\d+\.\d+\.\d+\.\d+|\[.*\])$/i.test(u.hostname)) errors.push(`${path}: must be a public hostname`);
  if (/\s|["'<>`]/.test(v)) errors.push(`${path}: contains spaces or quote/angle characters`);
}

function checkIso(errors, path, v) {
  if (typeof v !== 'string' || !ISO_RE.test(v) || Number.isNaN(Date.parse(v))) errors.push(`${path}: must be ISO 8601 with offset, e.g. 2026-12-01T08:07:00+08:00`);
}

/**
 * Validate a parsed news object. `fileDate` is the YYYY-MM-DD from the file name.
 * Returns { ok, errors, data } — data is a cleaned copy containing only known fields.
 */
export function validateNews(obj, fileDate) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['top level must be an object'] };
  const allowedTop = ['date', 'updated_at', 'sections'];
  for (const k of Object.keys(obj)) if (!allowedTop.includes(k)) errors.push(`unknown top-level field "${k}"`);
  if (!validDate(obj.date)) errors.push('date: must be a real date YYYY-MM-DD');
  else if (fileDate && obj.date !== fileDate) errors.push(`date "${obj.date}" does not match file name ${fileDate}.json`);
  checkIso(errors, 'updated_at', obj.updated_at);
  if (!Array.isArray(obj.sections)) errors.push('sections: must be an array');
  else {
    if (obj.sections.length !== SECTION_IDS.length) errors.push(`sections: need exactly ${SECTION_IDS.length} (${SECTION_IDS.join(', ')})`);
    const seen = new Set();
    obj.sections.forEach((s, i) => {
      const p = `sections[${i}]`;
      if (!s || typeof s !== 'object') return errors.push(`${p}: must be an object`);
      for (const k of Object.keys(s)) if (!['id', 'items'].includes(k)) errors.push(`${p}: unknown field "${k}"`);
      if (s.id === 'china') errors.push(`${p}.id: "china" section has been removed — do not submit it`);
      else if (!SECTION_IDS.includes(s.id)) errors.push(`${p}.id: must be one of ${SECTION_IDS.join(', ')}`);
      else if (seen.has(s.id)) errors.push(`${p}.id: duplicate "${s.id}"`);
      seen.add(s.id);
      if (!Array.isArray(s.items)) return errors.push(`${p}.items: must be an array`);
      if (s.items.length !== ITEMS_PER_SECTION) errors.push(`${p}.items: need exactly ${ITEMS_PER_SECTION}, got ${s.items.length}`);
      s.items.forEach((it, j) => {
        const q = `${p}.items[${j}]`;
        if (!it || typeof it !== 'object') return errors.push(`${q}: must be an object`);
        for (const k of Object.keys(it)) if (!ITEM_FIELDS.includes(k)) errors.push(`${q}: unknown field "${k}"`);
        if (!Object.prototype.hasOwnProperty.call(it, 'title_en') || !Object.prototype.hasOwnProperty.call(it, 'summary_en')) {
          errors.push(`${q}: missing English fields — ${EN_FIELD_HINT}`);
        }
        checkText(errors, `${q}.title`, it.title, LIMITS.title);
        checkText(errors, `${q}.summary`, it.summary, LIMITS.summary);
        checkEnglish(errors, `${q}.title_en`, it.title_en, LIMITS.title_en);
        checkEnglish(errors, `${q}.summary_en`, it.summary_en, LIMITS.summary_en);
        checkText(errors, `${q}.source_name`, it.source_name, LIMITS.source_name);
        checkUrl(errors, `${q}.source_url`, it.source_url);
        checkIso(errors, `${q}.published_at`, it.published_at);
      });
    });
  }
  if (errors.length) return { ok: false, errors };
  const byId = Object.fromEntries(obj.sections.map((s) => [s.id, s]));
  const data = {
    date: obj.date,
    updated_at: obj.updated_at,
    sections: SECTION_IDS.map((id) => ({
      id,
      items: byId[id].items.map((it) => ({ title: it.title, summary: it.summary, title_en: it.title_en, summary_en: it.summary_en, source_name: it.source_name, source_url: it.source_url, published_at: it.published_at })),
    })),
  };
  return { ok: true, errors: [], data };
}

/** Parse + validate raw file text. */
export function validateNewsText(text, fileDate) {
  if (Buffer.byteLength(text) > LIMITS.fileBytes) return { ok: false, errors: [`file larger than ${LIMITS.fileBytes} bytes`] };
  const personal = findPersonalInfo(text);
  let obj;
  try { obj = JSON.parse(text); } catch (e) {
    const errors = [`invalid JSON: ${e.message}`];
    if (personal.length) errors.push(`personal or team information is not allowed: ${personal.join(', ')}`);
    return { ok: false, errors };
  }
  const res = validateNews(obj, fileDate);
  if (personal.length) {
    return { ok: false, errors: [...res.errors, `personal or team information is not allowed: ${personal.join(', ')}`] };
  }
  return res;
}

/** Today's date in Singapore (UTC+8, no DST). */
export function todaySGT(now = new Date()) {
  return new Date(now.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
}

/**
 * Load every valid news/YYYY-MM-DD.json not dated in the future (SGT).
 * Never throws: invalid files are reported in `skipped` and left out.
 */
export async function loadNews(dir, today = todaySGT()) {
  const days = [];
  const skipped = [];
  let names = [];
  try { names = await readdir(dir); } catch { return { days, skipped }; }
  for (const name of names.sort()) {
    const m = NAME_RE.exec(name);
    if (!m) continue; // README.md, schema.json, example.json …
    const date = m[1];
    if (date > today) { skipped.push({ name, errors: [`dated in the future (today in SGT is ${today})`] }); continue; }
    try {
      const st = await stat(join(dir, name));
      if (!st.isFile()) continue;
      const res = validateNewsText(await readFile(join(dir, name), 'utf8'), date);
      if (res.ok) days.push(res.data);
      else skipped.push({ name, errors: res.errors });
    } catch (e) {
      skipped.push({ name, errors: [String(e.message || e)] });
    }
  }
  days.sort((a, b) => (a.date < b.date ? 1 : -1)); // newest first
  return { days, skipped };
}
