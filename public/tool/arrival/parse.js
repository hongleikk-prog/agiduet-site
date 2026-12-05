// 从机票、酒店截图识别出的文字里找航班号、日期、机场、酒店名和地址。
// 只处理文字，不碰页面，可以在 Node 里测试。每个函数返回 { 字段: 值 } 和给用户看的说明 notes。
import { TH_PROV, MY_STATES } from './countries.js';

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const AIRLINES = new Set('TG FD SL WE XJ MU CA CZ HO 9C 3U ZH MF SC HU FM KN GJ JD 8L PN DR TV EU Y8 G5 QW BK UQ CX HX UO SQ TR VZ DD AK D7 OD MH QR EK KE OZ 7C LJ TW JL NH MM BR CI IT JX VN VJ QH 5J PR Z2 6E AI EY TK LH AF KL BA GA JT QZ ID IW IU'.split(' '));
const AIRLINE_NAME = { GA: 'GARUDA INDONESIA', JT: 'LION AIR', QZ: 'INDONESIA AIRASIA', ID: 'BATIK AIR', MU: 'CHINA EASTERN AIRLINES', CA: 'AIR CHINA', CZ: 'CHINA SOUTHERN AIRLINES', HO: 'JUNEYAO AIRLINES', SQ: 'SINGAPORE AIRLINES', TR: 'SCOOT', MH: 'MALAYSIA AIRLINES', AK: 'AIRASIA', D7: 'AIRASIA X', TG: 'THAI AIRWAYS', FD: 'THAI AIRASIA', KE: 'KOREAN AIR', OZ: 'ASIANA AIRLINES', '3U': 'SICHUAN AIRLINES', MF: 'XIAMEN AIRLINES', ZH: 'SHENZHEN AIRLINES', HU: 'HAINAN AIRLINES', CX: 'CATHAY PACIFIC', '9C': 'SPRING AIRLINES' };
// 机场代码 → [城市英文, 国家, 中文关键词]
const APT = {
  PVG: ['SHANGHAI', 'CHINA', '浦东'], SHA: ['SHANGHAI', 'CHINA', '虹桥'], PEK: ['BEIJING', 'CHINA', '首都机场|首都国际'], PKX: ['BEIJING', 'CHINA', '大兴'],
  CAN: ['GUANGZHOU', 'CHINA', '白云|广州'], SZX: ['SHENZHEN', 'CHINA', '宝安|深圳'], CTU: ['CHENGDU', 'CHINA', '双流'], TFU: ['CHENGDU', 'CHINA', '天府'],
  CKG: ['CHONGQING', 'CHINA', '江北|重庆'], KMG: ['KUNMING', 'CHINA', '长水|昆明'], XMN: ['XIAMEN', 'CHINA', '高崎|厦门'], HGH: ['HANGZHOU', 'CHINA', '萧山|杭州'],
  NKG: ['NANJING', 'CHINA', '禄口|南京'], WUH: ['WUHAN', 'CHINA', '天河|武汉'], CSX: ['CHANGSHA', 'CHINA', '黄花|长沙'], XIY: ['XIAN', 'CHINA', '咸阳|西安'],
  TAO: ['QINGDAO', 'CHINA', '胶东|青岛'], HKG: ['HONG KONG', 'HONG KONG', '香港'], MFM: ['MACAO', 'MACAO', '澳门'],
  BKK: ['BANGKOK', 'THAILAND', '素万那普'], DMK: ['BANGKOK', 'THAILAND', '廊曼'], HKT: ['PHUKET', 'THAILAND', '普吉'], CNX: ['CHIANG MAI', 'THAILAND', '清迈'],
  USM: ['KOH SAMUI', 'THAILAND', '苏梅'], KBV: ['KRABI', 'THAILAND', '甲米'],
  KUL: ['KUALA LUMPUR', 'MALAYSIA', '吉隆坡'], PEN: ['PENANG', 'MALAYSIA', '槟城'], BKI: ['KOTA KINABALU', 'MALAYSIA', '亚庇|哥打京那巴鲁'],
  LGK: ['LANGKAWI', 'MALAYSIA', '兰卡威'], JHB: ['JOHOR BAHRU', 'MALAYSIA', '新山'],
  SIN: ['SINGAPORE', 'SINGAPORE', '樟宜|新加坡'], DPS: ['BALI', 'INDONESIA', '巴厘|登巴萨|伍拉'], CGK: ['JAKARTA', 'INDONESIA', '雅加达|苏加诺'],
  ICN: ['SEOUL', 'KOREA', '仁川'], GMP: ['SEOUL', 'KOREA', '金浦'], CJU: ['JEJU', 'KOREA', '济州'], PUS: ['BUSAN', 'KOREA', '釜山|金海'],
};
const ID_APT = { DPS: 'I GUSTI NGURAH RAI (DPS) - BALI', CGK: 'SOEKARNO-HATTA (CGK) - JAKARTA' };
const DEST = { th: 'THAILAND', my: 'MALAYSIA', sg: 'SINGAPORE', id: 'INDONESIA', kr: 'KOREA' };

