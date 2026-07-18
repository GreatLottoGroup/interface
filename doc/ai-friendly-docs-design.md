# AI-Friendly Docs 设计方案

> 状态：待 review　｜　范围：interface 单仓（不碰合约 / ABI，非跨仓）　｜　日期：2026-07-17
> change-id 建议：`ai-friendly-docs`

## 1. 背景与目标

GreatLotto 前端是纯静态导出（`output: 'export'`）的 Next.js 站点，`/docs` 内容已经是"单源 markdown → 构建期生成 HTML"的成熟管线（`docs-content/*.md` → `scripts/gen-docs.mjs` → `src/app/docs/_generated/content.js`）。

目标是让**其他 AI 更容易读懂并"会用"这个网站**，本次只做**阅读型 AI**（读 / 问答 / 爬取的 LLM 与 AI 搜索：Claude、ChatGPT、Perplexity、Google-SGE 等），不做操作型（浏览器代理点击、钱包自动化）。

具体交付两类能力：

1. **文档页的 AI 操作行**——每篇 `/docs` 页顶部一排按钮：`Copy Markdown` / `View as Markdown` / `Open in Claude` / `Open in ChatGPT`（对齐主流文档站如 Mintlify 的模式）。
2. **整站对阅读型 AI 的可发现性**——`llms.txt`、一份自包含的「AI 使用指南」、per-page 元数据 / OpenGraph、落地页 JSON-LD、`robots.txt`、`sitemap.xml`。

**贯穿原则**：单源、构建期生成、零运行时 markdown 解析——完全沿用现有管线，不引入新内容源。除了新写一篇「AI 使用指南」，其余产物都是对现有 markdown 的再打包。

### 非目标（明确排除）

- **打包 Anthropic Skill / MCP server**——那属操作型（需分发渠道 / 运行时 / 构造交易），静态站托不住，本次不做。推迟到未来的操作型 change。本方案的「AI 使用指南」正文设计为**可原样升级成 `SKILL.md`**，为将来预付内容。
- **无障碍树 / ARIA / 稳定选择器改造**（操作型 AI 的战场）——本次不做。
- **per-locale URL 拆分**（docs 目前一个 slug 只有一个 URL、客户端切 locale）——不做，见 §5.1 的元数据局限。

## 2. 决策记录

以下为已定稿决策（review 时确认）：

| 编号 | 决策 | 定稿 |
|---|---|---|
| D-1 | 按钮集合 | 严格照截图：`Copy Markdown` + 下拉（`Open in Claude` / `Open in ChatGPT` / `View as Markdown`）。**不加 Perplexity。** |
| D-2 | Open-in-* 的绝对 URL 来源 | 环境变量 `NEXT_PUBLIC_SITE_URL`，生产值 **`https://greatlotto.eth.limo`**；本地开发 URL 云端抓不到（可接受的 dev 局限） |
| D-3 | llms.txt 与指南语言 | **均只出英文**：`llms.txt` 英文（链英文 `.md`）；「AI 使用指南」仅 `ai-guide.en.md`（不做中文版）；llms.txt 头条链英文指南 |
| D-4 | Skill / MCP | 不做，推迟到未来操作型 change |

## 3. 架构总览

所有新产物由构建期脚本吐出，串进现有的 `pnpm gen:docs`（已自动前置于 `dev` / `build`）。为职责清晰，`/docs` 相关的（raw md、per-page metadata）继续由 `gen-docs.mjs` 产出；站点级清单（llms.txt、sitemap、robots、ai-guide 汇编）由**新增脚本 `scripts/gen-ai-manifest.mjs`** 产出，两者都在 `gen:docs` 里串跑。

```
docs-content/*.md ─┬─▶ gen-docs.mjs
（单源，不改）       │      ├─▶ src/app/docs/_generated/content.js  （现有 html/toc + 新增 raw 字段）
                    │      ├─▶ public/docs/<slug>.zh.md / <slug>.en.md  （新：原始 markdown）
                    │      └─▶ src/app/docs/<slug>/page.js 注入 export const metadata  （新：per-page 元数据）
                    │
docs.config.mjs ───┴─▶ gen-ai-manifest.mjs
address.json ──────────────┤      ├─▶ public/llms.txt                （新）
（生成合约地址段）           │      ├─▶ public/llms-full.txt           （新，可选）
                           │      ├─▶ public/ai-guide.en.md          （新：③ AI 指南，仅英文）
                           │      ├─▶ public/sitemap.xml             （新）
                           └──────┴─▶ public/robots.txt              （新）
```

