// 护照机读区（MRZ，护照底部两行 <<< 字符）的解析。
// 按 ICAO 9303 计算校验位；识别出错的字符（O/0、I/1、S/5…）用校验位纠正。
// 这个文件不碰页面，可以在 Node 里测试（scripts/arrival.test.mjs）。

const W731 = [7, 3, 1];
const cval = (ch) => (ch >= '0' && ch <= '9' ? +ch : ch >= 'A' && ch <= 'Z' ? ch.charCodeAt(0) - 55 : 0);
/** ICAO 9303 校验位。 */
export function chk(s) {
  let t = 0;
  for (let i = 0; i < s.length; i++) t += cval(s[i]) * W731[i % 3];
  return String(t % 10);
}

// 识别时最容易混的字符：在应为数字的位置换成数字，在应为字母的位置换成字母。
const TODIG = { O: '0', Q: '0', D: '0', U: '0', I: '1', L: '1', T: '1', Z: '2', S: '5', B: '8', G: '6', A: '4', E: '3' };
const TOALP = { 0: 'O', 1: 'I', 2: 'Z', 5: 'S', 8: 'B', 6: 'G', 4: 'A', 3: 'E', 7: 'T' };
export const dig = (s) => String(s || '').split('').map((c) => TODIG[c] || c).join('');
export const alp = (s) => String(s || '').split('').map((c) => TOALP[c] || c).join('');

// 护照号里字母数字都可能出现：两种都试。
const AMB = { 0: 'O', O: '0', 1: 'I', I: '1', 5: 'S', S: '5', 8: 'B', B: '8', 2: 'Z', Z: '2', 6: 'G', G: '6', D: '0', Q: '0', E: '3', 3: 'E', A: '4', 4: 'A' };
// 数字之间也会认错（8/3/0/6、1/7、5/6）。
const DIGCONF = { 0: '86', 8: '036', 3: '8', 6: '508', 5: '6', 1: '7', 7: '1', 9: '0' };

/**
 * 护照号纠错。原样对得上校验位就用原样；否则只试「改一个字母/数字」（O/0、I/1、S/5…），
 * 而且只在答案唯一、改完和左右邻居同类（都是数字或都是字母）时才采用。
 * 注意：总校验位里护照号那几位的权重和它自己的校验位一样，所以总校验位帮不上忙，数字之间认错（8/3）不改。
 */
export function fixDoc(n, c) {
  if (chk(n) === c) return n;
  const isD = (ch) => ch >= '0' && ch <= '9';
  const fit = (m, i) => [m[i - 1], m[i + 1]].filter((x) => x && x !== '<' && isD(x) === isD(m[i])).length;
  const out = [];
  for (let i = 0; i < n.length; i++) for (const r of AMB[n[i]] || '') {
    const m = n.slice(0, i) + r + n.slice(i + 1);
    if (chk(m) === c && !out.some((x) => x.m === m)) out.push({ m, f: fit(m, i) });
  }
  return out.length === 1 && out[0].f === 2 ? out[0].m : null;
}

const validYMD = (s) => /^\d{6}$/.test(s) && +s.slice(2, 4) >= 1 && +s.slice(2, 4) <= 12 && +s.slice(4, 6) >= 1 && +s.slice(4, 6) <= 31;
/** 日期（YYMMDD）：校验位不对时，试着改一个容易认错的数字。返回所有能对上的候选。 */
export function fixDate(s, c) {
  if (validYMD(s) && chk(s) === c) return [s];
  const out = [];
  for (let i = 0; i < s.length; i++) {
    for (const r of DIGCONF[s[i]] || '') {
      const m = s.slice(0, i) + r + s.slice(i + 1);
      if (validYMD(m) && chk(m) === c) out.push(m);
    }
  }
  return out;
}

