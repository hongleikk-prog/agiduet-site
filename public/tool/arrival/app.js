// 入境卡填写助手：界面。资料只在这台手机上处理；用户选择保存时才加密存进本机浏览器。
import { COUNTRIES, CHECKED, sur1 } from './countries.js';
import { yymmdd } from './mrz.js';
import { newPerson, personData, fields, dispV, copyV, formKeys, applyDefaults, windowInfo, icsFor, warnings, missing, allText } from './model.js';
import { parseTicket, parseHotel, normZh } from './parse.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STEPS = ['选国家', '拍护照', '机票酒店（可跳过）', '核对资料', '填写对照卡'];

const S = {
  c: null, P: [], T: {}, cur: 0, pi: 0, ci: 0, si: 0, mode: 'step', auto: new Set(),
  busy: false, status: {}, pv: {}, saved: [], savedIds: new Set(), last: null, storeOk: false, tripSaved: false,
};
const CO = () => COUNTRIES[S.c];

/* ───── 小工具 ───── */
let toastTimer;
function toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { e.hidden = true; }, 1800); }
async function copy(t, msg) {
  try { await navigator.clipboard.writeText(t); } catch {
    const a = document.createElement('textarea');
    a.value = t; a.setAttribute('readonly', ''); a.className = 'offscreen';
    document.body.append(a); a.select(); a.setSelectionRange(0, 99999);
    try { document.execCommand('copy'); } catch { /* 复制不了就只能手动 */ }
    a.remove();
  }
  toast(msg || '已复制：' + (t.length > 24 ? t.slice(0, 24) + '…' : t));
}
function setStatus(key, cls, text, html) { S.status[key] = { cls, text, html }; paintStatus(key); }
function paintStatus(key) {
  const e = $('st-' + key);
  if (!e) return;
  const s = S.status[key];
  e.className = s && (s.text || s.html) ? 'msg ' + (s.cls || '') : 'hide';
  if (!s) { e.textContent = ''; return; }
  if (s.html) e.innerHTML = s.html; else e.textContent = s.text || '';
}
function setBar(key, frac) {
  const b = $('bar-' + key);
  if (!b) return;
  b.hidden = frac == null;
  if (frac != null) b.firstElementChild.style.width = Math.round(frac * 100) + '%';
}
function preview(key, url) {
  if (S.pv[key] && S.pv[key] !== url) URL.revokeObjectURL(S.pv[key]);
  S.pv[key] = url;
  const e = $('pv-' + key);
  if (e) { e.src = url; e.hidden = !url; }
}
const canvasUrl = (cv) => new Promise((res) => cv.toBlob((b) => res(URL.createObjectURL(b)), 'image/jpeg', 0.85));
const lazy = { ocr: () => import('./ocr.js'), image: () => import('./image.js'), camera: () => import('./camera.js') };

/* ───── 步骤 ───── */
function go(n) {
  n = Math.max(0, Math.min(4, n));
  if (n > 0 && !S.c) { toast('请先选国家'); n = 0; }
  if (n >= 3 && !S.P.length) S.P.push(newPerson());
  if (S.cur === 3 && n !== 3) resaveTravellers();
  S.cur = n;
  document.querySelectorAll('#prog i').forEach((e, i) => e.classList.toggle('on', i <= n));
  $('stepname').textContent = `第 ${n + 1} 步 / 共 5 步：${STEPS[n]}` + (S.c ? ` ｜ ${CO().flag} ${CO().name}` : '');
  $('title').textContent = S.c ? `${CO().flag} ${CO().card}` : '入境卡填写助手';
  $('back').classList.toggle('hide', n === 0);
  $('clear').classList.toggle('hide', n === 0 && !S.P.length);
  const foot = document.querySelector('.foot');
  foot.classList.toggle('hide', n === 0);
  foot.classList.toggle('one', n === 4);
  $('next').classList.toggle('hide', n === 0 || n === 4);
  $('next').textContent = n === 3 ? '生成对照卡 →' : n === 2 ? '下一步：核对 →' : '下一步 →';
  [renderCountries, renderTravellers, renderTrip, renderForm, renderCard][n]();
  window.scrollTo(0, 0);
}

