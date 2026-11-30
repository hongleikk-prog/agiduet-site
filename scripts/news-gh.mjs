// Tiny GitHub REST helper for the news workflows (uses GITHUB_TOKEN; no deps).
export const REPO = process.env.REPO || process.env.GITHUB_REPOSITORY;
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;

export async function gh(method, path, body, { raw = false, okStatuses = [] } = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      authorization: `Bearer ${TOKEN}`,
      accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'agiduet-news-ci',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok && !okStatuses.includes(res.status)) {
    const text = await res.text().catch(() => '');
    const err = new Error(`${method} ${path} → ${res.status} ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  if (res.status === 204) return null;
  return raw ? res.text() : res.json().catch(() => null);
}

export async function prFiles(number) {
  const files = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await gh('GET', `/repos/${REPO}/pulls/${number}/files?per_page=100&page=${page}`);
    files.push(...batch);
    if (batch.length < 100) break;
  }
  return files;
}

export async function summary(md) {
  const f = process.env.GITHUB_STEP_SUMMARY;
  if (f) { const { appendFile } = await import('node:fs/promises'); await appendFile(f, md + '\n'); }
}