/* ───── 姓名 ───── */
const SUR_COMP = 'SHANGGUAN DONGFANG HUANGFU ZHANGSUN ZHONGSUN ZHONGLI GONGSUN GONGYANG GONGYE MURONG XIAHOU XIANYU OUYANG DUANMU NANGONG WENREN HELIAN YUCHI SHENTU PUYANG TAISHI TAISHU YUWEN ZHUGE DUGU SITU SIKONG SIMA ZONGZHENG LINGHU'.split(' ');
const SUR_ONE = 'BAI BAO BI BIAN CAI CAO CEN CHAI CHANG CHAO CHE CHEN CHENG CHI CHU CUI DAI DENG DING DONG DU DUAN FAN FANG FEI FENG FU GAN GAO GE GENG GONG GOU GU GUAN GUO HAN HAO HE HOU HU HUA HUAN HUANG HUI JI JIA JIAN JIANG JIAO JIN JING JU KANG KE KONG KOU KUANG LAI LAN LANG LAO LEI LENG LI LIAN LIANG LIAO LIN LING LIU LONG LOU LU LUAN LUO LV MA MAO MENG MI MIAO MIN MO MU NI NIE NING NIU OU PAN PANG PENG QI QIAN QIANG QIAO QIN QING QIU QU QUAN REN RONG RUAN SHAO SHEN SHENG SHI SONG SU SUN TAN TANG TAO TIAN TONG WAN WANG WEI WEN WU XI XIA XIAN XIANG XIAO XIE XIN XING XIONG XIU XU XUAN XUE XUN YAN YANG YAO YE YI YIN YING YONG YOU YU YUAN YUE YUN ZANG ZENG ZHA ZHAI ZHAN ZHANG ZHAO ZHEN ZHENG ZHI ZHONG ZHOU ZHU ZHUANG ZOU ZU ZUO'.split(' ');
// 从长到短匹配，免得 LI 抢掉 LIANG。
const SURNAMES = SUR_COMP.concat(SUR_ONE).sort((a, b) => b.length - a.length || a.localeCompare(b));
const SURSET = new Set(SUR_COMP.concat(SUR_ONE));
export const isSur = (s) => SURSET.has(s);
const PYSET = new Set('a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo da dai dan dang dao de dei den deng di dian diao die ding diu dong dou du duan dui dun duo e ei en eng er fa fan fang fei fen feng fo fou fu ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun ka kai kan kang kao ke ken keng kong kou ku kua kuai kuan kuang kui kun kuo la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu long lou lu luan lue lun luo lv lve ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nue nuo nv nve o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo wa wai wan wang wei wen weng wo wu xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo'.split(' '));

/** 把拼音拆成音节；拆不开返回 null。用来判断名字是不是像拼音。 */
export function pinyinSyls(s) {
  s = String(s || '').replace(/[^A-Za-z]/g, '').toLowerCase();
  if (!s) return null;
  const o = [];
  let i = 0;
  while (i < s.length) {
    let hit = '';
    for (let n = Math.min(6, s.length - i); n >= 1; n--) {
      if (PYSET.has(s.slice(i, i + n))) { hit = s.slice(i, i + n); break; }
    }
    if (!hit) return null;
    o.push(hit);
    i += hit.length;
  }
  return o;
}
export const looksPinyin = (s) => !!pinyinSyls(s);