`public/` 内容构建时复制进 `out/`。`trailingSlash: true` 下，路由目录 `out/docs/lottery/` 与文件 `out/docs/lottery.en.md` 不同名、互不冲突（已核实）。

## 4. 详细设计

### 4.1 原始 markdown 输出（供 View as Markdown / Open-in-*）

> **改版（去 Copy Markdown）**：原先为剪贴板复制而在 `content.js` 内嵌 `raw` 字段——Copy 功能移除后运行时无消费方，**`raw` 字段一并去掉**（顺带消除 content.js ~2× 体积隐患）。物理 `.md` 文件保留。

`gen-docs.mjs` 已把每篇 md 读进内存，只需：

1. **物理写出 `public/docs/<slug>.zh.md` 与 `<slug>.en.md`**——供 `View as Markdown` 与 Open-in-* 用稳定 URL 引用。
   - `kind: 'topic'` 有中英两版 → 各写一份。
   - `kind: 'contract'` 仅英文（Solidity NatSpec 是英文）→ **同时写 `.en.md` 与 `.zh.md`（内容都是英文正文）**，使中文 locale 下的 `View as Markdown`/Open-in-* 链接（`/docs/<slug>.zh.md`）不 404。
   - `kind: 'links'`（白皮书页，无 md 正文）→ 不产 md，该页**不显示** AI 操作行（见 4.2 守卫）。
2. **内部保留 `rawByLocale` map**（不写进 content.js）——既用于步骤 1 的物理写出，也供 §4.5 每页 `<meta description>` 提取首段。
3. **content.js 每篇加 `hasMd` 布尔**——标记该 slug 是否真的写出了 `.md`（body 非空）。`DocActions` 守卫与 `llms.txt` 均按 `hasMd`（而非 `kind`）判断，避免"未来新增合约但未跑 `gen:docs:contracts` → 渲染出指向 404 的 AI 链接"这一潜在陷阱。`links` 页与空 body 的 doc 都 `hasMd` falsy。

### 4.2 `DocActions` 组件（文档页 AI 操作行）

- 位置：`src/app/docs/components/DocActions.jsx`，渲染在 `DocView.jsx` 的 `<header>` 内、`<h1>` 下方。
- props：仅 `{ slug }`（不再需要 `raw`）。
- 守卫：仅当 `doc.hasMd` 为真时渲染（该 slug 确实写出了 `.md`；`links` 页与空 body 的 doc 都被排除，杜绝指向 404 的按钮）。
- 交互（**改版：三个并列按钮，不折叠、无 Copy**）：一排三个 `secondary` size `sm` 按钮/链接：
  - **Open in Claude**：`<a href={claudeUrl} target="_blank" rel="noopener noreferrer">`，`claudeUrl = https://claude.ai/new?q=` + `encodeURIComponent(prompt)`，`prompt` = 简短指令 + 该页 `.md` 的绝对 URL（`${NEXT_PUBLIC_SITE_URL}/docs/<slug>.<locale>.md`）。
  - **Open in ChatGPT**：`https://chatgpt.com/?q=` + 同上编码。
  - **View as Markdown**：`<a href="/docs/<slug>.<locale>.md" target="_blank" rel="noopener noreferrer">`。
- locale：从 `useLocale()` → `docLocaleOf()` 得到 `zh` / `en`，决定链接哪个 `.md`。
- **按钮文案保持英文、不本地化**（`Open in Claude` / `Open in ChatGPT` / `View as Markdown` 属品牌/技术术语，同主流文档站惯例）——避免改 7 份 `messages/*.json`。
- **URL 拼接抽成纯函数** `aiActionUrls(slug, dl)`（`src/app/docs/lib/aiActionUrls.js`）单独单测。三个动作现在直接渲染（无 Popover），故组件测试可稳妥断言三个链接的 href。
- 降级：`NEXT_PUBLIC_SITE_URL` 缺失时（如本地 dev），Open-in-* 仍可点，但云端 LLM 抓不到本地 URL——这是已知 dev 局限，不报错。

### 4.3 `llms.txt` / `llms-full.txt`

- 遵循 llmstxt.org 事实标准：H1 站点名 + 一段摘要 blockquote + 按 `docs.config.mjs` 的 `groups` 分组的链接列表，每条链到对应 `.md` 的绝对 URL。
- 头条为「AI 使用指南」（§4.4）。
- 由 `gen-ai-manifest.mjs` 从 `docs.config.mjs` 生成——导航改了它自动跟随，无手工维护。
- `llms-full.txt`（可选）：把所有 md 拼成单文件，供"一次读完全部"的 AI。
- 语言：默认英文（D-3）。

### 4.4 ③ AI 使用指南