/* ① 选国家 */
function renderCountries() {
  const last = S.last && COUNTRIES[S.last.country] ? S.last : null;
  const lc = last && COUNTRIES[last.country];
  $('app').innerHTML = `
    ${last ? `<div class="card"><h3>本机保存的对照卡</h3>
      <p>${lc.flag} ${esc(lc.card)} · ${last.P.length} 位旅客${last.T.arrDate ? ' · 到达 ' + esc(last.T.arrDate) : ''}</p>
      <p class="muted">${esc(last.P.map(sur1).filter(Boolean).join('、'))}</p>
      <div class="row"><button data-act="openLast">打开对照卡</button><button class="ghost" data-act="delLast">删除</button></div></div>` : ''}
    <h2>你要去哪个国家？</h2>
    <p class="lead">拍护照自动识别，生成「对照卡」，照着官网一格一格填。全部免费。</p>
    <div class="countries">${Object.entries(COUNTRIES).map(([k, c]) => `<button class="cbtn${k === S.c ? ' on' : ''}" data-act="country" data-k="${k}"><span class="fl">${c.flag}</span><span>${esc(c.name)}<small>${esc(c.sub)}</small></span></button>`).join('')}</div>
    <div class="note">🔒 护照照片只在你自己的手机里识别，<b>不上传任何服务器</b>。关掉页面就没了；只有你勾选「保存在本机」时，才会加密存在这台手机的浏览器里。</div>
    ${S.saved.length || last ? `<p class="muted">本机保存了 ${S.saved.length} 位旅客的资料${last ? '和 1 份对照卡' : ''}。<button class="ghost sm" data-act="wipe">全部删除</button></p>` : ''}
    <p class="legal">AgiDuet 是独立的服务方，不是任何政府或移民局网站。各国电子入境卡在官网填写本身免费；签证、落地签、旅游税等官方费用按官网标准自行支付。请认准官网，谨防收费假官网。字段核对日期：${CHECKED}。</p>`;
}
function pickCountry(k) {
  S.c = k;
  applyDefaults(k, S.T);
  go(1);
}

/* ② 拍护照 */
function renderTravellers() {
  const cam = S.camOk;
  const savedNot = S.saved.filter((s) => !S.P.some((p) => p.id === s.id));
  $('app').innerHTML = `
    <h2>拍护照（有照片的那一页）</h2>
    <p class="lead">${cam ? '对准取景框，底部两行 &lt;&lt;&lt; 清楚时会<b>自动拍照</b>。' : '要拍到底部两行 &lt;&lt;&lt; 字符。'}放平、别反光。几个人一起走，就一本一本拍。</p>
    <div class="row">
      ${cam ? `<button class="big" data-act="cam" ${S.busy ? 'disabled' : ''}>📷 ${S.P.length ? '拍下一位（第 ' + (S.P.length + 1) + ' 位）' : '开相机拍护照'}</button>` : ''}
      <label class="btn ${cam ? 'ghost' : 'big'}" for="fPass">${cam ? '从相册选' : '📷 拍照或从相册选'}</label>
      <button class="ghost" data-act="manual">✍️ 手动填</button>
    </div>
    <div class="bar" id="bar-pass" hidden><i></i></div>
    <div id="st-pass" class="hide"></div>
    <img id="pv-pass" class="preview" alt="护照照片预览" hidden>
    ${savedNot.length ? `<h3>本机保存的旅客（点一下加入，不用再拍）</h3><div class="chips">${savedNot.map((s) => `<button class="chip" data-act="addSaved" data-id="${esc(s.id)}">＋ ${esc(sur1(s) || '未命名')} <span class="muted">${esc(s.passportNo || '')}</span></button>`).join('')}</div>` : ''}
    ${S.P.length ? `<h3>本次旅客</h3><div class="card">${S.P.map((p, i) => `<div class="trav"><div class="who">旅客 ${i + 1}：<b>${esc(sur1(p) || '（还没填姓名）')}</b><small>${esc(p.passportNo || '')} ${p.nameReview ? '· 姓名请核对' : p.ok ? '· ✅ 已识别' : ''}</small></div><button class="danger sm" data-act="del" data-i="${i}">删除</button></div>`).join('')}</div>` : ''}`;
  paintStatus('pass');
  if (S.pv.pass) preview('pass', S.pv.pass);
}

