# Review

## 方案 review
brainstorming 阶段收敛范围（只做阅读型 AI；Option 1 元数据范围；English-only 指南）并逐节确认；三个小决策（不加 Perplexity / 生产域名 / 语言）与 skill 归属（B：加 AI 指南、推迟打包 Skill）由用户拍板。

## 代码 review（subagent-driven 执行期，逐单元）
每个执行单元做 spec-compliance + code-quality 双审：Unit A（helpers）、Units B+C（含「去 Copy / 三并排按钮 / 去 raw」改版返工）、Unit D（gen-ai-manifest）、Units E+F（JSON-LD + 接线）全部 APPROVED；Unit G 全量验证绿。最终全实现 review（opus）：READY TO MERGE，无 Critical。

## 独立代码 review（提交 c3b1b1c，opus）
- 结论 **Ready to merge = Yes**，无 Critical。
- 实测确认：确定性 / 无 prod-URL 泄漏（env-set 重生成对 tracked 文件零 churn）；zh→404 缝隙堵死（每个 `hasMd` doc 出 en+zh 两份 `.md`）；`hasMd` 门控正确排除 links 页与未生成快照；a11y（rel/target/可读名）到位。
- **Important（已修）**：补 `gen-docs.mjs` `buildContent()` 层测试，锁定「合约双 `.md`（en==zh 英文正文）+ `hasMd` 标记」跨缝隙不变量。
- **Minor（已修）**：`StructuredData` JSON-LD 转义 `<`（`<`，防 `</script>` breakout）；`tasks.md` 改版 banner 措辞订正为 `doc.hasMd` 门控。
- 未改（可辩护 / 已接受）：`StructuredData` 域名 fallback（schema.org url 需绝对）、sitemap 相对 `<loc>`（仅本地 env 未设时）、trailing-slash 三处 strip（跨 bundler/node 边界，方案 §4.7 已接受）。

## 验证
feature 测试 **34/34**（含 3 项 hardening）；全套 **644/644**；覆盖率门 PASS（新文件在门作用域外）；lint 干净；生产 build **48/48**（隔离态通过——先前「build 报错」为并行 `next dev` 抢占 `.next` 的环境问题，非代码缺陷）。

## 安全 review
纯前端、无合约 / 无资金路径；唯一注入面 `dangerouslySetInnerHTML`（JSON-LD）输入为构建期可信 URL + 静态串，且已加 `<` 转义。判定：本 change 无需独立 `/security-review`。