- 产物：`public/ai-guide.en.md`（仅英文，D-3）。
- 内容（自包含"总纲"）：
  1. GreatLotto 是什么（一段）
  2. 两个游戏的分步玩法：买彩票（选号 6+1 / 支付 / 开奖）、刮刮卡（浏览 / 买 / 刮开）、投资仓位、成为渠道
  3. 赔率与经济模型摘要（从彩票/刮刮卡文档提炼要点）
  4. **当前链与合约地址**——由 `gen-ai-manifest.mjs` 从 `src/app/launch/address.json` 生成，保证与前端实际使用地址不漂移
  5. 指向各深度文档（`/docs/*`）与白皮书的链接
- 正文结构对齐 `SKILL.md` 惯例（What / When to use / How），为将来升级成真 Skill 预付内容。
- 语言：仅英文（D-3）；正文（1–3、5 段）人工撰写一次，地址段（4）由脚本生成注入。

### 4.5 整站元数据

- **per-page metadata**：`gen-docs.mjs` 往每个生成的 `src/app/docs/<slug>/page.js` 注入 `export const metadata = { title, description }`。page.js 是 server component，静态导出支持静态 metadata。`description` 取该篇 md 首段纯文本（截断 ~155 字，源自内部 `rawByLocale`）。
  - **改版（去 canonical/OG）**：`page.js` 是 git 跟踪文件；若 metadata 依赖 `NEXT_PUBLIC_SITE_URL`（canonical/OpenGraph 需绝对 origin），本地带 env 构建后 `git commit` 会把 prod URL 泄漏进 git 并 churn 18 个文件。故 metadata **只留 `title` + `description`（均与 env 无关，确定性可提交）**，per-page canonical/OpenGraph 一并推迟到将来的 SEO change（与本次已推迟的落地页 OG 同一档）。`NEXT_PUBLIC_SITE_URL` 仍被 DocActions（运行时绝对链接）与 `gen-ai-manifest`（llms.txt/sitemap/robots）消费。
  - **局限**：一个 slug 一个 URL、locale 是客户端状态 → metadata 只能单语言（取英文）。不做 per-locale URL 拆分。
- **JSON-LD**：落地页注入 `Organization` + `WebSite` 结构化数据（`<script type="application/ld+json" dangerouslySetInnerHTML>`）；可选 `FAQPage`（用玩法 FAQ）。静态字符串、构建期确定。**在 `'use client'` 组件里内联 `<script>` 在静态导出下会被预渲染进 HTML，且 JSON-LD 放文档任意处对爬虫/AI 均有效**，故无需服务端组件。

> **§4.5 范围决策（Option 1，已定）**：`src/app/layout.js`（根）与 `src/app/page.js`（落地页）均为 `'use client'`，在 **Next 14 + React 18.3** 下无法用 Metadata API 设 `<head>` 的 `<meta>`/OG（那需要服务端组件）。本次**不重构根布局**、**不做落地页 `<head>` 的 OG/description meta**——收益（社交卡片 OG 与 AI 无关；首页 meta description 边际收益低，正文+JSON-LD 已覆盖）不抵改最中心文件 + `<html lang>` 变静态 + 全站 hydration 回归风险。docs 每页 metadata（server 组件，可行）照做，但**只含 title+description**（见上方"改版"）；根布局的站点级 metadata / 落地页 OG / docs per-page canonical·OG 全部留作将来独立 SEO change。因此本次不涉及 `metadataBase`，tracked 的 `page.js` 完全与 `NEXT_PUBLIC_SITE_URL` 解耦、可确定性提交。

### 4.6 `robots.txt` 与 `sitemap.xml`

- **robots.txt**：显式 `Allow` 主流 AI 爬虫 UA（`GPTBot`、`ChatGPT-User`、`ClaudeBot`、`anthropic-ai`、`PerplexityBot`、`Google-Extended` 等）+ `Sitemap:` 指向 `sitemap.xml`。由 `gen-ai-manifest.mjs` 生成（静态列表）。
- **sitemap.xml**：由所有静态路由（落地页 + 每篇 `/docs`）生成绝对 URL 列表。

### 4.7 站点 URL 配置

- 新增 `NEXT_PUBLIC_SITE_URL`（生产值 `https://greatlotto.eth.limo`），补进 `.env.example`（含注释）与各部署环境。
- 消费方：Open-in-* URL、llms.txt 链接、ai-guide 地址段、sitemap、docs per-page metadata 的 canonical/OG。（Option 1 不设 `metadataBase`。）
- 运行时消费（DocActions）统一封装一个 `siteUrl()` helper（读 `process.env.NEXT_PUBLIC_SITE_URL`，去尾斜杠，缺省回退空串→相对路径）；构建期脚本（gen-*）各自读同一 env。

