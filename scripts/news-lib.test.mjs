// Tests for scripts/news-lib.mjs (schema + personal-info rules).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateNews, validateNewsText, findPersonalInfo, PERSONAL_INFO_TERMS } from './news-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function item(n, extra = {}) {
  return {
    title: `标题 ${n}`,
    summary: `这是第 ${n} 条自己写的摘要，不超过八十字。`,
    title_en: `Headline ${n}`,
    summary_en: `This is a short English summary for item ${n}.`,
    source_name: '路透社',
    source_url: `https://www.reuters.com/world/example-${n}`,
    published_at: '2026-12-01T07:15:00+08:00',
    ...extra,
  };
}

function validNews(tweak) {
  const data = {
    date: '2026-12-01',
    updated_at: '2026-12-01T08:30:00+08:00',
    sections: [
      { id: 'ai', items: [item(1), item(2), item(3)] },
      { id: 'world', items: [item(4), item(5), item(6)] },
      { id: 'sg', items: [item(7), item(8), item(9)] },
    ],
  };
  if (tweak) tweak(data);
  return data;
}

function textOf(data) {
  return JSON.stringify(data);
}

describe('validateNews: accepted shape', () => {
  it('accepts a well-formed file whose date matches the file name', () => {
    const res = validateNews(validNews(), '2026-12-01');
    assert.equal(res.ok, true);
    assert.equal(res.data.sections.length, 3);
    assert.deepEqual(res.data.sections.map((s) => s.id), ['ai', 'world', 'sg']);
  });

  it('rejects a china section', () => {
    const res = validateNews(validNews((d) => { d.sections[1].id = 'china'; }), '2026-12-01');
    assert.equal(res.ok, false);
    assert.match(res.errors.join('\n'), /china/);
  });

  it('rejects a date that does not match the file name', () => {
    const res = validateNews(validNews(), '2026-11-30');
    assert.equal(res.ok, false);
    assert.match(res.errors.join('\n'), /does not match file name/);
  });
});

describe('findPersonalInfo', () => {
  it('is empty for ordinary news text', () => {
    assert.deepEqual(findPersonalInfo(textOf(validNews())), []);
  });

  it('reports the more specific term when one name contains another', () => {
    assert.deepEqual(findPersonalInfo('骆红雷'), ['骆红雷']);
    assert.deepEqual(findPersonalInfo('hongleikk-prog'), ['hongleikk']);
    assert.deepEqual(findPersonalInfo('Honglei Luo wrote this'), ['Honglei Luo']);
  });

  it('matches Latin names case-insensitively', () => {
    assert.deepEqual(findPersonalInfo('by HONGLEI LUO'), ['Honglei Luo']);
  });
});

describe('validateNewsText: personal and team information', () => {
  const cases = [
    ['骆红雷', '骆红雷'],
    ['红雷', '红雷'],
    ['Honglei Luo', 'Honglei Luo'],
    ['Honglei', 'Honglei'],
    ['hongleikk', 'hongleikk'],
    ['honglei', 'honglei'],
    ['早报邮件', '早报邮件'],
    ['小豆', '小豆'],
    ['网站建设', '网站建设'],
    ['AI 团队', 'AI 团队'],
    ['AI团队', 'AI团队'],
    ['新加坡团队', '新加坡团队'],
  ];

  for (const [term, expected] of cases) {
    it(`rejects the term "${term}" in a title`, () => {
      const data = validNews((d) => { d.sections[0].items[0].title = `标题含${term}`; });
      const res = validateNewsText(textOf(data), '2026-12-01');
      assert.equal(res.ok, false);
      assert.match(res.errors.join('\n'), /personal or team information is not allowed/);
      assert.ok(res.errors.join('\n').includes(expected), res.errors.join('\n'));
    });
  }

  it('rejects a name in the summary', () => {
    const data = validNews((d) => { d.sections[1].items[1].summary = '摘要提到了早报邮件。'; });
    const res = validateNewsText(textOf(data), '2026-12-01');
    assert.equal(res.ok, false);
    assert.match(res.errors.join('\n'), /早报邮件/);
  });

  it('rejects a name used as source_name (media names only)', () => {
    const data = validNews((d) => { d.sections[2].items[0].source_name = '小豆'; });
    const res = validateNewsText(textOf(data), '2026-12-01');
    assert.equal(res.ok, false);
    assert.match(res.errors.join('\n'), /小豆/);
  });

  it('rejects a name that only appears in a source URL', () => {
    const data = validNews((d) => { d.sections[0].items[2].source_url = 'https://example-hongleikk.test/story'; });
    const res = validateNewsText(textOf(data), '2026-12-01');
    assert.equal(res.ok, false);
    assert.match(res.errors.join('\n'), /hongleikk/);
  });

  it('still accepts a file with no personal or team names', () => {
    const res = validateNewsText(textOf(validNews()), '2026-12-01');
    assert.equal(res.ok, true);
  });

  it('lists every disallowed term so the suite stays in sync', () => {
    const listed = cases.map(([term]) => term);
    assert.deepEqual([...PERSONAL_INFO_TERMS].sort(), [...listed].sort());
  });
});

describe('validateNews: English fields', () => {
  it('keeps title_en and summary_en on the cleaned data', () => {
    const res = validateNews(validNews(), '2026-12-01');
    assert.equal(res.ok, true);
    const it = res.data.sections[0].items[0];
    assert.equal(it.title_en, 'Headline 1');
    assert.equal(it.summary_en, 'This is a short English summary for item 1.');
  });

  it('rejects an item missing title_en or summary_en with a clear hint', () => {
    const res = validateNews(validNews((d) => {
      delete d.sections[0].items[0].title_en;
      delete d.sections[0].items[0].summary_en;
    }), '2026-12-01');
    assert.equal(res.ok, false);
    const msg = res.errors.join('\n');
    assert.match(msg, /missing English fields/);
    assert.match(msg, /title_en and summary_en/);
    assert.match(msg, /news\/README\.md/);
  });

  it('rejects empty English fields', () => {
    const res = validateNews(validNews((d) => {
      d.sections[0].items[0].title_en = '';
      d.sections[0].items[0].summary_en = '   ';
    }), '2026-12-01');
    assert.equal(res.ok, false);
    assert.match(res.errors.join('\n'), /title_en: empty/);
    assert.match(res.errors.join('\n'), /summary_en/);
  });

  it('rejects Chinese in title_en or summary_en', () => {
    const res = validateNews(validNews((d) => {
      d.sections[0].items[0].title_en = 'Anthropic推迟预训练';
      d.sections[1].items[0].summary_en = 'A short English lead, 但后面是中文摘要。';
    }), '2026-12-01');
    assert.equal(res.ok, false);
    const msg = res.errors.join('\n');
    assert.match(msg, /title_en: must be English/);
    assert.match(msg, /summary_en: must be English/);
  });

  it('rejects English fields with no Latin letters', () => {
    const res = validateNews(validNews((d) => { d.sections[0].items[0].title_en = '12345'; }), '2026-12-01');
    assert.equal(res.ok, false);
    assert.match(res.errors.join('\n'), /title_en: must contain English letters/);
  });
});

describe('bundled example file', () => {
  it('passes schema validation (CI still rejects example.com / 【示例】 separately)', () => {
    const text = readFileSync(join(root, 'news/example.json'), 'utf8');
    const res = validateNewsText(text, '2026-01-01');
    assert.equal(res.ok, true, res.errors?.join('\n'));
    assert.deepEqual(findPersonalInfo(text), []);
  });
});
