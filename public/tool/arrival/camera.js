// 相机取景：画面上画出护照轮廓框，底部两行对准下方的框；画面清晰、稳定时自动连拍 3 帧。
// 视频只在手机本地处理，不录制、不上传。

const TICK = 220; // 毫秒；取景框的宽高比（护照信息页 125×88 mm）写在 app.css 里

function gray(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
  return g;
}
/** 清晰度（拉普拉斯平均绝对值）、深色像素比例（有没有字）。 */
function measure(g, w, h) {
  let lap = 0, ink = 0, sum = 0;
  for (let i = 0; i < g.length; i++) sum += g[i];
  const mean = sum / g.length;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      lap += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]);
      if (g[i] < mean * 0.6) ink++;
    }
  }
  const n = (w - 2) * (h - 2);
  return { sharp: lap / n, ink: ink / n, mean };
}

/**
 * 打开相机。onFrames(frames) 收到 1~3 张裁好的护照照片（canvas，最清晰的在前）。
 * 返回 { stop() }。打不开相机时抛出带中文说明的错误。
 */
export async function openCamera(host, onFrames, onClose) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('这个浏览器不能直接开相机，请点「从相册选」。');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  } catch (e) {
    const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    throw new Error(denied ? '没有相机权限。可以在浏览器设置里允许使用相机，或者点「从相册选」拍好的照片。' : '相机打不开，请点「从相册选」。');
  }
  const track = stream.getVideoTracks()[0];
  const root = document.createElement('div');
  root.className = 'cam';
  root.innerHTML = `<video playsinline muted autoplay></video>
    <div class="cam-mask"><div class="cam-guide"><div class="cam-mrz"><span>护照底部两行 &lt;&lt;&lt; 对准这里</span></div></div></div>
    <div class="cam-top"><button type="button" class="ghost cam-close">关闭</button><button type="button" class="ghost cam-torch" hidden>补光</button></div>
    <div class="cam-bottom"><p class="cam-hint" aria-live="polite">把护照有照片的一页放平，对准框</p><button type="button" class="cam-shot" aria-label="拍照"></button></div>`;
  host.append(root);
  document.body.classList.add('cam-open');
  const video = root.querySelector('video');
  const hint = root.querySelector('.cam-hint');
  const guide = root.querySelector('.cam-guide');
  video.srcObject = stream;
  await video.play().catch(() => {});

  let torchOn = false;
  try {
    if (track.getCapabilities && track.getCapabilities().torch) {
      const b = root.querySelector('.cam-torch');
      b.hidden = false;
      b.onclick = async () => { torchOn = !torchOn; try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); } catch { /* 有的手机不支持 */ } b.classList.toggle('on', torchOn); };
    }
  } catch { /* 拿不到相机能力就不显示补光 */ }

  const bandCv = document.createElement('canvas');
  const bctx = bandCv.getContext('2d', { willReadFrequently: true });

  /** 取景框在视频原始像素里的位置（视频是 object-fit: cover 铺满的）。 */
  function guideRect() {
    const VW = video.videoWidth, VH = video.videoHeight;
    const vr = video.getBoundingClientRect(), gr = guide.getBoundingClientRect();
    const s = Math.max(vr.width / VW, vr.height / VH);
    const ox = (vr.width - VW * s) / 2, oy = (vr.height - VH * s) / 2;
    return { x: (gr.left - vr.left - ox) / s, y: (gr.top - vr.top - oy) / s, w: gr.width / s, h: gr.height / s };
  }
  /** 裁出护照区域（四周多留 8%，方便找角度）。 */
  function crop() {
    const r = guideRect();
    const m = 0.08;
    const x = Math.max(0, r.x - r.w * m), y = Math.max(0, r.y - r.h * m);
    const w = Math.min(video.videoWidth - x, r.w * (1 + 2 * m)), h = Math.min(video.videoHeight - y, r.h * (1 + 2 * m));
    const c = document.createElement('canvas');
    c.width = Math.round(w); c.height = Math.round(h);
    c.getContext('2d').drawImage(video, x, y, w, h, 0, 0, c.width, c.height);
    return c;
  }

  let timer = 0, stopped = false, prev = null, stable = 0, best = 0, shots = [], started = Date.now();
  function tick() {
    if (stopped || !video.videoWidth) return;
    const r = guideRect();
    // 只看底部 MRZ 那一条
    const by = r.y + r.h * 0.74, bh = r.h * 0.26;
    const W = 360, H = Math.max(8, Math.round((W * bh) / r.w));
    bandCv.width = W; bandCv.height = H;
    bctx.drawImage(video, r.x, by, r.w, bh, 0, 0, W, H);
    const g = gray(bctx, W, H);
    const m = measure(g, W, H);
    let diff = 99;
    if (prev && prev.length === g.length) { let d = 0; for (let i = 0; i < g.length; i += 3) d += Math.abs(g[i] - prev[i]); diff = d / (g.length / 3); }
    prev = g;
    best = Math.max(best * 0.995, m.sharp);
    const hasText = m.ink > 0.04 && m.ink < 0.45;
    const steady = diff < 7;
    const sharpOk = m.sharp > 6 && m.sharp >= best * 0.8;
    const ready = hasText && steady && sharpOk && Date.now() - started > 1200;
    if (!hasText) hint.textContent = m.mean < 40 ? '光线太暗，可以开补光或换个亮的地方' : '把护照底部两行 <<< 对准下面的框';
    else if (!steady) hint.textContent = '拿稳，别晃…';
    else if (!sharpOk) hint.textContent = '有点糊：靠近一点或稍微后退，让字清楚';
    else hint.textContent = '很好，保持不动…';
    stable = ready ? stable + 1 : 0;
    guide.classList.toggle('ready', ready);
    if (stable >= 3) {
      shots.push({ cv: crop(), s: m.sharp });
      if (shots.length >= 3) return finish();
    }
    timer = setTimeout(tick, TICK);
  }
  function finish() {
    if (stopped) return;
    const frames = shots.sort((a, b) => b.s - a.s).map((x) => x.cv);
    stop();
    if (navigator.vibrate) try { navigator.vibrate(40); } catch { /* 不支持震动 */ }
    onFrames(frames);
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    for (const t of stream.getTracks()) t.stop();
    root.remove();
    document.body.classList.remove('cam-open');
  }
  root.querySelector('.cam-shot').onclick = () => { shots.push({ cv: crop(), s: 1e9 }); finish(); };
  root.querySelector('.cam-close').onclick = () => { stop(); onClose && onClose(); };
  video.addEventListener('loadedmetadata', () => { started = Date.now(); });
  timer = setTimeout(tick, 400);
  return { stop };
}

export const cameraSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext;
