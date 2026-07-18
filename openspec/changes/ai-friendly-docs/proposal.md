## Why

GreatLotto 前端（Next 14 静态导出）此前对「其他 AI」不友好：`/docs` 内容虽在构建期渲染进 HTML，但缺少让阅读型 AI（ChatGPT / Claude / Perplexity / AI 搜索）发现、抓取、引用的标准入口——没有 `llms.txt`、没有原始 markdown 端点、没有结构化元数据、没有 `robots.txt` / `sitemap.xml`。用户也无法从文档页一键把某篇丢给 AI 助手阅读。

## What Changes

- 每篇 `/docs` 页标题下新增三个并排操作链接：**Open in Claude / Open in ChatGPT / View as Markdown**（`DocActions`，按 `doc.hasMd` 渲染）。
- 构建期把每篇文档的原始 markdown 输出为静态文件 `public/docs/<slug>.{en,zh}.md`（合约页双语同出英文正文，避免 zh 链接 404）。
- 新增 `scripts/gen-ai-manifest.mjs` 生成 `llms.txt` + `llms-full.txt`（遵循 llmstxt.org 的阅读型 AI 文档索引）、英文 **AI 使用指南** `ai-guide.en.md`（含从 `address.json` 生成的合约地址段）、`robots.txt`（放行主流 AI 爬虫）、`sitemap.xml`。
- `scripts/gen-docs.mjs` 往每个生成的 docs `page.js` 注入 `export const metadata = { title, description }`（确定性、与 env 解耦），并给 `content.js` 每篇加 `hasMd` 门控标记。
- 落地页注入 JSON-LD（`Organization` + `WebSite`）。
- 新增环境变量 `NEXT_PUBLIC_SITE_URL`（生产 `https://greatlotto.eth.limo`）驱动绝对链接；未设时降级为相对路径。
- 无合约 / ABI 变更；纯前端单仓。

## Capabilities

### New Capabilities
- `reading-ai-docs`: 面向阅读型 AI 的站点可读性能力——文档页 AI 操作行、原始 markdown 端点、`llms.txt` 索引 + AI 使用指南、robots/sitemap 爬虫指令、per-page 元数据、首页结构化数据、站点 URL 配置与降级。

### Modified Capabilities
<!-- 无 -->

## Impact

- 新增：`src/app/lib/siteUrl.js`、`src/app/docs/lib/aiActionUrls.js`、`src/app/docs/components/DocActions.jsx`、`src/app/components/StructuredData.jsx`、`scripts/gen-ai-manifest.mjs`、`docs-content/ai-guide.en.md` + 6 个测试文件。
- 修改：`scripts/gen-docs.mjs`、`src/app/docs/components/DocView.jsx`、`src/app/page.js`、`package.json`、`.gitignore`、生成物 `src/app/docs/_generated/content.js` + 18 个 docs `page.js`。
- 部署：需在部署环境设 `NEXT_PUBLIC_SITE_URL`；生成的 `public/` 产物已 gitignore（dev/build 前置 `gen:docs` 自动重生成）。
- 非目标（推迟）：打包 Anthropic Skill / 只读 MCP（操作型）、无障碍树 / ARIA（操作型）、根布局 metadata / 落地页 OG / per-page canonical·OG（future SEO change）。
- 设计文档：[doc/ai-friendly-docs-design.md](../../../doc/ai-friendly-docs-design.md)。
