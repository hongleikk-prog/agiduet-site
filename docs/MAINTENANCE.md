# 维护手册（交接卡）

agiduet.com 的分工、日常维护清单和出问题时的处理办法。这个仓库是公开的：这里只写角色，不写个人信息、私有仓库名或任何密钥。

## 分工

| 角色 | 负责 | 怎么改东西 |
|---|---|---|
| **站长**（网站进度助理） | 跟进网站进度；验收并合并 PR；对方向有疑问时向网站所有者确认 | 在 GitHub 上审阅、合并 PR |
| **开发**（Claude Code） | 网站代码、页面、文案、设计、构建脚本、检查规则、GitHub Actions | 只在自己的分支上改，开 PR，转为可审核后交站长验收合并 |
| **维护**（维护 agent） | 每日新闻；确认自动流程和部署正常；处理失败提醒；邮箱；域名和 Cloudflare 上的操作 | 新闻走新闻 PR 流程；其他问题开 issue |

## 每天

1. **新加坡时间 08:30 前交当天新闻。** 格式、规则和提交流程见 [`news/README.md`](../news/README.md)。每条必须同时有中文 `title` / `summary` 和英文 `title_en` / `summary_en`，否则检查失败、不能自动合并。一个分支 `news/YYYY-MM-DD`，只改一个文件 `news/YYYY-MM-DD.json`，PR 标题 `news: YYYY-MM-DD`。
2. **09:00 左右确认上线：**
   - 新闻 PR 已经自动合并，分支已删除；
   - Actions 里 "Deploy GitHub Pages" 最新一次是绿的；
   - 打开 https://www.agiduet.com/ ，日期是今天，没有"今天的新闻还没有发布"的提示。
3. **有带 `news-failed` 标签的 issue：** 按 issue 里写的原因改稿，推到**同一个分支**，会自动重新检查。合并成功后 issue 会自动关闭。
4. **看 hi@agiduet.com：**
   - 问灵犀或节日问候的，可以指到 /lab/lingxi/；谈合作的，转给站长；
   - 网站或产品的问题，开 issue（见下文"开 issue 的格式"）。

## 每周

- 打开这些页面，确认能正常显示：`/`、`/news/`、`/lab/`、`/lab/lingxi/`、`/lab/arrival/`、`/lab/ruinsoul/`、`/lab/wanli/`、`/contact/`，英文版 `/en/` 抽查两页。
- 打开两个游戏 `/play/wanli/` 和 `/play/ruinsoul/`，能进入就行。
- 看 Actions 这一周有没有红的运行，有就开 issue。
- 可选：看一眼 GoatCounter（agiduet.goatcounter.com）的访问量，给站长一句话汇报。

## 出问题怎么办

| 现象 | 处理 |
|---|---|
| 新闻 PR 没有自动合并 | 看 PR 下的评论和 `news-failed` issue，按原因改稿重推 |
| "Deploy GitHub Pages" 失败 | **不要改代码。** 线上会保留上一版。开 issue，标签 `dev`，附上失败运行的链接，告诉站长 |
| 网站打不开 | 依次查：GitHub 状态页（githubstatus.com）、Porkbun 里的 DNS 记录有没有被改、域名有没有过期 |
| 邮箱收不到信 | 查 Porkbun 的邮件转发设置 |
| 发现密钥或令牌泄露 | 立刻在对应平台撤销并重新生成，再通知站长 |

## 维护可以改什么、不改什么

- **可以：** 提交 `news/YYYY-MM-DD.json`（走新闻 PR 流程）；开 issue；在 issue 和 PR 下评论。
- **不改：** 除新闻文件以外的代码、`.github/workflows/`、各个 README 里的规则。需要改的开 issue 交给开发。
- **不要：**
  - 直接往 `main` 推；
  - 在仓库里提交任何密钥、令牌、密码；
  - 在新闻或页面里写个人或团队信息（校验会拦，但不要依赖它）；
  - 合并别人的 PR（由站长合并）。

## 开 issue 的格式

```
标题：[dev] 一句话说清楚问题
标签：dev
内容：
- 在哪里看到的（页面地址 / Actions 运行链接）
- 期望是什么，实际是什么
- 截图或报错原文
```

站长会把 `dev` issue 转给开发。开发修好后在 issue 里回复 PR 链接。（`dev` 标签在本手册合并后创建。）

## 账号和权限

| 资源 | 用途 | 谁来操作 |
|---|---|---|
| GitHub 仓库 | 代码、新闻、自动部署 | 开发：Claude GitHub App，改代码、开 PR；维护：通过 GitHub 连接器（OAuth）提交新闻，目前没有单独的个人访问令牌；验收合并：站长 |
| Porkbun | 域名、DNS、邮件转发 | 维护执行。改 DNS 前先说明影响，等站长确认 |
| Cloudflare | 部署在 workers.dev 上的服务 | 维护执行部署；开发提供代码和命令 |
| hi@agiduet.com | 对外联系邮箱 | 维护 |
| GoatCounter | 访问统计 | 站长、维护 |

令牌和密码（如 Cloudflare API 令牌）只放在维护所用盒子电脑的 `/workspace/secrets/` 下，不出现在聊天、issue、PR 或仓库中。令牌要设有效期，到期前更换。