async function runPassport(srcs, url) {
  if (S.busy) return;
  S.busy = true;
  if (S.cur === 1) renderTravellers();
  preview('pass', url);
  setStatus('pass', '', '正在准备识别…');
  setBar('pass', 0);
  try {
    const { recognizePassport } = await lazy.ocr();
    const best = await recognizePassport(srcs, (text, p) => {
      if (text) setStatus('pass', '', text);
      if (p != null) setBar('pass', p);
    });
    setBar('pass', null);
    if (!best || best.score < 2) {
      setStatus('pass', 'err', '😥 没认出护照底部两行字。\n请重拍：护照放平、底部两行 <<< 拍清楚、不要反光。也可以点「手动填」。');
      return;
    }
    const p = newPerson(S.P[0]);
    Object.assign(p, {
      familyName: best.sur, firstName: best.giv, passportNo: best.doc, natCode: best.nat,
      dob: yymmdd(best.dob, true), gender: best.sex === 'M' ? 'M' : best.sex === 'F' ? 'F' : 'X', expiry: yymmdd(best.exp, false),
      ok: !!(best.okDoc && best.okDob && best.okExp), nameReview: !!best.needNameReview,
      auto: ['familyName', 'firstName', 'passportNo', 'natCode', 'dob', 'gender', 'expiry'],
    });
    if (best.nat !== 'CHN') p.birthCountry = '';
    const dup = S.P.findIndex((x) => x.passportNo && x.passportNo === p.passportNo);
    if (dup >= 0) { setStatus('pass', 'warn', `这本护照（${p.passportNo}）已经是旅客 ${dup + 1} 了，没有重复添加。`); return; }
    S.P.push(p);
    S.pi = S.P.length - 1;
    const y = (b) => (b ? '✓' : '✗');
    setStatus('pass', p.ok ? 'ok' : 'warn', null,
      `${p.ok ? `✅ 第 ${S.P.length} 位旅客识别成功` : '⚠️ 识别完成，但有一项没通过校验，请重点核对 ✗ 的项'}<br>
      护照号 ${y(best.okDoc)}　生日 ${y(best.okDob)}　有效期 ${y(best.okExp)}${best.needNameReview ? '<br><b>姓名请对照护照核对</b>（可以直接改）' : ''}<br>
      姓 <b>${esc(best.sur)}</b>　名 <b>${esc(best.giv)}</b>　护照号 <b>${esc(best.doc)}</b><br>还有同行人就继续拍；没有就点「下一步」。`);
  } catch (e) {
    setBar('pass', null);
    setStatus('pass', 'err', (e && e.message) || String(e));
    console.error(e);
  } finally {
    S.busy = false;
    if (S.cur === 1) renderTravellers();
  }
}
async function onPassportFile(file) {
  try {
    const { loadImg } = await lazy.image();
    const src = await loadImg(file);
    await runPassport([src], src.url);
  } catch (e) { setStatus('pass', 'err', (e && e.message) || String(e)); }
}
async function openCam() {
  if (S.busy) return;
  try {
    const { openCamera } = await lazy.camera();
    await openCamera(document.body, async (frames) => {
      const srcs = frames.map((cv) => ({ img: cv, w: cv.width, h: cv.height }));
      runPassport(srcs, await canvasUrl(frames[0]));
    });
  } catch (e) { setStatus('pass', 'err', (e && e.message) || String(e)); }
}

/* ③ 机票酒店 */
function renderTrip() {
  $('app').innerHTML = `
    <h2>机票、酒店截图（可以跳过）</h2>
    <p class="lead">携程、飞猪、航司 App、Booking、Agoda 的截图都可以，自动找出航班号、日期、机场、酒店名和地址。中文截图第一次会多下载一个中文识别包（约 2 MB）。</p>
    <div class="card"><label class="btn" for="fTicket">✈️ 传机票 / 行程单截图</label>
      <div id="st-ticket" class="hide"></div><img id="pv-ticket" class="preview" alt="机票截图预览" hidden></div>
    <div class="card"><label class="btn" for="fHotel">🏨 传酒店订单截图</label>
      <div id="st-hotel" class="hide"></div><img id="pv-hotel" class="preview" alt="酒店截图预览" hidden></div>
    <p class="muted">没有截图也没关系，下一步可以手动填。</p>`;
  for (const k of ['ticket', 'hotel']) { paintStatus(k); if (S.pv[k]) preview(k, S.pv[k]); }
}
function applyTrip(v, overwrite) {
  for (const [k, val] of Object.entries(v)) {
    if (val == null || val === '') continue;
    if (k === 'checkIn') { if (!S.T.arrDate) { S.T.arrDate = val; S.auto.add('arrDate'); } continue; }
    if (k === 'checkOut') { if (!S.T.depDate) { S.T.depDate = val; S.auto.add('depDate'); } continue; }
    if (overwrite || !S.T[k]) { S.T[k] = val; S.auto.add(k); }
  }
}
async function onShot(kind, file) {
  if (S.busy) return toast('正在识别，请稍等');
  S.busy = true;
  const say = (t) => setStatus(kind, '', t);
  try {
    const { loadImg } = await lazy.image();
    const { ocrScreenshot, ocrChinese } = await lazy.ocr();
    const src = await loadImg(file);
    preview(kind, src.url);
    say('正在识别…');
    const eng = await ocrScreenshot(src, say);
    const parse = kind === 'ticket' ? parseTicket : parseHotel;
    let r = parse(eng, '', S.c);
    if (r.needZh) r = parse(eng, normZh(await ocrChinese(src, say)), S.c);
    if (kind === 'hotel') S.T.hotelZh = r.v.hotelZh || '';
    applyTrip(r.v, true);
    setStatus(kind, r.notes.length ? 'ok' : 'err', r.notes.length ? '✅ 找到了：\n' + r.notes.join('\n') + '\n下一步请核对。' : '没认出来，下一步手动填就行。');
  } catch (e) { setStatus(kind, 'err', (e && e.message) || String(e)); console.error(e); }
  finally { S.busy = false; }
}

