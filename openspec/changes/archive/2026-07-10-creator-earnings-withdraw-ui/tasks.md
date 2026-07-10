## 1. ABI 同步（前置，依赖合约 artifacts）

- [x] 1.1 从合约 artifacts 重导出 `src/app/abi/ScratchCardPrizePool.json`（含 `withdrawCreator` + 6 视图 + `CreatorCredited`/`CreatorWithdrawn` 事件）
- [x] 1.2 确认本地部署（chain-31337）地址在 `address.json` 就绪（`ScratchCardPrizePoolContractAddress`）

## 2. hook：ScratchCardPrizePool.js

- [x] 2.1 加 reads：`creatorPendingOf(tokenId)` / `creatorAccruedOf(tokenId)` / `creatorWithdrawnOf(tokenId)` / `creatorTotalAccrued()` / `creatorTotalWithdrawn()`（经 `cachedRead`）
- [x] 2.2 加 write：`withdrawCreator(tokenId)`——`useWrite`，成功后 `invalidateContractReads()`，返回遵循 `[tx]` 约定
- [x] 2.3 返回续包 `useStableApi`（含新增成员）

## 3. UI：创建者视角（manage-cards 详情）

- [x] 3.0 详情页现只用 `useScratchCard`/`useScratchCardNFT`——**先接线** `useScratchCardPrizePool`（取 5 reads + `withdrawCreator`），并把 3 个 creator read 并入现有 `refresh()`（连 overview 一起拉/失效），避免另起 effect 触发无限循环
- [x] 3.1 `manage-cards/detail/page.js` 加「我的分成」区块：`creatorAccruedOf/WithdrawnOf/PendingOf(tokenId)` 三值（`formatAmount(v, 18)` + `GLC`），Metric 风格
- [x] 3.2 「提取」按钮 → `withdrawCreator(tokenId)`；`pending==0` disabled；成功 toast（`{status,subTitle,message}`）+ 刷新（`if (tx)` 守门）。`withdrawCreator` 返回按 `[tx]` + `if(tx)` 处理（对齐 `SalesChannel.withdraw`，与同 hook 里 `claimPayout` 的 `[tx,status]` 刻意不同）
- [x] 3.3 仅当前账户是本卡创建者时渲染该区块——**复用页面已有的大小写不敏感 `isCreator`**（`card.creator.toLowerCase() === account.toLowerCase()`），勿用字面 `==`
- [x] 3.4 `data-testid`：`creator-accrued` / `creator-withdrawn` / `creator-pending`
- [x] 3.5（可选）`manage-cards/page.js` 列表：每卡「待提取」小字（`creatorPendingOf` + `chunkedAll` 有界并发）

## 4. UI：管理端总额（admin）

- [x] 4.1 **独立模块** `management/components/scratchcardEarningsAdmin.js`（新组件，自己的 Card 标题「创建者分成」），接线 `useScratchCardPrizePool` 取 `creatorTotalAccrued`/`creatorTotalWithdrawn`，展示两档累计入账 / 累计已提（`formatAmount(v, 18)`，只读，**无 outstanding 档**）；在 `management/scratchcard/page.js` 里渲染于暂停/停止卡查询卡片**上方**（`scratchcardAdmin.js` 保持原样不动）
- [x] 4.2 `data-testid`（`creator-total-accrued` / `creator-total-withdrawn`）供联调

## 5. i18n（7 语言）

- [x] 5.1 命名空间**定死 `ScratchCard.manage.earnings*`**（`ScratchCard.manage` 已存在，不新开 `ScratchCard.earnings`）：我的分成 / 累计入账 / 累计已提 / 待提取 / 提取按钮 / 提取成功 / 无可提取
- [x] 5.2 `Management.scratchcardAdmin.*`：创建者分成总览 / 累计入账 / 累计已提 / 当前滞留
- [x] 5.3 补齐 `messages/{en,zh-CN,zh-HK,ja,pt,fr,es}.json`——无空键

## 6. 单测

- [x] 6.1 `hooks/contracts/__tests__/ScratchCardPrizePool.test.jsx`：creator 系列 reads 返回 + `withdrawCreator` 调用/失效用例（沿用现有 mock 范式）
- [x] 6.2 若给含 JSX 的 `.js` 加 render 单测，先 `git mv .js→.jsx`（记忆 `interface-js-jsx-render-test-gotcha`）

## 7. e2e

- [x] 7.1 `e2e/onchain` helper 加 `readCreatorAccrued(tokenId)` / `readCreatorPending(tokenId)` / `readCreatorWithdrawn(tokenId)`（对 `ScratchCardPrizePoolContractAddress`），及读费率 `readScratchChannelRate()` / `readScratchSellRate()`（`channelBenefitRate`/`sellBenefitRate`）
- [x] 7.2 **买卡分润入账精确校验**（本次新增重点）：spec 内先发一张卡（`mintCardViem`，记 `price`/`quantity`），记买前 `creatorAccruedOf=A0`、`creatorPendingOf=P0`、`creator GLC=bal0`、`PrizePool GLC=pool0`；经 UI（buy-card）购买 `quantity` 张后 **精确断言**：
  - 期望净额 `net = A − floor(A*ch/1000) − floor(A*sell/1000)`，其中 `A = price * quantity * 10^18`（`getAmount`，GLC decimals=18），`ch`/`sell` 从合约读（与合约整数向下取整**同口径**，勿假设正好 90%）
  - `creatorAccruedOf(tokenId)` MUST == `A0 + net`（精确）
  - `creatorPendingOf(tokenId)` MUST == `P0 + net`（精确）
  - `creator GLC` MUST == `bal0`（**买卡不再 push、创建者余额不变**——本方案核心断言）
  - `PrizePool GLC` MUST == `pool0 + net`（净分成留存合约内）
  - （若买卡带 channelId，另断言渠道/金库对应增量；用 channelId=0 时 net 口径不变）
- [x] 7.3 **提取 1:1 守恒**（对标 `04-lottery-channel-withdraw`，接 7.2 之后）：详情页点「提取」→ 链上 `pending→0`、`withdrawn += (P0+net)`、`creator GLC += (P0+net)`、`PrizePool GLC -= (P0+net)`；显示 reload 后 `creator-pending` = `0 GLC`、`creator-withdrawn` = `formatUnits(withdrawn0+(P0+net), 18) GLC`；（可选）`management/scratchcard` 总额面板反映增量
- [x] 7.4 `pnpm e2e` 通过（跑前 `rm -rf .next`；anvil 在 `~/.foundry/bin`）

## 8. verify

- [x] 8.1 `pnpm test:run` 相关用例绿
- [x] 8.2 `pnpm build` 通过（先 `rm -rf .next`）
- [x] 8.3 本地联调：详情页提取到账、管理端总额正确、manage-cards 列表不回归

## 9. 评审门

- [x] 9.1 `openspec validate creator-earnings-withdraw-ui --strict`
- [x] 9.2 `/flow-review-spec` 方案 review → approved
- [x] 9.3 跨仓一致性 review（协调文档：hook 传参 / 事件签名 / 单位与合约两端一致）
- [x] 9.4 代码 review（`requesting-code-review`）
