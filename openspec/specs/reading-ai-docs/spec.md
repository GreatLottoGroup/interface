# reading-ai-docs Specification

## Purpose
TBD - created by archiving change ai-friendly-docs. Update Purpose after archive.
## Requirements
### Requirement: 文档页 AI 操作行

每篇有原始 markdown 的 `/docs` 页 SHALL 在标题下渲染一行三个操作链接——`Open in Claude`、`Open in ChatGPT`、`View as Markdown`——由 `DocActions` 组件提供。渲染门禁 MUST 基于 `doc.hasMd`（该 slug 确实写出了 `.md` 才为真）：`kind:'links'` 页与无正文的 doc MUST NOT 显示该行（避免指向 404）。三个链接 MUST 为真实 `<a>`、带 `target="_blank"` 与 `rel="noopener noreferrer"`，且带可读文本名。按钮文案保持英文、不本地化。不提供 Copy Markdown、不使用折叠弹层。

#### Scenario: topic / contract 页显示三个操作链接

- **WHEN** 访问一篇 `hasMd` 为真的 `/docs` 页（topic 或 contract）
- **THEN** 标题下出现 `Open in Claude` / `Open in ChatGPT` / `View as Markdown` 三个并排链接
- **AND** 每个链接在新标签打开且带 `rel="noopener noreferrer"`

#### Scenario: links 页与空正文页不显示操作行

- **WHEN** 访问 `kind:'links'` 页（如白皮书）或无正文的 doc（`hasMd` falsy）
- **THEN** 不渲染 AI 操作行

#### Scenario: 操作行随 UI locale 指向对应 markdown

- **WHEN** UI locale 为中文（`zh-*`）
- **THEN** `View as Markdown` 与 Open-in-* 的 markdown URL 指向 `/docs/<slug>.zh.md`
- **AND** 非中文 locale 指向 `/docs/<slug>.en.md`

### Requirement: 原始 markdown 端点

构建期 SHALL 将每篇文档的原始 markdown 输出为静态文件 `public/docs/<slug>.<locale>.md`。`kind:'topic'` MUST 各出 `.en.md` 与 `.zh.md`（缺失 locale 以另一 locale 正文回退）。`kind:'contract'` MUST 同时出 `.en.md` 与 `.zh.md`，二者内容相同（英文 NatSpec 正文，双 locale 共享），以保证中文 locale 的链接不 404。`kind:'links'` MUST NOT 产出 markdown 文件。

#### Scenario: 合约页双 locale markdown 均可达

- **WHEN** 构建产物生成完毕
- **THEN** 每个合约 slug 都存在 `public/docs/<slug>.en.md` 与 `<slug>.zh.md`
- **AND** 二者内容一致（英文正文）

### Requirement: llms.txt 索引与 AI 使用指南

构建期 SHALL 生成 `public/llms.txt`（遵循 llmstxt.org：H1 + 摘要 blockquote + 按导航分组的链接列表，每条指向对应 `.en.md` 的绝对 URL），并 SHALL 把 AI 使用指南列为首条。索引 MUST 跳过无 `.md` 的叶子（`links` 页、未生成快照）。SHALL 另出 `public/llms-full.txt`（所有文档正文拼接）。SHALL 生成英文 `public/ai-guide.en.md`（自包含：协议简介、各游戏分步玩法、经济模型摘要、由 `address.json` 生成的合约地址段、深链）。`llms.txt` 与指南均只出英文。

#### Scenario: llms.txt 以 AI 指南开头并索引各文档

- **WHEN** 读取 `/llms.txt`
- **THEN** 首个链接指向 `ai-guide.en.md`
- **AND** 其后按分组列出各 `/docs/<slug>.en.md`，不含 links 页

#### Scenario: 合约地址段随部署地址生成

- **WHEN** 生成 `ai-guide.en.md`
- **THEN** 合约地址段由 `address.json` 的生产链（Base 8453 / Arbitrum One 42161）生成，仅列非空地址，两者皆空时标注未部署

### Requirement: 爬虫指令（robots.txt 与 sitemap.xml）

构建期 SHALL 生成 `public/robots.txt`，显式 `Allow` 主流 AI 爬虫 UA（含 GPTBot、ClaudeBot、PerplexityBot、Google-Extended 等）与 `User-agent: *`，并在站点 URL 已配置时给出 `Sitemap:` 行。SHALL 生成 `public/sitemap.xml`，含首页、`/docs/` 与每篇 `/docs/<slug>/` 的绝对 URL。

#### Scenario: robots 放行 AI 爬虫并指向 sitemap

- **WHEN** 读取 `/robots.txt`（站点 URL 已配置）
- **THEN** 主流 AI 爬虫 UA 均 `Allow: /`
- **AND** 含 `Sitemap: <origin>/sitemap.xml`

### Requirement: 文档页元数据（确定性）

`gen-docs.mjs` SHALL 往每个生成的 `src/app/docs/<slug>/page.js` 注入 `export const metadata`，且仅含 `title` 与 `description`（`description` 取该篇 md 首段纯文本）。metadata MUST 与 `NEXT_PUBLIC_SITE_URL` 无关（不含 canonical / OpenGraph 的绝对 URL），使 git-tracked 的生成文件确定性、不因构建环境泄漏生产域名。per-page canonical / OpenGraph 推迟到未来 SEO change。

#### Scenario: 生成的 page.js 不含绝对 URL

- **WHEN** 以任意 `NEXT_PUBLIC_SITE_URL` 值运行 `gen-docs.mjs`
- **THEN** 生成的 `page.js` 与 `content.js` 均不含生产域名
- **AND** 每个 docs `page.js` 的 metadata 含 `title` 与非空 `description`

### Requirement: 首页结构化数据

落地页 SHALL 内联 JSON-LD（`<script type="application/ld+json">`），`@graph` 含 `Organization` 与 `WebSite` 节点。序列化输出 MUST 转义 `<` 以防 `</script>` breakout。

#### Scenario: 首页含 Organization + WebSite 的 JSON-LD

- **WHEN** 加载落地页 HTML
- **THEN** 存在一个 `application/ld+json` script，其 `@graph` 含 `Organization` 与 `WebSite`

### Requirement: 站点 URL 配置与降级

系统 SHALL 通过 `NEXT_PUBLIC_SITE_URL`（生产 `https://greatlotto.eth.limo`）驱动 AI 面向的绝对链接（Open-in-* 提示、`llms.txt`/`sitemap` 链接、ai-guide 深链）。未配置时 MUST 降级为根相对路径而非报错或阻断构建；运行时封装于 `siteUrl()`，去尾斜杠。

#### Scenario: 未配置站点 URL 时降级为相对路径

- **WHEN** `NEXT_PUBLIC_SITE_URL` 未设置
- **THEN** `View as Markdown` 等链接使用根相对 `/docs/...` 路径
- **AND** 构建与生成不因此失败