/* ④ 核对 */
function fieldHTML(f, scope, v, isAuto, review) {
  const tag = review ? '<span class="tag review">请核对</span>' : isAuto ? '<span class="tag">已识别</span>' : '';
  const id = 'i_' + f.k;
  const lab = `<label for="${id}">${esc(f.zh)}<span class="en">${esc(f.en || '')}</span>${f.req ? '<span class="req"> *</span>' : ''}${tag}</label>`;
  const data = `id="${id}" data-k="${f.k}" data-scope="${scope}"`;
  let inp;
  if (f.t === 'sel') inp = `<select ${data}>${f.opts.map((o) => { const [val, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}"${val === v ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
  else if (f.t === 'area') inp = `<textarea ${data} maxlength="215">${esc(v)}</textarea>`;
  else {
    const ty = { date: 'date', email: 'email', tel: 'tel' }[f.t] || 'text';
    inp = `<input ${data} type="${ty}" value="${esc(v)}" autocomplete="off" autocapitalize="${f.up ? 'characters' : 'off'}" spellcheck="false"${f.up ? ' data-up="1"' : ''}${f.list ? ` list="dl_${f.k}"` : ''}>`
      + (f.list ? `<datalist id="dl_${f.k}">${f.list.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : '');
  }
  return `<div class="f${review ? ' review' : isAuto ? ' auto' : ''}">${lab}${inp}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}</div>`;
}
function renderForm() {
  if (S.pi >= S.P.length) S.pi = 0;
  const { per, tr } = formKeys(S.c);
  const p = S.P[S.pi];
  if (S.pi > 0) for (const k of ['phone', 'email']) if (!p[k] && S.P[0][k]) p[k] = S.P[0][k];
  let h = '<h2>核对资料</h2><p class="lead">绿色框是自动识别的，<b>请对照护照逐项看一遍</b>。都用英文 / 拼音大写。</p><div id="warns"></div>';
  if (S.P.length > 1) h += `<div class="tabs">${S.P.map((x, i) => `<button class="${i === S.pi ? 'on' : ''}" data-act="pi" data-i="${i}">旅客 ${i + 1} ${esc(x.familyName || '')}</button>`).join('')}</div>`;
  h += `<div class="sec">👤 旅客 ${S.pi + 1} 的个人资料${S.P.length > 1 ? '（每人分别核对，点上面切换）' : ''}</div>`;
  h += per.map((f) => fieldHTML(f, 'p', p[f.k] || '', p.auto.includes(f.k), p.nameReview && (f.k === 'familyName' || f.k === 'firstName'))).join('');
  if (S.storeOk) h += `<label class="check"><input type="checkbox" data-act="save" ${S.savedIds.has(p.id) ? 'checked' : ''}><span>把这位旅客的资料<b>加密保存在这台手机上</b>，下次出行直接选，不用再拍护照。<br><span class="muted">不上传；随时可以在首页删除。</span></span></label>`;
  h += `<div class="sec">🧳 行程和住宿${S.P.length > 1 ? '（全部旅客共用，只填一次）' : ''}</div>`;
  if (S.T.hotelZh) h += `<div class="msg warn">酒店订单只认出中文：<b>${esc(S.T.hotelZh)}</b>\n官网要英文：请在 Booking / Agoda / 酒店官网搜这家酒店，复制<b>英文名和英文地址</b>填到下面。</div>`;
  h += tr.map((f) => fieldHTML(f, 't', S.T[f.k] || '', S.auto.has(f.k), false)).join('');
  $('app').innerHTML = `<div id="form">${h}</div>`;
  showWarns();
}
function onInput(e) {
  const el = e.target;
  if (!el.dataset || !el.dataset.k) return;
  let v = el.value.trim();
  if (el.dataset.up) v = v.toUpperCase();
  const k = el.dataset.k;
  if (el.dataset.scope === 'p') {
    const p = S.P[S.pi];
    if ((k === 'familyName' || k === 'firstName') && p[k] !== v && e.type === 'change') p.nameReview = false;
    p[k] = v;
  } else {
    S.T[k] = v;
    if ((k === 'hotelName' || k === 'address') && !/[一-鿿]/.test((S.T.hotelName || '') + (S.T.address || ''))) S.T.hotelZh = '';
  }
  if (e.type === 'change') { showWarns(); S.tripSaved = false; }
}
function warnHTML(list) { return list.map((w) => `<div class="msg ${w.level}">${w.text}</div>`).join(''); }
function showWarns() { const e = $('warns'); if (e) e.innerHTML = warnHTML(warnings(S.c, S.P, S.T)); }
async function toggleSave(on) {
  const p = S.P[S.pi];
  try {
    if (on) { await store.saveTraveller(personData(p)); S.savedIds.add(p.id); toast('已加密保存在本机'); }
    else { await store.deleteTraveller(p.id); S.savedIds.delete(p.id); toast('已从本机删除'); }
    S.saved = await store.travellers();
  } catch { toast('这个浏览器不能保存（可能是无痕模式）'); }
}
async function resaveTravellers() {
  try {
    for (const p of S.P) if (S.savedIds.has(p.id)) await store.saveTraveller(personData(p));
    if (S.savedIds.size) S.saved = await store.travellers();
  } catch { /* 保存失败不影响填写 */ }
}

