// 入境卡填写助手的纯逻辑测试：MRZ 校验和纠错、行程截图解析、核对提醒、提交时间窗口。
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVIZ, finishNames, chk, parseMRZ, mrzCandidates, vote, yymmdd, line2, fixDoc, looksPinyin, allOk } from '../public/tool/arrival/mrz.js';
import { COUNTRIES } from '../public/tool/arrival/countries.js';
import { newPerson, fields, getV, copyV, applyDefaults, windowInfo, icsFor, warnings, missing, allText, formKeys } from '../public/tool/arrival/model.js';
import { findFlights, findDates, parseTicket, parseHotel } from '../public/tool/arrival/parse.js';

// ICAO 9303 第 3 部分的样例护照
const L1 = 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<';
const L2 = 'L898902C36UTO7408122F1204159ZE184226B<<<<<10';

test('ICAO 样例：校验位全部正确，姓名拆对', () => {
  assert.equal(chk('L898902C3'), '6');
  const r = parseMRZ(L1, L2);
  assert.deepEqual([r.okDoc, r.okDob, r.okExp, r.okComp], [true, true, true, true]);
  assert.equal(r.doc, 'L898902C3');
  assert.equal(r.sur, 'ERIKSSON');
  assert.equal(r.giv, 'ANNA MARIA');
  assert.equal(r.sex, 'F');
  assert.equal(yymmdd(r.dob, true, new Date('2026-12-05')), '1974-08-12');
  assert.equal(yymmdd(r.exp, false), '2012-04-15');
});

test('识别错字：护照号里 0 认成 O，用校验位改回来', () => {
  const r = parseMRZ(L1, L2.replace('L898902C3', 'L8989O2C3'));
  assert.equal(r.okDoc, true);
  assert.equal(r.doc, 'L898902C3');
  // 两个字符都错：不猜。要么改对，要么标出来让用户核对，绝不把错的护照号标成「已通过」。
  const r2 = parseMRZ(L1, L2.replace('L898902C3', 'L8989O2CE'));
  assert.ok(!r2.okDoc || r2.doc === 'L898902C3');
});

test('识别错字：生日里 8 认成 3，用生日和总校验位一起改回来', () => {
  const bad = L2.slice(0, 13) + '740312' + L2.slice(19);
  const r = parseMRZ(L1, bad);
  assert.equal(r.dob, '740812');
  assert.equal(r.okDob, true);
  assert.equal(r.corrected, true);
  assert.equal(r.okComp, true);
});

const CN1 = 'P<CHNZHANG<<XIAOMING<<<<<<<<<<<<<<<<<<<<<<<<';
const CN2 = line2({ doc: 'EA1234567', nat: 'CHN', dob: '900115', sex: 'M', exp: '320601', pn: 'LCOCKDKN' });

test('中国护照：生成的 MRZ 能完整解析', () => {
  assert.equal(CN2.length, 44);
  const r = parseMRZ(CN1, CN2);
  assert.ok(allOk(r));
  assert.equal(r.sur, 'ZHANG');
  assert.equal(r.giv, 'XIAOMING');
  assert.equal(r.nat, 'CHN');
  assert.ok(looksPinyin(r.giv));
});

test('姓名分隔 << 没认出来、填充符认成 K 时按常见姓氏切开', () => {
  const r = parseMRZ('P<CHNZHANGKXIAOMING<KK<<<<<<<<<<<<<<<<<<<<<<', CN2);
  assert.equal(r.sur, 'ZHANG');
  assert.equal(r.giv, 'XIAOMING');
});

test('从带杂字的识别文字里找出两行', () => {
  const text = `REPUBLIC OF CHINA\nsome noise\n${CN1.replace(/</g, '<')} \n  ${CN2}x\n`;
  const c = mrzCandidates(text);
  assert.ok(c.length > 0);
  assert.ok(c.some(([a, b]) => allOk(parseMRZ(a, b))));
});

test('多次结果投票：取校验位通过的值', () => {
  const good = parseMRZ(CN1, CN2);
  const bad = { ...good, doc: 'EA1234568', okDoc: false, score: 2 };
  const v = vote([bad, good, { ...good }]);
  assert.equal(v.doc, 'EA1234567');
  assert.equal(v.okDoc, true);
});

test('五国字段：空资料也能推导，不报错；日期按 DD/MM/YYYY 复制', () => {
  for (const c of Object.keys(COUNTRIES)) {
    const T = {};
    applyDefaults(c, T);
    const p = newPerson();
    const P = [p];
    for (const f of fields(c)) if (!f.s) assert.equal(typeof getV(f, p, T, P), 'string', `${c} ${f.en}`);
    assert.ok(formKeys(c).per.length > 3);
    assert.ok(missing(c, p, T, P).length > 0);
    assert.ok(allText(c, P, T).includes(COUNTRIES[c].host));
    assert.equal(COUNTRIES[c].window, 3);
  }
  const p = { ...newPerson(), dob: '1990-01-15' };
  const f = fields('th').find((x) => x.k === 'dob');
  assert.equal(copyV(f, p, {}, [p]), '15/01/1990');
});

