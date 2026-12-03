# 每日新闻数据 / Daily news data

agiduet.com 的主页（`/` 中文界面，`/en/` 英文界面）每天显示这里最新的一期新闻。往期在 `/news/YYYY-MM-DD/`。新闻在构建时渲染成静态 HTML，浏览器不会去拉取数据，所以全站的严格 CSP 不需要放宽。

## 文件
- `news/YYYY-MM-DD.json`：一天一个文件。日期按新加坡时间，必须和文件里的 `date` 一致。
- `news/schema.json`：JSON Schema 格式说明。真正执行的规则在 `scripts/news-lib.mjs`，两边保持一致。
- `news/example.json`：格式示例，**不是真实新闻，不会出现在网站上**（构建只读 `YYYY-MM-DD.json`，CI 会拒绝 example.com 链接和标了【示例】的条目）。

## 格式（定稿）
```json
{
  "date": "2026-12-01",
  "updated_at": "2026-12-01T08:30:00+08:00",
  "sections": [
    { "id": "ai",    "items": [ {…}, {…}, {…} ] },
    { "id": "world", "items": [ {…}, {…}, {…} ] },
    { "id": "sg",    "items": [ {…}, {…}, {…} ] }
  ]
}
```
每条 item（中英文都要写，缺英文会无法通过检查、不能自动合并）：
```json
{
  "title": "标题（自己写，≤80 字）",
  "summary": "一到两句自己写的摘要，≤80 字，不复制原文",
  "title_en": "English headline (plain text, ≤120 characters)",
  "summary_en": "One or two sentences in your own words, ≤220 characters, do not paste the article.",
  "source_name": "新华社",
  "source_url": "https://…",
  "published_at": "2026-12-01T07:15:00+08:00"
}
```

示例一条（字段名以此为准）：
```json
{
  "title": "谷歌拟投资170亿美元在美国佐治亚州建数据中心园区",
  "summary": "谷歌称将在哥伦比亚县新建数据中心园区，以满足快速增长的算力需求，预计带来约450个长期岗位。",
  "title_en": "Google plans a US$17 billion data-centre campus in Georgia",
  "summary_en": "Google said it will build a new campus in Columbia County to meet rapidly growing compute demand, expecting about 450 long-term jobs.",
  "source_name": "CNBC",
  "source_url": "https://www.cnbc.com/2026/12/02/google-to-invest-17-billion-in-new-georgia-data-center-campus.html",
  "published_at": "2026-12-02T14:58:00-05:00"
}
```

规则：
- 板块只有 `ai`（AI）、`world`（全球局势）、`sg`（新加坡动态）三个，每个正好出现一次、正好 3 条，共 9 条。**出现 `china` 板块直接判失败。**
- 所有字段必填、非空、首尾不带空格。不允许出现其他字段。
- `title` ≤ 80 字，`summary` ≤ 80 字，`title_en` ≤ 120 字符，`summary_en` ≤ 220 字符，`source_name` ≤ 30 字（按字符数算）。只能是纯文本，不能有 HTML、换行或控制字符。
- `title` / `summary` 供中文页（`/`、`/news/…`）使用；`title_en` / `summary_en` 供英文页（`/en/`、`/en/news/…`）使用。英文必须是自然、准确的英文，不能整段照搬中文，也不得含汉字。专名可用通行英文写法（如 Lawrence Wong、HDB、MAS）。
- `source_name`、`source_url`、`published_at` 中英文共用，不要为英文另写链接。
- 缺 `title_en` / `summary_en`、或英文字段为空、或英文字段里出现汉字：校验直接失败，并提示查阅本说明。当天稿件因此无法自动合并时，主页会暂时显示最近一期已通过的新闻。
- `source_url` 必须是 `https://` 开头的公网地址。
- `updated_at`、`published_at` 用带时区的 ISO 8601 格式，比如 `2026-12-01T08:30:00+08:00`。
- 文件不超过 64 KB。网站上的所有文字都会经过 HTML 转义，外链统一加 `rel="noopener nofollow"`。
- 稿件里不要出现个人或团队信息：不得出现「骆红雷」「红雷」「Honglei Luo」「hongleikk」等姓名，也不得出现「早报邮件」「小豆」「网站建设」「AI 团队」「新加坡团队」等署名、介绍或所在地说法。`source_name` 只写媒体名。校验脚本遇到这些词会直接失败。

## 交稿流程
1. 用 GitHub 连接器从 `main` 新建分支 `news/YYYY-MM-DD`。
2. 用 `push_files` 往这个分支推**一个文件**：`news/YYYY-MM-DD.json`，提交信息写 `news: YYYY-MM-DD`。
3. 开 PR：base 选 `main`，head 选 `news/YYYY-MM-DD`，标题写 `news: YYYY-MM-DD`。
4. 自动流程：
   - **News check**：确认 PR 只改了这一个文件、通过格式校验、文件名日期和 `date` 一致、日期不在未来且不超过 7 天。再检查链接：404、410 或 DNS 失败算失败；403、429、5xx 或超时只给警告。
   - **News auto-merge**：检查通过就自动 squash 合并、触发 Pages 部署，并删除分支。失败就开一个带 `news-failed` 标签的 issue。
   - 一般 2–4 分钟上线。
5. 失败时，修好后往**同一个分支**再推一次，会自动重新检查。当天的稿子要重交，也是同样的流程。

兜底：当天没有文件、或者文件没通过时，主页显示最近一期成功的新闻，并标明日期。Pages 每天 08:50 和 00:05（新加坡时间）还会各自动构建一次。
