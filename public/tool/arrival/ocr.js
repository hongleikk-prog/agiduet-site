// 文字识别：Tesseract.js（Apache-2.0），程序和识别包都放在本站 ocr/ 目录，在手机本地运行，不联网上传。
// 第一次用时下载（英文约 3 MB + 程序约 4 MB，中文另约 2 MB），之后离线缓存。
import { findMRZ, prepStrip, prep } from './image.js';
import { mrzCandidates, parseMRZ, parseVIZ, allOk, namesLookOk, vote, finishNames } from './mrz.js';

const BASE = new URL('./ocr/', import.meta.url).href;
let lib = null;
const workers = {};

function loadLib() {
  if (lib) return lib;
  lib = new Promise((res, rej) => {
    if (globalThis.Tesseract) return res(globalThis.Tesseract);
    const s = document.createElement('script');
    s.src = BASE + 'tesseract.min.js';
    s.onload = () => res(globalThis.Tesseract);
    s.onerror = () => { lib = null; rej(new Error('识别组件没加载上，请检查网络后再试。也可以手动填写。')); };
    document.head.append(s);
  });
  return lib;
}

async function getWorker(lang, onProgress) {
  if (!workers[lang]) {
    workers[lang] = (async () => {
      const T = await loadLib();
      const H = {};
      const w = await T.createWorker(lang, 1, {
        workerPath: BASE + 'worker.min.js', corePath: BASE + 'core', langPath: BASE + 'lang',
        workerBlobURL: false, cacheMethod: 'none', gzip: true,
        logger: (m) => { try { H.cb && H.cb(m); } catch { /* 进度显示出错不影响识别 */ } },
      });
      w._H = H;
      return w;
    })().catch((e) => { delete workers[lang]; throw e; });
  }
  const w = await workers[lang];
  w._H.cb = onProgress;
  return w;
}

export async function terminateAll() {
  for (const k of Object.keys(workers)) {
    try { (await workers[k]).terminate(); } catch { /* 已经结束 */ }
    delete workers[k];
  }
}

const MRZ_WHITELIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<';

/**
 * 识别护照。srcs：一张或几张照片（相机连拍的几帧），每张 {img: canvas, w, h}。
 * 先在每张里找底部两行单独识别；都不行再对整张图换几种裁法和角度。多次结果按校验位投票。
 * onStatus(text, progress0to1)
 */
export async function recognizePassport(srcs, onStatus = () => {}) {
  onStatus('正在准备识别…（第一次要下载约 7 MB）', 0);
  const w = await getWorker('eng', (m) => { if (m.status === 'recognizing text') onStatus(null, m.progress); });
  await w.setParameters({ tessedit_char_whitelist: MRZ_WHITELIST, tessedit_pageseg_mode: '6' });
  const R = [];
  let best = null, n = 0, bestSrc = srcs[0];
  const tryText = (text, rot, src) => {
    let pb = null;
    for (const [a, b] of mrzCandidates(text)) {
      const r = parseMRZ(a, b);
      r.rot = rot || 0;
      if (!pb || r.score > pb.score) pb = r;
    }
    if (pb && pb.score >= 1) {
      R.push(pb);
      if (!best || pb.score > best.score + 0.05 || (Math.abs(pb.score - best.score) < 0.05 && namesLookOk(pb) && !namesLookOk(best))) { best = pb; bestSrc = src; }
    }
    return pb;
  };
  const step = () => onStatus(`正在识别护照…（第 ${++n} 次尝试）`, null);

  // 1. 每张照片里找到 MRZ 两行，三种二值化各试一次。
  outer: for (const src of srcs) {
    let strips = [];
    try { strips = findMRZ(src); } catch { /* 找不到就走下面的整图方案 */ }
    for (const s of strips) {
      for (const mode of ['raw', 'otsu', 'ada']) {
        step();
        const { data } = await w.recognize(prepStrip(s.cv, s.lh, mode));
        const pb = tryText(data.text, s.ang, src);
        if (allOk(pb)) { best = pb; bestSrc = src; break outer; }
      }
    }
  }
  // 2. 整图：裁下半部分、换缩放、去倾斜、转 90/180/270 度。
  if (!allOk(best)) {
    const src = srcs[0];
    const plans = [{ top: 0.55 }, { top: 0.4 }, { top: 0.5, ds: true }, { top: 0.55, bin: false }, { top: 0.4, tw: 2400 }, { top: 0.4, ds: true, bin: false, tw: 2200 }, { top: 0.5, bin: false, tw: 1300 }, {}]
      .concat([90, 270, 180].flatMap((r) => [{ rot: r, top: 0.5 }, { rot: r, top: 0.4, bin: false }, { rot: r, top: 0.4, ds: true, tw: 2400 }]));
    for (const pl of plans) {
      step();
      const { data } = await w.recognize(prep(src, { top: pl.top || 0, bot: 1, rot: pl.rot || 0, bin: pl.bin !== false, tw: pl.tw || 1800, ds: !!pl.ds }));
      const pb = tryText(data.text, pl.rot || 0, src);
      if (allOk(pb)) break;
    }
  }
  if (!best) return null;
  const voted = vote(R);
  if (voted && (!allOk(best) || voted.score > best.score)) best = { ...best, ...voted };

  // 3. 识别照片上方印刷的英文姓名，和 MRZ 里的姓名互相核对。
  let viz = null;
  try {
    onStatus('正在核对姓名…', null);
    await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '3' });
    const { data } = await w.recognize(prep(bestSrc, best.rot ? { rot: best.rot, bin: false, tw: 1600, bot: 0.75 } : { bin: false, tw: 1600, bot: 0.78, top: 0 }));
    viz = parseVIZ(data.text);
  } catch { /* 没核对上就提醒用户自己看 */ }
  return finishNames(best, viz);
}

/** 截图识别：先英文，needZh 时再加载中文识别包。 */
export async function ocrScreenshot(src, onStatus = () => {}) {
  const w = await getWorker('eng', (m) => { if (m.status === 'recognizing text') onStatus('正在识别英文… ' + Math.round(m.progress * 100) + '%'); });
  await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '3' });
  const { data } = await w.recognize(prep(src, { bin: false, tw: 1600 }));
  return data.text;
}
export async function ocrChinese(src, onStatus = () => {}) {
  onStatus('截图里有中文，正在加载中文识别（第一次约 2 MB）…');
  const w = await getWorker('chi_sim', (m) => { if (m.status === 'recognizing text') onStatus('正在识别中文… ' + Math.round(m.progress * 100) + '%'); });
  const { data } = await w.recognize(prep(src, { bin: false, tw: 1600 }));
  return data.text;
}