/** 全角转半角，去掉中文之间的空格（识别中文时常插空格）。 */
export function normZh(t) {
  return String(t || '').replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/：/g, ':')
    .replace(/(?<=[一-鿿])[ \t]+(?=[一-鿿0-9])/g, '').replace(/(?<=[0-9])[ \t]+(?=[一-鿿])/g, '')
    .replace(/[ \t]*([年月日号])[ \t]*/g, '$1');
}
/** 英文识别模型遇到中文会输出乱码：符号比例高就当作中文截图。 */
export function looksChinese(t) {
  const s = String(t || '').replace(/\s/g, '');
  if (!s) return true;
  return (s.match(/[^A-Za-z0-9.,:/\-()]/g) || []).length / s.length > 0.15;
}

export function findDates(t, now = new Date()) {
  const out = [];
  let m;
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const add = (i, y, mo, d) => {
    mo = +mo; d = +d;
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return;
    const yy = y ? +y : today.getFullYear();
    let dt = new Date(yy, mo - 1, d);
    // 没写年份、而且日期已经过去一周以上，算明年。
    if (!y && dt < new Date(+today - 864e5 * 7)) dt = new Date(yy + 1, mo - 1, d);
    out.push({ i, d: ymd(dt) });
  };
  const r1 = /(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/g; while ((m = r1.exec(t))) add(m.index, m[1], m[2], m[3]);
  const r1b = /(?<![\d年/.-])(\d{1,2})月(\d{1,2})日/g; while ((m = r1b.exec(t))) add(m.index, null, m[1], m[2]);
  const r2 = /\b(\d{1,2})\s*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?\s*,?\s*(20\d{2})\b/gi; while ((m = r2.exec(t))) add(m.index, m[3], MON.indexOf(m[2].toUpperCase().slice(0, 3)) + 1, m[1]);
  const r3 = /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?\s*(\d{1,2}),?\s*(20\d{2})\b/gi; while ((m = r3.exec(t))) add(m.index, m[3], MON.indexOf(m[1].toUpperCase().slice(0, 3)) + 1, m[2]);
  return [...new Set(out.sort((a, b) => a.i - b.i).map((x) => x.d))];
}
export function findFlights(t) {
  const U = String(t || '').toUpperCase();
  const fl = [];
  const re = /(?<![A-Z0-9])([A-Z][A-Z0-9]|[0-9][A-Z])\s?(\d{2,4})(?![0-9])/g;
  let m;
  while ((m = re.exec(U))) if (AIRLINES.has(m[1]) && !fl.includes(m[1] + m[2])) fl.push(m[1] + m[2]);
  return fl;
}
export function findAirports(t) {
  const hits = [];
  const U = String(t || '').toUpperCase();
  for (const [code, [, , zh]] of Object.entries(APT)) {
    let m;
    const r1 = new RegExp('(?<![A-Z])' + code + '(?![A-Z])', 'g'); while ((m = r1.exec(U))) hits.push({ i: m.index, code });
    const r2 = new RegExp(zh, 'g'); while ((m = r2.exec(t))) hits.push({ i: m.index, code });
  }
  hits.sort((a, b) => a.i - b.i);
  // 同一个机场连着出现（如「浦东 PVG」）只算一次。
  const seq = [];
  for (const h of hits) if (!seq.length || seq[seq.length - 1].code !== h.code) seq.push(h);
  return seq.map((h) => h.code);
}

/** 机票截图。eng = 英文识别结果，zh = 中文识别结果（可能为空）。 */
export function parseTicket(eng, zh, country, now) {
  let fl = findFlights(eng), dates = findDates(eng, now), apts = findAirports(eng);
  if (zh) {
    fl = [...new Set(findFlights(zh).concat(fl))];
    const dz = findDates(zh, now); if (dz.length >= dates.length) dates = dz;
    const az = findAirports(zh); if (az.length >= apts.length) apts = az;
  }
  const v = {}, notes = [];
  if (fl[0]) { v.flightNo = fl[0]; notes.push('去程航班 ' + fl[0]); }
  if (fl[1]) { v.depFlightNo = fl[1]; notes.push('返程航班 ' + fl[1]); }
  if (dates[0]) { v.arrDate = dates[0]; notes.push('去程日期 ' + dates[0] + '（红眼航班请改成落地那天）'); }
  if (dates.length > 1) { v.depDate = dates[dates.length - 1]; notes.push('返程日期 ' + v.depDate); }
  const dest = DEST[country];
  const iA = apts.findIndex((a) => APT[a][1] === dest);
  const from = iA > 0 ? apts[iA - 1] : apts.find((a) => APT[a][1] !== dest);
  if (from) { v.boarded = APT[from][1]; v.boardedCity = APT[from][0]; notes.push(`登机地 ${APT[from][0]}（${from}）`); }
  if (iA >= 0) {
    const a = apts[iA];
    if (ID_APT[a] && country === 'id') { v.arrAirport = ID_APT[a]; notes.push('到达机场 ' + ID_APT[a]); }
    else notes.push(`到达机场 ${APT[a][0]}（${a}）`);
  }
  const back = iA >= 0 ? apts.slice(iA + 1).find((a) => APT[a][1] !== dest) : null;
  if (back) { v.nextCity = APT[back][0]; notes.push('回程去 ' + APT[back][0]); }
  if (fl[0] && AIRLINE_NAME[fl[0].slice(0, 2)]) v.airline = AIRLINE_NAME[fl[0].slice(0, 2)];
  return { v, notes, needZh: !fl.length || !dates.length || apts.length < 2 || looksChinese(eng) };
}

const TH_DIST = ['KHLONG TOEI', 'WATTHANA', 'BANG RAK', 'PATHUM WAN', 'RATCHATHEWI', 'PHRA NAKHON', 'SATHON', 'HUAI KHWANG', 'CHATUCHAK', 'DIN DAENG', 'PHAYA THAI', 'KHLONG SAN', 'SAMPHANTHAWONG', 'BANG LAMUNG', 'KATHU', 'MUEANG PHUKET', 'THALANG', 'MUEANG CHIANG MAI', 'KO SAMUI', 'MUEANG KRABI', 'HUA HIN'];
const ZH_PLACE = [['曼谷', 'th', 'province', 'BANGKOK'], ['普吉', 'th', 'province', 'PHUKET'], ['清迈', 'th', 'province', 'CHIANG MAI'], ['芭提雅', 'th', 'province', 'CHON BURI'], ['甲米', 'th', 'province', 'KRABI'], ['苏梅', 'th', 'province', 'SURAT THANI'], ['华欣', 'th', 'province', 'PRACHUAP KHIRI KHAN'],
  ['空堤', 'th', 'district', 'KHLONG TOEI'], ['挽叻', 'th', 'district', 'BANG RAK'], ['巴吞旺', 'th', 'district', 'PATHUM WAN'], ['瓦塔纳', 'th', 'district', 'WATTHANA'],
  ['吉隆坡', 'my', 'province', 'W.P. KUALA LUMPUR'], ['槟城', 'my', 'province', 'PULAU PINANG'], ['亚庇', 'my', 'province', 'SABAH'], ['兰卡威', 'my', 'province', 'KEDAH'], ['马六甲', 'my', 'province', 'MELAKA'], ['新山', 'my', 'province', 'JOHOR'],
  ['巴厘', 'id', 'arrAirport', 'I GUSTI NGURAH RAI (DPS) - BALI'], ['雅加达', 'id', 'arrAirport', 'SOEKARNO-HATTA (CGK) - JAKARTA']];
const PC_TH = { 10: 'BANGKOK', 83: 'PHUKET', 50: 'CHIANG MAI', 20: 'CHON BURI', 81: 'KRABI', 84: 'SURAT THANI', 77: 'PRACHUAP KHIRI KHAN' };
const HOTEL_WORDS = /HOTEL|RESORT|NOVOTEL|HILTON|MARRIOTT|\bINN\b|HOSTEL|RESIDENCE|SUITES|VILLA|IBIS|HOLIDAY|HYATT|SHERATON|CENTARA|AVANI|AMARI|MERCURE|PULLMAN|ANANTARA|DUSIT|RADISSON|INTERCONTINENTAL|CONRAD|MANDARIN|LOTTE|SHILLA|GUEST ?HOUSE|LODGE|CONDO|FAIRMONT|RITZ|WESTIN/;

function parseHotelEN(raw, country, v, notes) {
  const lines = String(raw || '').split('\n').map((l) => l.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((l) => /[A-Za-z]{4,}/.test(l) && (l.match(/[A-Za-z]/g) || []).length / l.length > 0.55);
  const U = lines.map((l) => l.toUpperCase());
  const ni = U.findIndex((l) => HOTEL_WORDS.test(l));
  const name = ni >= 0 ? lines[ni] : '';
  const ai = U.findIndex((l) => /ADDRESS/.test(l));
  const isAddr = (l) => /\d|ROAD|\bRD\b|SOI|SUKHUMVIT|\bMOO\b|THANON|STREET|\bST\b|JALAN|\bJL\b|-RO\b|-GIL\b|BANGKOK|PHUKET|CHIANG|PATTAYA|KRABI|SAMUI|KUALA|SINGAPORE|BALI|SEOUL|DISTRICT|THAILAND|MALAYSIA|INDONESIA|KOREA/i.test(l);
  let addr = [];
  if (ai >= 0) {
    const f0 = lines[ai].replace(/^.*ADDRESS\s*:?\s*/i, '');
    if (f0.length > 3) addr.push(f0);
    if (!/\b\d{5,6}\b/.test(f0)) {
      for (let j = ai + 1; j < lines.length && addr.length < 4; j++) {
        if (j !== ni && isAddr(lines[j])) { addr.push(lines[j]); if (/\b\d{5,6}\b/.test(lines[j])) break; } else break;
      }
    }
  } else {
    addr = lines.filter((l, j) => j !== ni && /(ROAD|\bRD\b|\bSOI\b|SUKHUMVIT|\bMOO\b|THANON|STREET|JALAN|\bJL\b|-RO\b|-GIL\b|\d+\/\d+)/i.test(l)).slice(0, 3);
  }
  const A = addr.join(', ').replace(/\s+/g, ' ').replace(/,\s*,/g, ',').toUpperCase();
  if (name) { v.hotelName = name.toUpperCase(); notes.push('酒店 ' + v.hotelName); }
  if (A) { v.address = A; notes.push('地址 ' + A); }
  const AU = (A + ' ' + name).toUpperCase();
  const pc = (AU.match(/\b(\d{5,6})\b/) || [])[1];
  if (pc) { v.postCode = pc; notes.push('邮编 ' + pc); }
  if (country === 'th') {
    let prov = TH_PROV.find((p) => AU.includes(p));
    if (!prov && /PATTAYA/.test(AU)) prov = 'CHON BURI';
    if (!prov && /SAMUI/.test(AU)) prov = 'SURAT THANI';
    if (!prov && pc) prov = PC_TH[pc.slice(0, 2)];
    if (prov) { v.province = prov; notes.push('府 ' + prov); }
    const ds = TH_DIST.filter((d) => AU.includes(d)).sort((a, b) => AU.lastIndexOf(b) - AU.lastIndexOf(a))[0];
    if (ds) { v.district = ds; notes.push('区 ' + ds); }
  }
  if (country === 'my') {
    const s = MY_STATES.find((x) => AU.includes(x.replace('W.P. ', '')));
    if (s) { v.province = s; notes.push('州 ' + s); }
    if (/KUALA LUMPUR/.test(AU)) v.city = 'KUALA LUMPUR';
  }
  return !!A;
}

/** 酒店订单截图。 */
export function parseHotel(eng, zh, country, now) {
  const v = {}, notes = [];
  const hasEn = parseHotelEN(eng, country, v, notes);
  if (zh && !hasEn && !parseHotelEN(zh, country, v, notes)) {
    const zl = zh.split('\n').map((l) => l.replace(/\s+/g, '')).filter(Boolean);
    const zName = zl.find((l) => /酒店|宾馆|饭店|度假村|民宿|公寓|旅馆|客栈|别墅/.test(l) && !/订单|确认|入住|退房/.test(l)) || '';
    const zAddr = (zl.find((l) => /地址/.test(l)) || zl.find((l) => /路|街|巷|号|区|府/.test(l) && l !== zName) || '').replace(/^.*?地址:?/, '');
    v.hotelZh = [zName, zAddr].filter(Boolean).join('，');
    if (v.hotelZh) notes.push('只认出中文：' + v.hotelZh + '。官网要英文：请到 Booking / Agoda / 酒店官网复制英文名和英文地址。');
  }
  if (zh) {
    for (const [kw, cc, k, val] of ZH_PLACE) if (cc === country && zh.includes(kw) && !v[k]) { v[k] = val; notes.push('地区 ' + val); }
    const pcm = zh.match(/邮编:?\s*(\d{5,6})/) || zh.match(/(?<![\d/])(\d{5,6})(?![\d/])/);
    if (pcm && !v.postCode) { v.postCode = pcm[1]; notes.push('邮编 ' + pcm[1]); }
    const d = findDates(zh, now);
    if (d[0]) { v.checkIn = d[0]; notes.push('入住 ' + d[0]); }
    if (d.length > 1) { v.checkOut = d[d.length - 1]; notes.push('退房 ' + v.checkOut); }
  }
  if (country === 'kr') {
    const m = (eng + '\n' + (zh || '')).match(/\+?\s*82[\s-]*\(?0?\)?\s*(\d{1,2})[\s-]*(\d{3,4})[\s-]*(\d{4})/);
    if (m) { v.stayPhone = '0' + m[1] + m[2] + m[3]; notes.push('酒店电话 ' + v.stayPhone); }
  }
  if (country === 'th' && /HOSTEL|青年旅/i.test(eng + (zh || ''))) v.accType = 'YOUTH HOSTEL';
  return { v, notes, needZh: !hasEn || looksChinese(eng) };
}