/* ⑤ 对照卡 */
function whenHTML() {
  const co = CO();
  const w = windowInfo(S.c, S.T.arrDate);
  if (!w) return `<div class="msg warn">还没填到达日期。官网只能在<b>到达前 ${co.window} 天内</b>（含到达当天）提交。</div>`;
  const md = (iso) => { const [, m, d] = iso.split('-'); return `${+m} 月 ${+d} 日`; };
  if (w.past) return '<div class="msg warn">到达日期已经过了，请检查日期。</div>';
  if (w.canSubmit) return `<div class="card when"><span class="big">今天可以填</span><span>官网现在就能提交，最晚到达当天（${md(w.close)}）。</span></div>`;
  return `<div class="card"><div class="when"><span class="big">${md(w.open)}</span><span>起可以提交（还有 ${w.daysToOpen} 天）。现在先把对照卡存好，到时候照着填。</span></div>
    <div class="row"><button class="ghost sm" data-act="ics">📅 加到手机日历提醒</button></div></div>`;
}
function stepperHTML(p) {
  const fs = fields(S.c);
  const items = [];
  let sec = '';
  fs.forEach((f) => { if (f.s) sec = f.s; else items.push({ f, sec }); });
  if (S.si >= items.length) S.si = items.length - 1;
  if (S.si < 0) S.si = 0;
  const { f, sec: sname } = items[S.si];
  const v = dispV(f, p, S.T, S.P);
  const last = S.si === items.length - 1;
  return `<div class="card stepper">
    <div class="sname">${esc(sname)}</div>
    <div class="en">${esc(f.en)}</div><div class="zh">${esc(f.zh)}</div>
    <div class="val${v ? '' : ' empty'}">${v ? esc(v) : '空着 / 不用填'}</div>
    ${f.np && v ? '<div class="np">⚠️ 官网这一格不让粘贴，请照着打</div>' : ''}
    <div class="nav">
      <button class="ghost" data-act="sprev" ${S.si === 0 ? 'disabled' : ''}>← 上一项</button>
      ${last ? `<button data-act="sdone">${v && !f.np ? '复制，' : ''}这位填完了</button>`
        : `<button data-act="snext">${v && !f.np ? '复制，下一项 →' : '下一项 →'}</button>`}
    </div>
    <div class="count">第 ${S.si + 1} / ${items.length} 项${v && f.np ? '' : v ? ' · 复制后切到官网长按粘贴' : ''}</div></div>`;
}
function listHTML(p) {
  let n = 0;
  return fields(S.c).map((f, idx) => {
    if (f.s) return `<div class="sec">${esc(f.s)}</div>`;
    n++;
    const v = dispV(f, p, S.T, S.P);
    return `<div class="kv"><div class="n">${n}</div><div class="l"><div class="en">${esc(f.en)}</div><div class="zh">${esc(f.zh)}</div><div class="v${v ? '' : ' empty'}">${v ? esc(v) : '（空着 / 不用填）'}</div>${f.np && v ? '<div class="np">官网不能粘贴，请照着打</div>' : ''}</div>${v ? `<button class="ghost sm" data-act="copyf" data-i="${idx}">复制</button>` : ''}</div>`;
  }).join('');
}
function renderCard() {
  const co = CO();
  if (S.ci >= S.P.length) S.ci = 0;
  const p = S.P[S.ci];
  const miss = missing(S.c, p, S.T, S.P);
  const w = warnings(S.c, S.P, S.T);
  if (miss.length) w.unshift({ level: 'warn', text: `旅客 ${S.ci + 1} 还有必填项没填：${esc(miss.join('、'))}（可以先生成，填官网时再补）` });
  $('app').innerHTML = `
    <h2>${esc(co.card)} 对照卡</h2>
    ${whenHTML()}
    <div class="row"><a class="btn" href="${esc(co.url)}" target="_blank" rel="noopener noreferrer">打开官网 ${esc(co.host)} ↗</a></div>
    <details class="note"><summary>官网怎么进、怎么加同行人</summary><p>${co.how}</p></details>
    ${warnHTML(w)}
    ${S.P.length > 1 ? `<div class="tabs">${S.P.map((x, i) => `<button class="${i === S.ci ? 'on' : ''}" data-act="ci" data-i="${i}">旅客 ${i + 1} ${esc(x.familyName || '')}</button>`).join('')}</div>` : ''}
    <div class="seg" role="tablist"><button class="${S.mode === 'step' ? 'on' : ''}" data-act="mode" data-m="step" role="tab" aria-selected="${S.mode === 'step'}">逐项填写</button><button class="${S.mode === 'list' ? 'on' : ''}" data-act="mode" data-m="list" role="tab" aria-selected="${S.mode === 'list'}">整张对照卡</button></div>
    ${S.mode === 'step' ? `<p class="muted">按官网的顺序一项一项来：点「复制」，切到官网粘贴，再回来点下一项。</p>${stepperHTML(p)}` : `<div class="card">${listHTML(p)}</div>`}
    <div class="row">
      ${S.storeOk ? `<button data-act="saveTrip">${S.tripSaved ? '✅ 已存到本机' : '💾 存到本机（机场没网也能看）'}</button>` : ''}
      <button class="ghost" data-act="img">🖼 存成图片</button>
      <button class="ghost" data-act="copyAll">📋 复制全部文字</button>
    </div>
    <h3>注意事项</h3><ul class="tips">${co.tips.map((t) => `<li>${t}</li>`).join('')}</ul>
    <p class="legal">本工具免费，我们不是任何国家的政府机构。姓名、护照号以护照为准，提交前务必核对。字段核对日期：${CHECKED}。</p>`;
}
function downloadICS() {
  const txt = icsFor(S.c, S.T.arrDate, S.P.map(sur1).filter(Boolean).join('、'));
  if (!txt) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' }));
  a.download = `arrival-card-${S.c}-reminder.ics`;
  a.hidden = true;
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  toast('打开下载的文件，加到日历');
}
async function saveTrip() {
  try {
    await store.saveTrip({ country: S.c, T: S.T, P: S.P.map((p) => ({ ...personData(p), nameReview: p.nameReview })) });
    S.tripSaved = true;
    S.last = await store.lastTrip();
    toast('已加密存到本机，下次打开首页就能看到');
    renderCard();
  } catch { toast('这个浏览器不能保存（可能是无痕模式）'); }
}
function openLast() {
  const t = S.last;
  S.c = t.country; S.T = { ...t.T };
  S.P = t.P.map((x) => ({ ...newPerson(), ...x, auto: [] }));
  S.ci = 0; S.si = 0; S.tripSaved = true;
  go(4);
}