// 填充符 < 常被认成 K C L X E S。
function tidyFill(s) {
  s = String(s || '').toUpperCase().replace(/[^A-Z0-9<]/g, '');
  s = s.replace(/<(?:[KCLXES]<)+[KCLXES]*$/g, (m) => '<'.repeat(m.length));
  s = s.replace(/[KCLXES]{3,}<*$/g, (m) => '<'.repeat(m.length));
  s = s.replace(/<(?:[KCLXES]{1,3}<)+/g, (m) => '<'.repeat(m.length));
  s = s.replace(/[KCLXES]{2,}(?=<)/g, (m) => '<'.repeat(m.length));
  return s.replace(/<+$/, '');
}
function looksGiven(g) {
  g = String(g || '').replace(/[^A-Z]/g, '');
  if (g.length < 2 || g.length > 22 || !/[AEIOUWY]/.test(g)) return false;
  return (g.match(/[KCLXES]/g) || []).length / g.length <= 0.5;
}
function stripTrailFill(t) {
  return String(t || '').split(' ').map((w) => {
    let x = w.replace(/[KCLXES]{3,}$/, '');
    if (/[A-Z]{3,}C$/.test(x)) x = x.slice(0, -1);
    return x;
  }).join(' ').replace(/\s+/g, ' ').trim();
}
function stripLeadNoise(t) {
  const c = String(t || '').replace(/ /g, '');
  if (!c) return '';
  if (isSur(c)) return c;
  for (const n of [1, 2]) {
    if (c.length <= n + 1) continue;
    if (/^[KCLXESN]+$/.test(c.slice(0, n)) && isSur(c.slice(n))) return c.slice(n);
  }
  return String(t || '').replace(/\s+/g, ' ').trim();
}
function stripSepLeftover(rest) {
  rest = String(rest || '');
  if (looksPinyin(rest)) return rest;
  const cands = [{ g: rest, n: 0 }];
  for (const n of [1, 2]) {
    if (rest.length < n + 2 || !new RegExp('^[KCLXES]{' + n + '}').test(rest)) continue;
    const g = rest.slice(n);
    if (looksGiven(g)) cands.push({ g, n });
  }
  cands.sort((a, b) => (looksPinyin(b.g) - looksPinyin(a.g)) || (b.g.length - a.g.length) || (a.n - b.n));
  return cands[0].g;
}
function cleanGiven(p) {
  let t = String(p || '').replace(/</g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/\s+[KCLXE](?=[A-Z]{2,})/g, ' ');
  t = t.split(' ').map((w, i) => {
    let x = w;
    if (i === 0 && x.length >= 3 && !looksPinyin(x)) {
      if (looksPinyin(x.slice(1)) || (/^[KCLXE]/.test(x) && looksGiven(x.slice(1)))) x = x.slice(1);
      else if (/^S/.test(x) && looksPinyin(x.slice(1))) x = x.slice(1);
    }
    return x;
  }).join(' ');
  return stripTrailFill(t);
}
// 姓和名之间的 << 没认出来时，按常见姓氏切开。
function recoverSplit(s) {
  const compact = s.replace(/</g, '');
  for (let skip = 0; skip <= 2; skip++) {
    const body = compact.slice(skip);
    if (body.length < 4) continue;
    for (const sur of SURNAMES) {
      if (body.startsWith(sur) && body.length > sur.length + 1) {
        const rest = cleanGiven(stripSepLeftover(body.slice(sur.length)).replace(/</g, ' '));
        if (looksGiven(rest.replace(/ /g, ''))) return { sur, giv: rest, method: 'surname' };
      }
    }
  }
  const toks = s.replace(/</g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (toks.length >= 2) {
    for (const sur of SURNAMES) {
      const t0 = toks[0];
      if (t0 === sur || (t0.startsWith(sur) && /^[KCLXES]$/.test(t0.slice(sur.length)))) {
        const giv = cleanGiven(toks.slice(1).join(' '));
        if (looksGiven(giv.replace(/ /g, ''))) return { sur, giv, method: 'tokens' };
      }
    }
  }
  return null;
}
export function parseNames(raw) {
  const orig = alp(String(raw || '')).replace(/[^A-Z<]/g, '');
  const rawParts = orig.replace(/<+$/, '').split('<<');
  const rawSur = rawParts[0].replace(/</g, ' ').trim();
  const rawGiv = rawParts.slice(1).join(' ').replace(/</g, ' ').replace(/\s+/g, ' ').trim();
  const s = tidyFill(orig);
  let sur = '', giv = '', method = 'split';
  if (s.includes('<<')) {
    const parts = s.split('<<').filter((p) => p.replace(/</g, '').length);
    sur = stripLeadNoise(parts[0] ? parts[0].replace(/</g, ' ').trim() : '');
    giv = cleanGiven(parts.slice(1).join(' '));
  } else {
    const rec = recoverSplit(s);
    if (rec) ({ sur, giv, method } = rec);
    else { sur = stripLeadNoise(s.replace(/</g, ' ').trim()); method = 'nosplit'; }
  }
  sur = stripTrailFill(sur);
  giv = cleanGiven(giv);
  return { sur, giv, nameFixed: sur !== rawSur || giv !== rawGiv, method };
}

/* ───── 护照信息页上方印刷的姓名（VIZ），用来核对 MRZ 里的姓名 ───── */
const VIZ_STOP = new Set('PASSPORT REPUBLIC PEOPLE CHINA CHINESE NATIONALITY NATIONAL SEX MALE FEMALE BIRTH DATE PLACE AUTHORITY PERIOD EXPIRY EXPIRE EXPIRES CODE TYPE ISSUED ISSUE VALID UNTIL HOLDER PHOTO SIGNATURE COUNTRY CARD NUMBER PAGE GIVEN NAMES SURNAME NAME FAMILY FIRST MIDDLE PUBLIC SECURITY ORDINARY DIPLOMATIC SERVICE OFFICIAL SAMPLE EXAMPLE THE AND FOR OF TO IN ON AT MR MRS MS MISS DR NO NM NMS P CHN USA GBR AUS CAN'.split(' '));
export function parseVIZ(text) {
  const U = String(text || '').toUpperCase();
  let sur = '', giv = '';
  const lines = U.split(/\n+/).filter((line) => {
    const compact = line.replace(/\s/g, '');
    return !(/P[A-Z<][A-Z]{3}[A-Z<]{10,}/.test(compact) || /[A-Z0-9<]{25,}/.test(compact));
  });
  const toksOf = (line) => (line.match(/[A-Z]{2,}/g) || []).filter((t) => !VIZ_STOP.has(t));
  lines.forEach((line, i) => {
    // 姓名通常印在标签的下一行（「姓/Surname」下面是「张 ZHANG」），同一行有就用同一行。
    let toks = toksOf(line);
    if (!toks.length && lines[i + 1]) toks = toksOf(lines[i + 1]);
    if (/SURNAME|FAMILY\s*NAME|(^|[^A-Z])NAME([^A-Z]|$)|姓/.test(line) && !/GIVEN/.test(line) && toks[0]) sur = toks[0];
    if (/GIVEN|FIRST\s*NAME|名/.test(line) && !/SURNAME/.test(line) && toks.length) giv = toks.join(' ');
  });
  const all = [...new Set((U.match(/[A-Z]{2,}/g) || []).filter((t) => !VIZ_STOP.has(t)))];
  if (!sur || !giv) {
    const comma = U.match(/\b([A-Z]{2,})[ \t]*,[ \t]*([A-Z]{2,}(?:[ \t]+[A-Z]{2,})?)\b/);
    if (comma) { sur ||= comma[1]; giv ||= comma[2].replace(/\s+/g, ' '); }
  }
  return { sur, giv, all };
}
function closeWord(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length === b.length) {
    let d = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
    return d === 1;
  }
  if (a.includes(b) || b.includes(a)) return Math.abs(a.length - b.length) <= 2;
  return false;
}
const ns = (s) => String(s || '').replace(/ /g, '');
export function applyViz(sur, giv, viz) {
  if (!viz) return { sur, giv, changed: false, match: false, mismatch: false };
  const all = viz.all || [];
  const set = new Set(all);
  let changed = false;
  const fix = (wd) => {
    if (!wd || set.has(wd)) return wd;
    for (const t of all) if (t.length >= 2 && closeWord(wd, t) && t.length >= wd.length - 1) { changed = true; return t; }
    return wd;
  };
  let s2 = fix(sur), g2 = giv.split(' ').map(fix).join(' ').trim();
  // MRZ 用白名单识别，比印刷姓名可靠：MRZ 的姓名在印刷文字里都找得到，就不改（印刷那行常混进汉字认出的乱码）。
  const inViz = (t) => !!t && t.split(' ').every((w) => set.has(w));
  if (viz.sur && !inViz(s2) && (!s2 || closeWord(s2, viz.sur) || s2.includes(viz.sur) || viz.sur.includes(s2)) && s2 !== viz.sur) { s2 = viz.sur; changed = true; }
  if (viz.giv && !inViz(g2)) {
    const vg = viz.giv.replace(/\s+/g, ' ');
    if ((!g2 || closeWord(ns(g2), ns(vg)) || ns(g2).includes(ns(vg)) || ns(vg).includes(ns(g2))) && g2 !== vg) { g2 = vg; changed = true; }
  }
  const surOk = set.has(s2) || (viz.sur && s2 === viz.sur);
  const givOk = g2.split(' ').every((w) => !w || set.has(w)) || (viz.giv && ns(g2) === ns(viz.giv));
  const match = !!(s2 && g2 && surOk && givOk);
  const mismatch = !!((viz.sur && s2 && !inViz(s2) && !closeWord(s2, viz.sur) && !s2.includes(viz.sur) && !viz.sur.includes(s2))
    || (viz.giv && g2 && !inViz(g2) && !closeWord(ns(g2), ns(viz.giv))));
  return { sur: s2, giv: g2, changed, match, mismatch };
}