test('提交时间窗口：到达前 3 天（含当天）', () => {
  const now = new Date('2026-12-05T10:00:00');
  const w = windowInfo('th', '2026-12-20', now);
  assert.equal(w.open, '2026-12-18');
  assert.equal(w.canSubmit, false);
  assert.equal(w.daysToOpen, 13);
  assert.equal(windowInfo('sg', '2026-12-07', now).canSubmit, true);
  assert.equal(windowInfo('sg', '2026-12-04', now).past, true);
  const ics = icsFor('th', '2026-12-20', 'ZHANG XIAOMING');
  assert.match(ics, /DTSTART:20261218T090000/);
  assert.match(ics, /tdac\.immigration\.go\.th/);
});

test('核对提醒：护照有效期不足 6 个月、重复护照、姓名不像拼音、HTML 转义', () => {
  const now = new Date('2026-12-05T10:00:00');
  const a = { ...newPerson(), familyName: 'ZHANG', firstName: 'XQZ<b>', passportNo: 'EA1234567', expiry: '2027-03-01', phone: '13800138000' };
  const b = { ...newPerson(), familyName: 'LI', firstName: 'NA', passportNo: 'EA1234567', expiry: '2030-01-01', phone: '123' };
  const w = warnings('th', [a, b], { arrDate: '2026-12-20' }, now);
  const t = w.map((x) => x.text).join('\n');
  assert.ok(w.some((x) => x.level === 'stop' && /6 个月/.test(x.text)));
  assert.match(t, /护照号一样/);
  assert.match(t, /不像拼音/);
  assert.match(t, /XQZ&lt;b&gt;/);
  assert.doesNotMatch(t, /<b>X/);
  assert.match(t, /手机号不是 11 位/);
});

test('机票截图：航班号、日期、登机地', () => {
  assert.deepEqual(findFlights('航班 TG 665 / TG664'), ['TG665', 'TG664']);
  assert.deepEqual(findDates('2026年12月20日 出发，2026-12-27 返回'), ['2026-12-20', '2026-12-27']);
  const r = parseTicket('', '上海浦东 PVG 2026年12月20日 TG665 曼谷素万那普 BKK\n曼谷 BKK 2026年12月27日 TG664 上海浦东 PVG', 'th', new Date('2026-12-05'));
  assert.equal(r.v.flightNo, 'TG665');
  assert.equal(r.v.depFlightNo, 'TG664');
  assert.equal(r.v.arrDate, '2026-12-20');
  assert.equal(r.v.depDate, '2026-12-27');
  assert.equal(r.v.boarded, 'CHINA');
  assert.equal(r.v.boardedCity, 'SHANGHAI');
  assert.equal(r.v.nextCity, 'SHANGHAI');
});

test('酒店截图：英文名、地址、邮编、府', () => {
  const eng = 'Booking confirmed\nAmari Bangkok Hotel\nAddress: 847 Petchburi Road, Ratchathewi\nBangkok 10400, Thailand';
  const r = parseHotel(eng, '', 'th');
  assert.equal(r.v.hotelName, 'AMARI BANGKOK HOTEL');
  assert.match(r.v.address, /PETCHBURI ROAD/);
  assert.equal(r.v.postCode, '10400');
  assert.equal(r.v.province, 'BANGKOK');
});

test('护照上印的姓名在标签下一行：能和 MRZ 对上，不再要求核对', () => {
  const viz = parseVIZ('PASSPORT\n姓/Surname\n张 ZHANG\n名/Given names\n小明 XIAOMING\n性别/Sex 男/M');
  assert.equal(viz.sur, 'ZHANG');
  assert.equal(viz.giv, 'XIAOMING');
  const r = finishNames(parseMRZ(CN1, CN2), viz);
  assert.equal(r.needNameReview, false);
  const junk = finishNames(parseMRZ(CN1, CN2), parseVIZ('姓/Surname\nZHANG\n名/Given names\nINB XIAOMING'));
  assert.equal(junk.giv, 'XIAOMING', '汉字认成的乱码不混进名字');
  assert.equal(junk.needNameReview, false);
  const r2 = finishNames(parseMRZ(CN1, CN2), parseVIZ('姓/Surname\nWANG\n名/Given names\nLEI'));
  assert.equal(r2.needNameReview, true, '印的姓名对不上时要核对');
});
