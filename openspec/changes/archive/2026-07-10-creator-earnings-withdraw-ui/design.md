# Design — creator-earnings-withdraw-ui

> 跨仓全景与合约契约见 [`ScratchCard/doc/creator-earnings-withdraw-plan.md`](../../../../ScratchCard/doc/creator-earnings-withdraw-plan.md) 与协调文档 [`2026Q3-creator-earnings-withdraw`](../../../../.claude-workspace/coordination/2026Q3-creator-earnings-withdraw.md)。本文件只记前端侧决策。

## 决策

### D1 — 提取入口放 manage-cards 详情页，单卡粒度
合约只提供 `withdrawCreator(tokenId)`（无批量）。前端提取入口放**详情页**（`manage-cards/detail`）——该页已是单卡上下文（含 pause/stopCard），加「我的分成」区块 + 提取按钮最自然。列表页（`manage-cards`）只做只读「待提取」徽标（可选、可后置），不放提取按钮，避免多按钮混淆 + 避免列表页 N 次 write 交互。

### D2 — 读取用单卡 getter，react-query 缓存兜住 N 次读
合约不提供批量视图（D2）。详情页对单卡各调 `creatorAccruedOf/WithdrawnOf/PendingOf` 3 个 read；列表徽标（若做）对每张本人卡调 `creatorPendingOf`，沿用现有 `chunkedAll` + `BATCH_CONCURRENCY` 有界并发 + react-query 缓存（`cache-contract-reads-react-query`），不新增批量 RPC。

### D3 — 金额是 wei，用 `formatAmount`
账本记 `netAmount`（`coin.getAmount` 放大后的 wei）。显示一律 `formatAmount(amt, GreatCoinDecimals=18)`。**勿用** `formatWholeToken`（那是给 `card.price` 整数枚的）——本仓曾 4 页误用致尘埃显示（记忆 `interface-scratchcard-whole-token-vs-wei-display`）。

### D4 — hook 返回续包 `useStableApi`
`ScratchCardPrizePool.js` 新增 reads/write 后返回对象必须续包 `useStableApi`，否则塞进 manage-cards 的 effect 依赖会复发「Maximum update depth exceeded」（记忆 `interface-contract-hooks-usestableapi`）。write 遵循 `useWrite` 约定：失败返回 `[undefined]`，成功 toast/刷新 `if (tx)` 守门（记忆 `interface-write-toast-conventions`）。

### D5 — 管理端总额面板
`scratchcardAdmin.js` 在现有暂停/停止卡表格**上方**加只读面板，调 `creatorTotalAccrued` / `creatorTotalWithdrawn`，展示两值 + 差（当前滞留待提）。不引入 write，属运营视角只读。

### D6 — i18n 完整 7 语言
新键补齐 `messages/{en,zh-CN,zh-HK,ja,pt,fr,es}.json`。中英优先精修，其余 5 语言可先直译占位但**不留空键**（next-intl 缺键会告警/回退）。

## e2e 策略

两段精确校验，对标 `04-lottery-channel-withdraw.spec.js` 的守恒范式：

**① 买卡分润入账精确校验（本次新增重点）**：购买刮刮卡后，创建者分润账本必须精确增长。记买前 `creatorAccruedOf/PendingOf`、`creator GLC`、`PrizePool GLC`，买 `quantity` 张后断言：
- `net = A − floor(A*ch/1000) − floor(A*sell/1000)`，`A = price*quantity*10^18`，费率从合约读——**整数向下取整与合约同口径，勿假设正好 90%**（channel/sell 各 5% 时 net=90%，但两次 floor 可能与直接 ×0.9 差 1 wei，故按分步 floor 算）。
- `creatorAccruedOf += net`、`creatorPendingOf += net`（精确相等，非 `>0`）。
- **`creator GLC` 不变**（买卡不再 push——本方案核心行为，必须断言）。
- `PrizePool GLC += net`（净分成留存合约内）。

**② 提取 1:1 守恒**：详情页提取后链上 `pending→0`、`withdrawn += pending0`、`creator GLC += pending0`、`PrizePool GLC -= pending0` + **页面显示文本断言**（`creator-pending` = `0 GLC`、`creator-withdrawn` = `formatUnits(...) GLC`）。仅链上 readback 会漏掉纯显示 bug（本仓历史教训），故显示断言必带。

helper 加 `readCreatorAccrued/Pending/Withdrawn(tokenId)` + 费率读取 `readScratchChannelRate/SellRate`。

## 影响面（前端）

ABI 1 个 + hook 1 个 + 页面 2~3 个 + 管理组件 1 个 + i18n 7 文件 + 单测 1 + e2e 1 + helper 1。无路由/导航结构变更。