/* ───── 从识别出的文字里找 MRZ 两行，并解析 ───── */
/** 从一段识别文字里找出可能的 MRZ 两行（每行补齐到 44 个字符）。 */
export function mrzCandidates(text) {
  const lines = String(text || '').toUpperCase().split(/\n/).map((l) => l.replace(/[^A-Z0-9<]/g, '')).filter((l) => l.length >= 25);
  const out = [];
  for (let i = 0; i < lines.length - 1; i++) {
    let a = lines[i], b = lines[i + 1];
    const am = b.match(/[A-Z<0-9]{3}[0-9OILSBZDQ]{6}[0-9OILSBZDQ<][MFHN<][0-9OILSBZDQ]{6}/);
    if (am && am.index > 10) b = b.slice(am.index - 10);
    else if (am && am.index < 10) b = '<'.repeat(10 - am.index) + b;
    let k = a.search(/P[A-Z<][A-Z<]{3}/);
    if (k < 0 && am) {
      const nat = alp(am[0].slice(0, 3));
      const j = a.indexOf(nat);
      if (j >= 0 && j < 6 && /</.test(a)) { a = 'P<' + a.slice(j); k = 0; }
    }
    if (k < 0) continue;
    a = a.slice(k);
    if (!/</.test(a) && !/[A-Z]{6,}/.test(a)) continue;
    const A = (a + '<'.repeat(44)).slice(0, 44);
    const bs = new Set([b]);
    if (b.length === 45 || b.length === 46) for (let d = 0; d < b.length; d++) bs.add(b.slice(0, d) + b.slice(d + b.length - 44));
    if (b.length === 43) for (let d = 0; d <= 43; d++) bs.add(b.slice(0, d) + '<' + b.slice(d));
    const runs = [...b.matchAll(/<{2,}/g)].sort((x, y) => y[0].length - x[0].length);
    if (runs.length && b.length !== 44) {
      const r = runs[0];
      bs.add(b.slice(0, r.index) + '<'.repeat(Math.max(0, r[0].length + 44 - b.length)) + b.slice(r.index + r[0].length));
    }
    for (const b0 of bs) for (const off of [0, 1, 2, -1, -2]) {
      const bb = off >= 0 ? b0.slice(off) : '<'.repeat(-off) + b0;
      out.push([A, (bb + '<'.repeat(44)).slice(0, 44)]);
    }
  }
  return out;
}

