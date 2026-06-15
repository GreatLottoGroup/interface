## Why

彩票合约已从「目标区块统一开奖」改造为「即开型 6+1 + Pyth Entropy V2 异步自助开奖」（`GuaranteePool`/`ExecutorReward`/`BlockInterval` 全删，`targetBlock`/`periods` 字段消失），并迁到 `EntropyConsumerBase`（`requestDraw`/`retryRequest`）+ 独立 PrizePool（soft-pay + debt）。彩票前端仍是旧的同步区块开奖 + `NEXT_PUBLIC_SERVER_URL` 服务端缓存，与新合约完全脱节。

C4（跨仓主题 `2026Q2-async-draw-frontend` 第四步）把 `/launch/lottery/*` 对齐新合约，复用 C1 通用异步开奖层，并去掉服务端缓存（全部直读链上）。依赖 C1（硬，已实现）+ C3（软，批量 view，已实现；未同步 ABI 期用枚举回退）。

## What Changes

- **三个合约 hook 重写**：`GreatLotto.js`（删 `draw/checkDraw/rollupCollection/get*Reward/get*Cost`；新增 `issueTicket[WithSign]`/`issueTicketAndDraw[WithSign](IssueParam, userRandom)`/`requestDraw(tokenId, userRandom)`/`claimDebt`/`quoteTicket`/`getEntropyFee`）、`GreatLottoNft.js`（删 `getTicketsByTargetNumber`；适配新 `Ticket`；接 C3 `tokenIdsOfOwner`/`getTicketsByOwner` 批量 view，回退枚举）、`PrizePool.js`（删 `getBlock*`；新增 `getNormalPoolBalance`/`getRollingPoolBalance`/`getTotalDebt`/`getDebt`/`investment*`/`claimPayout`/`pendingPayoutOf`）。
- **购票页 `/issue` 重写**：选号 + 倍数(1–100) + 渠道 + 支付币种(仅 USDT/USDC/GLC) + ☐立即开奖(默认勾)；删 `BlockNumberSelect/TotalShow/Periods`。
- **我的票 `/mine` 重写**：按 `drawState`(None/Requested/Drawn) 渲染 Request Draw / recoverable(手动揭示·重试) / Claim Debt / Claim Payout；接 C1 `useDrawWatcher`/`useDrawActions`/`DrawStateBadge`，`storagePrefix='lottery:pending:'`。
- **浏览页 `/explore` 重写**：池子换 `getNormalPoolBalance`/`getRollingPoolBalance`/`getTotalDebt` + Recent Draws(`getLogs(LottoDrawFulfilled)`)；ETH 轨道下架。
- **投资页 `/investment`**：仅稳定币 ERC4626 入口。
- **去服务端 + 删除清单**：删 `lottery/draw/*`、`hooks/targetBlock.js`、`management/components/rewardM.js`、`issue/components/{blockNumber,totalShow}.js` + `Periods`、`mine/components/wrapEthCoin.js`；`.env` 删 `NEXT_PUBLIC_SERVER_URL`；`globalVars.js` 收窄 `CoinList`、删 block/period 导出；`address.json` 删 ETH 轨道地址；layout 子导航去 `Draw`；i18n `lottery.*` 重写。
- **BREAKING（前端内部）**：彩票 hook/页面 API 大改；ABI 部署后从 GreatLottoCore 重新同步。

## Capabilities

### New Capabilities
- `lottery-instant-draw-ui`: 即开型彩票前端闭环（购票±立即开奖 / 自助开奖 + 手动揭示 + 重试 / 领债 + 兜底 / 池子与近期开奖浏览 / 稳定币投资），全部直读链上无服务端。

### Modified Capabilities
<!-- 本仓 openspec 无既有 capability spec -->

## Impact

- **改/删**：`src/app/launch/lottery/**`、`src/app/launch/hooks/contracts/{GreatLotto,GreatLottoNft,PrizePool}.js`、`hooks/targetBlock.js`(删)、`hooks/globalVars.js`、`launch/address.json`、`management/*`、`messages/*.json`、`.env*`。
- **复用**：C1 通用层（`useEntropyFee`/`useDrawWatcher`/`useDrawActions`/`pendingDraws`/`userRandom`/`drawReceipt`/`manualReveal`/`DrawStateBadge`）。
- **依赖**：C1（硬）、C3（软，ABI 同步后切批量 view）。