/* 对照卡图片（白底，方便给别人看、打印） */
function saveImage() {
  const co = CO(), p = S.P[S.ci], fs = fields(S.c);
  const W = 1080, M = 48, ff = '-apple-system,"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif';
  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  const wrap = (t, font, mw) => { x.font = font; const out = []; let line = ''; for (const ch of String(t)) { if (x.measureText(line + ch).width > mw && line) { out.push(line); line = ch; } else line += ch; } if (line) out.push(line); return out.length ? out : ['']; };
  const rows = [];
  let n = 0;
  for (const f of fs) {
    if (f.s) { rows.push({ sec: f.s }); continue; }
    n++;
    rows.push({ n, v: wrap(dispV(f, p, S.T, S.P) || '—', 'bold 34px ' + ff, W - 2 * M - 70), enl: wrap(f.en + '  ' + f.zh, '26px ' + ff, W - 2 * M - 70) });
  }
  let H = 250;
  for (const r of rows) H += r.sec ? 70 : r.enl.length * 34 + r.v.length * 44 + 40;
  H += 260;
  cv.width = W; cv.height = H;
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#0A1022'); g.addColorStop(1, '#13264A');
  x.fillStyle = g; x.fillRect(0, 0, W, 190);
  const g2 = x.createLinearGradient(0, 0, W, 0); g2.addColorStop(0, '#E9C48C'); g2.addColorStop(1, '#7FD6EA');
  x.fillStyle = g2; x.fillRect(0, 186, W, 4);
  x.fillStyle = '#fff'; x.font = 'bold 44px ' + ff; x.fillText(`${co.card} 对照卡`, M, 74);
  x.font = '28px ' + ff; x.fillText(`旅客 ${S.ci + 1}/${S.P.length}：${sur1(p)}`, M, 122);
  x.fillStyle = '#B6C2DA'; x.fillText(`官网 ${co.host} · 官方免费 · 到达前 ${co.window} 天内提交`, M, 164);
  let y = 240;
  for (const r of rows) {
    if (r.sec) { y += 14; x.fillStyle = '#EEF3FB'; x.fillRect(M - 12, y - 38, W - 2 * M + 24, 52); x.fillStyle = '#13264A'; x.font = 'bold 28px ' + ff; x.fillText(r.sec, M, y); y += 56; continue; }
    x.fillStyle = '#9AA3B5'; x.font = 'bold 26px ' + ff; x.fillText(String(r.n), M, y);
    x.fillStyle = '#5B6578'; x.font = '26px ' + ff; for (const l of r.enl) { x.fillText(l, M + 70, y); y += 34; }
    x.fillStyle = '#0A1022'; x.font = 'bold 34px ' + ff; for (const l of r.v) { x.fillText(l, M + 70, y + 6); y += 44; }
    y += 8; x.strokeStyle = '#ECEFF4'; x.lineWidth = 2; x.beginPath(); x.moveTo(M, y); x.lineTo(W - M, y); x.stroke(); y += 30;
  }
  x.fillStyle = '#9A5B00'; x.font = '26px ' + ff;
  for (const t of [`⚠ 官方入境卡免费，唯一官网 ${co.host}`, '⚠ 收费的“官网”都是第三方或假官网', '⚠ 姓名、护照号以护照为准，提交前务必核对']) { x.fillText(t, M, y + 10); y += 44; }
  x.fillStyle = '#9AA3B5'; x.font = '22px ' + ff; x.fillText('本卡在手机本地生成，未上传任何资料。AgiDuet 不是政府机构，仅提供协助。', M, y + 20);
  cv.toBlob((b) => {
    if (S.cardUrl) URL.revokeObjectURL(S.cardUrl);
    S.cardUrl = URL.createObjectURL(b); S.cardBlob = b;
    $('cardImg').src = S.cardUrl;
    $('dlLink').href = S.cardUrl;
    $('dlLink').download = `${co.card}-旅客${S.ci + 1}.png`;
    let can = false;
    try { can = !!(navigator.canShare && navigator.canShare({ files: [new File([b], 'card.png', { type: 'image/png' })] })); } catch { /* 不支持分享 */ }
    $('shareBtn').hidden = !can;
    $('modal').hidden = false;
  }, 'image/png');
}

