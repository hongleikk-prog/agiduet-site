// 资料模型：旅客、行程、字段取值、核对提醒、提交时间窗口、日历提醒、对照文字。
// 不碰页面，可以在 Node 里测试。
import { BASE, COUNTRIES, PKEYS, fullField, sur1 } from './countries.js';
import { looksPinyin } from './mrz.js';

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function fmtDate(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}（${+d} ${MON[m - 1]} ${y}）`; }
export function dmy(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }
const day = (iso) => new Date(iso + 'T00:00:00');

let seq = 0;
export function newPerson(first) {
  const p0 = first || {};
  return { id: 'p' + Date.now().toString(36) + (seq++), familyName: '', firstName: '', middleName: '', passportNo: '', natCode: 'CHN', dob: '', gender: '', expiry: '', birthCountry: 'CHINA', occupation: '', jobKR: 'Office worker', visaNo: '', phone: p0.phone || '', email: p0.email || '', auto: [], nameReview: false, ok: false };
}
/** 只保留要保存的字段（不含识别状态）。 */
export function personData(p) {
  const o = { id: p.id };
  for (const k of PKEYS) o[k] = p[k] || '';
  return o;
}

export const fields = (c) => COUNTRIES[c].fields.map(fullField);
export function getV(f, p, T, P) { if (f.d) return f.d(p, T, P) || ''; return (PKEYS.has(f.k) ? p[f.k] : T[f.k]) || ''; }
export function dispV(f, p, T, P) { const v = getV(f, p, T, P); return f.t === 'date' ? fmtDate(v) : v; }
/** 复制到官网的值：日期用 DD/MM/YYYY。 */
export function copyV(f, p, T, P) { const v = getV(f, p, T, P); return f.t === 'date' ? dmy(v) : v; }

/** 核对页要填的字段：每人一份的（per）和全体共用的（trip）。 */
export function formKeys(c) {
  const per = [], tr = [], seen = new Set();
  for (const f of fields(c)) {
    if (f.s) continue;
    for (const k of f.k ? [f.k] : f.src || []) {
      if (seen.has(k)) continue;
      seen.add(k);
      const def = f.k === k ? f : { ...(BASE[k] || {}), k };
      (PKEYS.has(k) ? per : tr).push(def);
    }
  }
  return { per, tr };
}

/** 选国家时填上默认值（不覆盖已有的）。 */
export function applyDefaults(c, T) {
  const co = COUNTRIES[c];
  for (const f of fields(c)) {
    if (!f.k || PKEYS.has(f.k)) continue;
    const def = co.defaults[f.k];
    if (f.t === 'sel') { const ov = f.opts.map((o) => (Array.isArray(o) ? o[0] : o)); if (!ov.includes(T[f.k])) T[f.k] = def ?? ov[0]; }
    else if (def != null && !T[f.k]) T[f.k] = def;
  }
  for (const [k, v] of Object.entries(co.defaults)) if (!PKEYS.has(k) && !T[k]) T[k] = v;
}

/** 提交时间窗口：到达前 window 天内（含到达当天）。返回开放日、今天能不能交、还差几天。 */
export function windowInfo(c, arrDate, now = new Date()) {
  if (!arrDate) return null;
  const n = COUNTRIES[c].window;
  const a = day(arrDate);
  const open = new Date(a); open.setDate(open.getDate() - (n - 1));
  const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
  const daysToOpen = Math.round((open - t0) / 864e5);
  return { open: ymd(open), close: arrDate, canSubmit: daysToOpen <= 0 && t0 <= a, daysToOpen, past: t0 > a };
}

/** 一个日历提醒（.ics）：开放那天早上 9 点，提醒打开官网填。只在手机本地生成。 */
export function icsFor(c, arrDate, names) {
  const w = windowInfo(c, arrDate);
  if (!w) return '';
  const co = COUNTRIES[c];
  const d = w.open.replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const esc = (s) => String(s).replace(/[\\,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AgiDuet//Arrival card helper//ZH', 'BEGIN:VEVENT',
    `UID:${d}-${c}-${Math.random().toString(36).slice(2)}@agiduet.com`, `DTSTAMP:${stamp}`,
    `DTSTART:${d}T090000`, `DTEND:${d}T093000`,
    `SUMMARY:${esc('今天可以填' + co.card)}`,
    `DESCRIPTION:${esc(`${names ? names + '：' : ''}${co.card}今天起可以提交（到达 ${arrDate}）。唯一官网 ${co.url}，官方免费。打开「入境卡填写助手」里保存的对照卡照着填。`)}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${esc('今天可以填' + co.card)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CN_PASSPORT = /^(E[A-HJ-NP-Z0-9]\d{7}|[GDSP]\d{8})$/;
/** 核对提醒。level: 'stop'（大概率进不了或交不了）、'warn'（请核对）、'info'。text 是 HTML，用户填的内容都已转义。 */
export function warnings(c, P, T, now = new Date()) {
  const w = [];
  const add = (level, text) => w.push({ level, text });
  const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
  const a = T.arrDate ? day(T.arrDate) : null;
  if (a && a < t0) add('warn', '到达日期早于今天，请检查。');
  if (T.depDate && T.arrDate && T.depDate < T.arrDate) add('warn', '离开日期早于到达日期，请检查。');
  const seen = new Map();
  P.forEach((p, i) => {
    const who = P.length > 1 ? `旅客 ${i + 1}（${esc(sur1(p) || '未填姓名')}）` : '';
    if (p.expiry) {
      const e = day(p.expiry);
      if (e < t0) add('stop', `${who}护照已经过期，不能用来入境。`);
      else if (a) { const m = new Date(a); m.setMonth(m.getMonth() + 6); if (e < m) add('stop', `${who}护照到入境时剩余有效期不足 6 个月，多数国家会拒绝入境，请先换发护照。`); }
    }
    if (p.dob && day(p.dob) > t0) add('warn', `${who}出生日期晚于今天，请检查。`);
    if (p.nameReview) add('warn', `${who}姓名请对照护照核对（护照姓名没有校验位）。`);
    if (p.natCode === 'CHN') {
      for (const [k, label] of [['familyName', '姓'], ['firstName', '名']]) {
        if (p[k] && !looksPinyin(p[k])) add('warn', `${who}${label}「${esc(p[k])}」不像拼音，请对照护照核对拼写。`);
      }
      if (p.passportNo && !CN_PASSPORT.test(p.passportNo)) add('warn', `${who}护照号「${esc(p.passportNo)}」和中国护照的格式不一样（一般是 E 开头 9 位），请核对。`);
      const ph = String(p.phone || '').replace(/^\s*\+?\s*86[\s-]*/, '').replace(/\D/g, '');
      if (ph && !/^1\d{10}$/.test(ph)) add('warn', `${who}手机号不是 11 位的中国手机号，请检查。`);
    }
    if (p.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email)) add('warn', `${who}邮箱格式不对。`);
    if (p.passportNo) {
      if (seen.has(p.passportNo)) add('warn', `旅客 ${seen.get(p.passportNo) + 1} 和旅客 ${i + 1} 的护照号一样，是不是同一本拍了两次？`);
      else seen.set(p.passportNo, i);
    }
  });
  if (/[一-鿿]/.test((T.address || '') + (T.hotelName || ''))) add('warn', '酒店名或地址里有中文，官网要英文，请改成英文。');
  if (c === 'kr' && P.some((p) => p.natCode === 'CHN')) add('info', '中国大陆护照去韩国：<b>K-ETA 不适用</b>。需要韩国签证，或直飞济州岛免签，或经指定旅行社的团体免签（截止日期以韩国法务部最新公告为准）。');
  return w;
}

/** 必填项里还空着的。 */
export function missing(c, p, T, P) {
  return fields(c).filter((f) => !f.s && f.req && !getV(f, p, T, P)).map((f) => f.zh);
}

/** 全部旅客的对照文字（复制用）。 */
export function allText(c, P, T) {
  const co = COUNTRIES[c];
  const L = [`【${co.card} 填写对照】唯一官网 ${co.url}（官方免费）`];
  P.forEach((p, i) => {
    L.push('', `===== 旅客 ${i + 1}：${sur1(p)} =====`);
    let n = 0;
    for (const f of fields(c)) {
      if (f.s) { L.push('— ' + f.s + ' —'); continue; }
      n++;
      L.push(`${n}. ${f.en}（${f.zh}）：${dispV(f, p, T, P) || '—'}`);
    }
  });
  L.push('', `提示：官方入境卡免费；到达前 ${co.window} 天内提交；认准 ${co.host}，谨防收费假官网。`);
  return L.join('\n');
}
