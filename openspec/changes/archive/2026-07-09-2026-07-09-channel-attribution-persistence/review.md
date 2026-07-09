status: approved
date: 2026-07-09
reviewer: independent proposal review (flow-review-spec, 6-dim)

# 方案 Review — 2026-07-09-channel-attribution-persistence

独立 review（作者不评自己的方案）。结论：**approved**，无维度 FAIL。下列均为 MINOR，建议在实现阶段一并处理，不必打回 design 阶段。

## 维度评分

| 维度 | 结论 | 证据 |
|---|---|---|
| D1 Scope 单一 | PASS | 三个面（持久化层 / 推广链接 / 购买页 tag）是同一「让渠道归因端到端真正生效」特性的自然三段：持久化=修复，推广链接=产出带 `chn` 的归因 URL 源头，tag=可见性 + 展示↔归因一致守卫。耦合合理，非拼盘。面偏宽但内聚。 |
| D2 Breaking 标注 | PASS | MODIFIED「我的渠道」delta header 与现有 spec 完全一致（`### Requirement: 我的渠道（注册 / 改名 / 自提收益）`），含完整新需求正文 + 全部 3 个 scenario（自提/未注册/新增复制），非仅 diff——符合 OpenSpec 约定。未触及第二个需求「渠道分页列表 + 全局口径」，无隐性下游破坏。BigInt 类型统一为纯前端变更（见 D4）。 |
| D3 决策覆盖 tasks | PASS | D1→tasks 2+3；D2→3.2；D3→1.1/1.2；D4→3.2+3.1；D5→3.2；D6→4.3/4.4；D7→4.1/4.2；D8→3.2（"依赖 react-query 缓存，不自建"）。全部 D1–D8 有对应 task。task 5（推广链接/复制）、6（i18n）、7（e2e）均能回溯到 design §8/文件清单/§11，无孤儿 task。 |
| D4 跨仓一致性 | N/A | 纯前端。已核对合约：`SalesChannelInvalid` 仅在 `PrizePoolBase.sol:201-205` 的 `_channelBenefitTransfer` 内、且仅 `channelId>0` 才走该路径（`:238`）——本 change 只**依赖**此行为、未改。无合约/ABI/跨仓改动，claim 成立。 |
| D5 不可逆/资金风险 | PASS | 双失败路径均显式论证：未知 id（零地址）→ `0n`+清存储；RPC 抛错→ `0n`+**保留**存储重试（design D4/§9，spec 实现约束）。消费方铁律「不得把未校验原始 id 落 buyParam/issueParam」+ hook 只暴露 `0n` 或已校验 BigInt ⇒ 无未校验 id 到达链上的路径；校验 pending 窗口内为 `0n`（丢归因，不 revert，安全方向）。last-touch 覆盖有效渠道→0 的取舍已文档化（§9 首条）。 |
| D6 替代方案 | PASS | 明确拒绝「给每个 `<Link>` 补 chn」（design 目标 #2：太脆漏一个即断链）+「capture-only、Provider 只读 storage」（§6.2 首帧竞态→D2 自给自足）。归因模型选 last-touch（§4）。 |

## Findings（均 MINOR，按优先级）

### F1 [MINOR/一致性] spec 把 scratchcard 浏览目录页当成「购买页」
`specs/sales-channel-ui/spec.md:51` 与 design/tasks 反复写「两条购买页（彩票 `buy-ticket`、刮刮卡 `card`/`buy-card`）」。已核实：`src/app/launch/scratchcard/buy-card/page.js` 是**浏览目录页（Explore，无 buy 流、无 `buyParam`、无 channelId 消费方）**；真正的购买页是 `src/app/launch/scratchcard/card/page.js`（`buyParam.channelId` 在此，见 `:299/:341`）。tasks 4.3 也只把 tag 放 `card/page.js`（正确）。
- **风险**：实现者若照字面把 tag 加到 `buy-card` 会做无用功（该页无 channelId）。
- **建议**：spec 里把该处收窄为「刮刮卡购买页 `scratchcard/card`」，并注明 `buy-card` 是目录页、不承载 tag。

### F2 [MINOR/E2E 覆盖] 推广链接落地页与 tag 不同页，且目录→详情的 `<Link>` 不带 chn
推广链接 `${origin}/launch/scratchcard/buy-card?chn=<id>`（spec:5、tasks 5.1）落在**目录页**：该页无 tag，渠道方在此看不到「所见即所归」；点卡片经 `buy-card/page.js:213`、`:279` 的 `<Link href=.../card/?tokenId=...>` 跳详情**不透传 chn**——归因**完全依赖 localStorage 捕获层**存活。这恰是本方案要解决的核心 hop，但 task 7.1 场景A/D 只泛写「跳另一产品页」。
- **建议**：E2E「导航不丢参」显式覆盖 `buy-card?chn=1` → 点卡片 `<Link>` → `card` 页 → 购买 → 链上 `channelId===1`（真实 `<Link>`，禁 `page.goto`，正是 design §11 已强调的点）。这是产品页推广链接产出的真实用户路径，应有专用断言。

### F3 [MINOR/scenario 缺口] load-bearing 的 RPC-失败分支无独立 scenario
D5 把「RPC 失败 → `0n` + **保留**存储」标为 load-bearing（与「未知 → `0n` + **清**存储」相反的存储处置），tasks 3.1 有单测，但 ADDED 需求「渠道归因跨导航持久化」的 4 个 scenario（导航不丢参/深链首帧/未知 gate 成 0/30 天过期）**没有**这一条的 WHEN/THEN。
- **建议**：补一个 scenario：WHEN `getChannelById` 校验 read 抛错（RPC 瞬断）THEN 对外 `channelId=0n` 且**保留**存储、下次重试（不清）。让「keep vs clear」两分支在验收面对称可测。

### F4 [MINOR/D6 完备性] 未显式比较 cookie / sessionStorage
design 拒绝了「每链接补 chn」「capture-only」，但未记录为何选 localStorage+30d 滑窗而非 cookie（跨子域/SSR 可读）或 sessionStorage（关标签即失）。当前选择合理（关标签重开 30 天内不丢是明确目标 #1，sessionStorage 达不到；无需发服务端故不必 cookie），但缺一句取舍陈述。
- **建议**：design §4 或 §5 补一句「localStorage(+TTL) vs cookie/sessionStorage」的一行理由，提升决策可审性。

### F5 [INFO] 验证过的 claim（无需改动）
- 现状诊断准确：`channel.js:17` 用 `new URL().searchParams.get('chn')` + `useEffect([])` 只 mount 读一次、解析 `Number`；`card/page.js` 用 `useSearchParams` 反应式、解析 `BigInt`——类型分叉与非反应式 remount 回落属实。
- BigInt 统一不破坏现有单测：`GreatLotto.test.jsx:44/57/92` 直传 `channelId: 0`（Number）绕过 hook，claim 成立。
- 无合约/ABI/跨仓改动 claim 成立（见 D4）。

## 结论
无 D2/D5 FAIL，overall **approved**。F1–F4 为实现期修订项（spec 措辞收窄 + 补一个 scenario + E2E 显式覆盖目录→详情 hop + 一行 D6 取舍），**不需退回 writing-plans/design 阶段**。建议实现前先落 F1（spec 收窄）与 F3（补 scenario），二者直接改本 change 的 `specs/sales-channel-ui/spec.md`。
