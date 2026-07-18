# Design

权威设计文档在 [doc/ai-friendly-docs-design.md](../../../doc/ai-friendly-docs-design.md)（应本仓约定「方案文档落地到 `doc/`」而置于此处，而非 change 目录内）。

要点摘录：

- **单源、构建期生成、零运行时 markdown 解析**——复用现有 `docs-content/*.md → gen-docs.mjs → content.js` 管线；`gen-docs.mjs` 增补原始 md 输出 + per-page metadata，新增 `gen-ai-manifest.mjs` 产站点级清单，两者串进 `pnpm gen:docs`（docs 先、manifest 后）。
- **决策 D-1..D-4**：不加 Perplexity；`NEXT_PUBLIC_SITE_URL=https://greatlotto.eth.limo`；`llms.txt` 与 AI 指南均英文；打包 Skill / MCP 推迟到未来操作型 change。
- **§4.5 范围（Option 1）**：root layout 与落地页均为 `'use client'`（Next 14 + React 18.3 下无法用 Metadata API 设 `<head>` OG），故**不重构根布局、不做站点级 `<head>` OG**；docs 每页 metadata **仅 `title`+`description`**（确定性、不把 prod URL 泄漏进 git-tracked `page.js`）。JSON-LD 走内联 `<script>`（静态导出下预渲染进 HTML，任意位置对爬虫有效）。
- **改版（实现期）**：去 `Copy Markdown`、三个并排按钮（不折叠）、去 `content.js` 的 `raw` 字段、按 `hasMd`（实际写出 `.md` 才为真）门控 `DocActions` 与 `llms.txt`、合约页输出双 `.md`。