/** 解析 MRZ 两行。okDoc/okDob/okExp/okComp 表示各校验位是否对上。 */
export function parseMRZ(l1, l2) {
  const nat1 = alp(l1.slice(2, 5));
  let doc = l2.slice(0, 9);
  const dc = dig(l2[9]), nat = alp(l2.slice(10, 13));
  let dob = dig(l2.slice(13, 19)), exp = dig(l2.slice(21, 27));
  const dobc = dig(l2[19]), expc = dig(l2[27]);
  const pn = tidyFill(l2.slice(28, 42)), pnc = dig(l2[42]), cc = dig(l2[43]);
  let sex = l2[20];
  if (sex === 'H' || sex === 'N') sex = 'M';
  if (sex === 'E' || sex === 'P') sex = 'F';
  // 总校验位把护照号、生日、有效期、个人号码一起算：用它从生日、有效期的纠错候选里挑出唯一一致的组合。
  const pnPad = (pn + '<'.repeat(14)).slice(0, 14);
  const pnFix = pn.replace(/[^<]/g, '').length >= 10 ? '<'.repeat(14) : pnPad;
  const comp = (d0, d1, d2) => chk(d0 + dc + d1 + dobc + d2 + expc + pnPad + pnc) === cc || chk(d0 + dc + d1 + dobc + d2 + expc + pnFix + pnc) === cc;
  const orig = [doc, dob, exp];
  const d0 = fixDoc(doc, dc);
  const okDoc = !!d0;
  if (d0) doc = d0;
  const D = fixDate(dob, dobc), E = fixDate(exp, expc);
  const combos = [];
  for (const d1 of D) for (const d2 of E) if (comp(doc, d1, d2)) combos.push([d1, d2]);
  let okDob, okExp;
  if (combos.length === 1 || (combos.length && combos[0][0] === dob && combos[0][1] === exp)) {
    [dob, exp] = combos[0];
    okDob = okExp = true;
  } else {
    okDob = validYMD(dob) && chk(dob) === dobc;
    okExp = validYMD(exp) && chk(exp) === expc;
  }
  const corrected = doc !== orig[0] || dob !== orig[1] || exp !== orig[2];
  const okComp = comp(doc, dob, exp);
  const nm = parseNames(l1.slice(5));
  return {
    sur: nm.sur, giv: nm.giv, doc: doc.replace(/</g, ''),
    nat: /^[A-Z<]{3}$/.test(nat) ? nat.replace(/</g, '') : nat1.replace(/</g, ''),
    dob, sex, exp, okDoc, okDob, okExp, okComp, corrected,
    score: okDoc + okDob + okExp + okComp + (nm.giv ? 0.25 : 0),
    nameFixed: nm.nameFixed, nameLine: l1.slice(5), raw: l1 + '\n' + l2,
  };
}