## 5. 错误处理与边界

- **`NEXT_PUBLIC_SITE_URL` 缺失**：Open-in-* 与绝对 URL 降级为相对/占位，不阻断构建；`gen-ai-manifest.mjs` 在缺失时打 warn（对齐现有脚本的 warn 风格）而非 fail。
- **provider query 参数漂移风险**：`claude.ai/new?q=` 与 `chatgpt.com/?q=` 是当前事实约定，若上游改参数会失效——URL 拼接集中在 `aiActionUrls` helper 里，改一处即可。文档中标注为维护点。
- **contract 文档无中文**：`.en.md` 与 `.zh.md` 内容都是英文正文（同 content.js 里"双语共享同一英文正文"的既有约定），中文 locale 的 `View as Markdown`/Open-in-* 因此不 404。
- **content.js 体积**：去掉 `raw` 字段后回到改版前水平，无膨胀。

## 6. 测试策略

- **单测（vitest）**：
  - `DocActions` 组件：三个链接（Claude / ChatGPT / View as Markdown）href 拼接正确、locale 切换取对 `.md` 路径、`kind:'links'` 不渲染操作行。直接渲染（无 Popover），可稳妥断言。放 `src/app/docs/components/__tests__/`。
  - `gen-docs.mjs` / `gen-ai-manifest.mjs` 纯函数（llms.txt 生成、description 提取、地址段生成）：node 层单测。
- **产物校验**：轻量脚本或测试断言 `build` 后 `out/` 含且非空：`llms.txt`、`robots.txt`、`sitemap.xml`、`docs/<slug>.{zh,en}.md`、`ai-guide.en.md`；per-page `page.js` 含 `metadata`。
- **E2E（可选，Playwright）**：一条 spec 断言 docs 页出现三个操作按钮、`View as Markdown` 指向 `.md`。
- 现有单测覆盖率门（`vitest.config.js` thresholds，作用域 `src/app/**`）不放宽；新组件补测以维持。

## 7. 交付与变更管理

- **单仓 OpenSpec**：不碰合约 / ABI，非跨仓；走 interface 本仓 OpenSpec。
- **路径**：本设计文档落 `doc/ai-friendly-docs-design.md`（本仓 `<topic>-design.md` 习惯）；实现清单由 writing-plans 产出，落 `openspec/changes/ai-friendly-docs/tasks.md`（对齐 CLAUDE.md 的 superpower × OpenSpec 路径覆盖约定）。
- **review 门**：方案 review（本文档）→ 代码 review（`requesting-code-review`）；安全 review 前端仓可按需（本次无合约、无资金路径，可略）。

## 8. 文件清单

**新增**
- `src/app/docs/components/DocActions.jsx` — 文档页 AI 操作行
- `src/app/docs/components/__tests__/DocActions.test.jsx` — 组件单测
- `scripts/gen-ai-manifest.mjs` — llms.txt / llms-full.txt / robots.txt / sitemap.xml / ai-guide 汇编生成
- `docs-content/ai-guide.en.md` — ③ AI 使用指南正文源（仅英文；地址段由脚本注入或拼接）
- `src/app/lib/siteUrl.js`（或就近）— `NEXT_PUBLIC_SITE_URL` 封装
- 生成物（不手改）：`public/docs/*.md`、`public/llms.txt`、`public/llms-full.txt`、`public/ai-guide.en.md`、`public/robots.txt`、`public/sitemap.xml`

**修改**
- `scripts/gen-docs.mjs` — content.js 加 `raw`、写 `public/docs/*.md`、往 docs `page.js` 注入 `metadata`
- `src/app/docs/components/DocView.jsx` — header 内挂 `DocActions`
- `src/app/docs/_generated/content.js` — 生成物，新增 `raw` 字段（脚本产出）
- `src/app/layout.js` — `metadataBase` + 站点级默认 metadata
- `src/app/page.js` — 落地页 title/description + JSON-LD
- `package.json` — `gen:docs` 串跑 `gen-ai-manifest.mjs`
- `.env.example` — 补 `NEXT_PUBLIC_SITE_URL`

## 9. 未来延伸（本次不做）

- 打包 Anthropic Skill（`SKILL.md` 复用本次 AI 指南正文）/ 只读 MCP server（查奖池 / 我的票 / 赔率）。
- 操作型 AI 支持：无障碍树 / ARIA / 稳定选择器 / aria-live 状态播报。
- per-locale URL 与 hreflang。