/* 清除 */
async function clearAll() {
  if (!confirm('清除这次填的资料和照片？（本机保存的不受影响）')) return;
  for (const k of Object.keys(S.pv)) preview(k, '');
  Object.assign(S, { c: null, P: [], T: {}, pi: 0, ci: 0, si: 0, status: {}, auto: new Set(), tripSaved: false });
  for (const id of ['fPass', 'fTicket', 'fHotel']) $(id).value = '';
  try { (await lazy.ocr()).terminateAll(); } catch { /* 还没加载 */ }
  go(0);
  toast('已清除');
}
async function wipe() {
  if (!confirm('删除这台手机上保存的全部旅客资料和对照卡？')) return;
  await store.wipe();
  S.saved = []; S.savedIds.clear(); S.last = null; S.tripSaved = false;
  S.storeOk = await store.available();
  renderCountries();
  toast('已全部删除');
}

/* ───── 事件 ───── */
const ACTS = {
  country: (b) => pickCountry(b.dataset.k),
  openLast, saveTrip, wipe,
  delLast: async () => { await store.deleteTrip(); S.last = null; S.tripSaved = false; renderCountries(); },
  cam: openCam,
  manual: () => { S.P.push(newPerson(S.P[0])); S.pi = S.P.length - 1; toast('已添加，到「核对」那一步填写'); renderTravellers(); },
  addSaved: (b) => {
    const s = S.saved.find((x) => x.id === b.dataset.id);
    if (!s) return;
    S.P.push({ ...newPerson(), ...s, auto: [], ok: true, nameReview: false });
    S.savedIds.add(s.id);
    toast('已加入：' + sur1(s));
    renderTravellers();
  },
  del: (b) => { if (!confirm('删除这位旅客？')) return; S.P.splice(+b.dataset.i, 1); S.pi = 0; S.ci = 0; renderTravellers(); },
  pi: (b) => { S.pi = +b.dataset.i; renderForm(); },
  ci: (b) => { S.ci = +b.dataset.i; S.si = 0; renderCard(); },
  mode: (b) => { S.mode = b.dataset.m; renderCard(); },
  copyf: (b) => { copy(copyV(fields(S.c)[+b.dataset.i], S.P[S.ci], S.T, S.P)); b.textContent = '已复制'; b.classList.add('done'); },
  snext: () => { stepCopy(); S.si++; renderCard(); },
  sprev: () => { S.si--; renderCard(); },
  sdone: () => {
    stepCopy();
    if (S.ci < S.P.length - 1) { S.ci++; S.si = 0; toast(`接着填旅客 ${S.ci + 1}`); } else toast('全部旅客填完了，记得在官网提交');
    renderCard();
  },
  ics: downloadICS,
  img: saveImage,
  copyAll: () => copy(allText(S.c, S.P, S.T), '已复制全部文字'),
};
function stepCopy() {
  const items = fields(S.c).filter((f) => !f.s);
  const f = items[S.si];
  if (!f || f.np) return;
  const v = copyV(f, S.P[S.ci], S.T, S.P);
  if (v) copy(v);
}