/** YYMMDD → YYYY-MM-DD。生日按「不晚于今年」推世纪，有效期一律 20xx。 */
export function yymmdd(s, isDob, now = new Date()) {
  s = String(s || '');
  if (!validYMD(s)) return '';
  const yy = +s.slice(0, 2);
  const cy = now.getFullYear() % 100;
  const y = isDob ? (yy > cy ? 1900 + yy : 2000 + yy) : 2000 + yy;
  return `${y}-${s.slice(2, 4)}-${s.slice(4, 6)}`;
}

export function namesLookOk(r) {
  if (!r || !r.sur || r.sur.length > 18 || !r.giv || r.giv.length > 24) return false;
  if (/[KCLXES]{3,}/.test(ns(r.sur + r.giv))) return false;
  return r.sur.length >= 2 && r.giv.length >= 2;
}
export const allOk = (r) => !!(r && r.okDoc && r.okDob && r.okExp && namesLookOk(r));

const mode = (a) => {
  const m = {};
  let bv = null, bc = 0;
  for (const x of a) { m[x] = (m[x] || 0) + 1; if (m[x] > bc) { bc = m[x]; bv = x; } }
  return bv;
};
/** 多次识别（多种预处理、多张照片）投票：每个字段只在校验位通过的结果里取最多的那个。 */
export function vote(R) {
  if (!R.length) return null;
  if (R.length === 1) return R[0];
  const g = (k) => R.filter((r) => r['ok' + k]);
  const pick = (k, list) => (list.length ? mode(list.map((r) => r[k])) : mode(R.map((r) => r[k])));
  const D = g('Doc'), B = g('Dob'), E = g('Exp');
  const good = R.filter(namesLookOk);
  const f = {
    raw: R[0].raw, nameLine: (good[0] || R[0]).nameLine,
    doc: pick('doc', D), okDoc: !!D.length, dob: pick('dob', B), okDob: !!B.length, exp: pick('exp', E), okExp: !!E.length,
    nat: mode(R.map((r) => r.nat)), sex: mode(R.map((r) => r.sex)),
    sur: mode(good.map((r) => r.sur)) || mode(R.map((r) => r.sur)),
    giv: mode(good.map((r) => r.giv)) || mode(R.map((r) => r.giv)),
    okComp: R.some((r) => r.okComp), corrected: R.some((r) => r.corrected), nameFixed: R.some((r) => r.nameFixed),
  };
  f.score = f.okDoc + f.okDob + f.okExp + f.okComp + (f.giv ? 0.25 : 0);
  const best = R.reduce((a, b) => (b.score > a.score ? b : a));
  return f.score >= best.score ? f : best;
}

/** 把识别结果和 VIZ 文字合起来，决定姓名要不要提醒用户核对。 */
export function finishNames(best, viz) {
  const v = applyViz(best.sur, best.giv, viz);
  const out = { ...best, sur: v.sur, giv: v.giv };
  out.nameFixed = !!(best.nameFixed || v.changed);
  out.vizMatch = v.match;
  // 印刷的姓名对上了就不用再核对（哪怕识别过程中清理过填充符）；没对上或没认出印刷姓名，都请用户看一眼。
  out.needNameReview = !out.giv || v.mismatch || !v.match;
  return out;
}

/** 生成一条 MRZ 第二行（测试和示例用）。 */
export function line2({ doc, nat, dob, sex, exp, pn = '' }) {
  const d = (doc + '<'.repeat(9)).slice(0, 9);
  const p = (pn + '<'.repeat(14)).slice(0, 14);
  const body = d + chk(d) + nat + dob + chk(dob) + sex + exp + chk(exp) + p + chk(p);
  return body + chk(d + chk(d) + dob + chk(dob) + exp + chk(exp) + p + chk(p));
}
