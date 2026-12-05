// 本机加密保存：旅客资料和上一次的行程，只存在这台手机的浏览器里（IndexedDB），不上传。
// 用 AES-GCM 加密；密钥由浏览器生成、标记为不可导出，只能在本站页面里用来解密。
// 清除浏览器网站数据，或在工具里点「删除本机保存的资料」，就全部删掉。

const DB = 'agiduet-arrival', VER = 1;
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('key')) d.createObjectStore('key');
      if (!d.objectStoreNames.contains('rec')) d.createObjectStore('rec');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbp = null; rej(r.error); };
  });
  return dbp;
}
/** 开一个事务，fn 返回一个请求；事务完成后给出请求的结果（找不到时是 undefined）。 */
function tx(store, mode, fn) {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req ? req.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}

let keyp = null;
async function key() {
  if (keyp) return keyp;
  keyp = (async () => {
    const k = await tx('key', 'readonly', (s) => s.get('k'));
    if (k) return k;
    const nk = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await tx('key', 'readwrite', (s) => s.put(nk, 'k'));
    return nk;
  })().catch((e) => { keyp = null; throw e; });
  return keyp;
}

async function seal(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(obj)));
  return { iv, ct };
}
async function open(rec) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, await key(), rec.ct);
  return JSON.parse(new TextDecoder().decode(pt));
}

/** 浏览器支不支持（隐私模式下可能不行）。 */
export async function available() {
  try { if (!globalThis.indexedDB || !crypto.subtle) return false; await key(); return true; } catch { return false; }
}

async function put(id, obj) { const r = await seal(obj); await tx('rec', 'readwrite', (s) => s.put(r, id)); }
async function del(id) { await tx('rec', 'readwrite', (s) => s.delete(id)); }
async function all() {
  const keys = await tx('rec', 'readonly', (s) => s.getAllKeys());
  const out = {};
  for (const k of keys || []) {
    try { out[k] = await open(await tx('rec', 'readonly', (s) => s.get(k))); } catch { /* 解不开（密钥已换）就跳过 */ }
  }
  return out;
}

/** 保存的旅客：[{id, familyName, ...}]，按保存时间排。 */
export async function travellers() {
  const a = await all();
  return Object.entries(a).filter(([k]) => k.startsWith('t:')).map(([, v]) => v).sort((x, y) => (x.savedAt || '').localeCompare(y.savedAt || ''));
}
export const saveTraveller = (p) => put('t:' + p.id, { ...p, savedAt: p.savedAt || new Date().toISOString() });
export const deleteTraveller = (id) => del('t:' + id);

/** 上一次的行程：{country, T, P, savedAt}，用来在机场离线打开对照卡。 */
export async function lastTrip() { return (await all()).trip || null; }
export const saveTrip = (trip) => put('trip', { ...trip, savedAt: new Date().toISOString() });
export const deleteTrip = () => del('trip');

/** 全部删除，连密钥一起。 */
export async function wipe() {
  try { await tx('rec', 'readwrite', (s) => s.clear()); await tx('key', 'readwrite', (s) => s.clear()); } catch { /* 数据库不存在 */ }
  keyp = null;
}