async function init() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'INPUT') return;
    const f = ACTS[b.dataset.act];
    if (f) { e.preventDefault(); f(b); }
  });
  document.addEventListener('change', (e) => {
    if (e.target.dataset && e.target.dataset.act === 'save') return toggleSave(e.target.checked);
    onInput(e);
  });
  document.addEventListener('input', onInput);
  $('fPass').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onPassportFile(f); });
  $('fTicket').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onShot('ticket', f); });
  $('fHotel').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onShot('hotel', f); });
  $('back').onclick = () => go(S.cur - 1);
  $('next').onclick = () => go(S.cur + 1);
  $('clear').onclick = clearAll;
  $('closeModal').onclick = () => { $('modal').hidden = true; };
  $('shareBtn').onclick = async () => { try { await navigator.share({ files: [new File([S.cardBlob], '入境卡对照卡.png', { type: 'image/png' })] }); } catch { /* 用户取消 */ } };

  try { S.camOk = (await lazy.camera()).cameraSupported(); } catch { S.camOk = false; }
  S.storeOk = await store.available();
  if (S.storeOk) {
    try { S.saved = await store.travellers(); S.last = await store.lastTrip(); } catch { /* 读不出就当没有 */ }
  }
  const pc = new URLSearchParams(location.search).get('c');
  if (pc && COUNTRIES[pc]) pickCountry(pc); else go(0);

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* 不能离线也能用 */ });
  }
}
init();

