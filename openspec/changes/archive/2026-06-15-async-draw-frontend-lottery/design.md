## Context

彩票合约现状（C3 探查/实现后）：`issueTicket[WithSign]` / `issueTicketAndDraw[WithSign](IssueParam, bytes32 userRandom)` / `requestDraw(tokenId, bytes32 userRandom)` / `claimDebt` / `quoteTicket(NumberParam)` / `getEntropyFee()`；retry 走基类 `retryRequest`；NFT `DrawState{None,Requested,Drawn}` + `getTicket` + C3 新增 `tokenIdsOfOwner`/`getTicketsByOwner`；独立 PrizePool `getNormalPoolBalance`/`getRollingPoolBalance`/`getTotalDebt`/`getDebt`/`claimPayout`/`pendingPayoutOf`/`investment*`；事件 `LottoDrawRequested(tokenId,seq,requester 全 indexed)`/`LottoDrawFulfilled(...)`/`DebtClaimed`，及基类 `RequestFulfilled(seq,...)`。完整方案见 `interface/doc/website-async-draw-renovation-plan.md` §3/§3.8。

前端现状：旧区块开奖 + `targetBlock.js`(ServerUrl) + `/lottery/draw/*` 调度页 + ETH 轨道 + `management/rewardM`。

## Goals / Non-Goals

**Goals:** 三 hook 对齐真实 ABI；issue/mine/explore/investment 对齐即开型；复用 C1 通用层；去服务端全部直读链上；删除区块/ETH/开奖人历史包袱；全套测试绿。

**Non-Goals:** 不改合约（C3 已加 view）；不动 scratchcard（C2）；不重做 DAO/Channel 子页（接口语义未变）。

## Decisions

### D1：复用 C1 通用层，彩票只做注入 + 业务页
mine 用 `useDrawWatcher({contractAddress:GreatLotto, abi, storagePrefix:'lottery:pending:', requestFn:'getRequest', entropy...})` + `useDrawActions`（payout 指向彩票独立 PrizePool）。draw 持久化用通用 `drawReceipt`，eventName `'LottoDrawRequested'`。
- **理由**：合约与 scratchcard 同基类，C1 层即为此设计。

### D2：批量 view 软依赖 C3，不写双路径常驻
`GreatLottoNft.js` 优先 `getTicketsByOwner`；ABI 未含该 view 时回退枚举。C3 ABI 同步后删回退（收尾），不长期保留 if/else 双路径。
- **理由**：避免双路径腐化；C3 已实现，ABI 同步是部署期动作。

### D3：硬删服务端（无 fallback）
删 `targetBlock.js` + `NEXT_PUBLIC_SERVER_URL`；旧服务端函数按方案 §3.8 映射到 getLogs/multicall/合约 view/DrawStateBadge。
- **替代**：保留 fallback（被否：与决议 d 一致，硬删）。

### D4：支付币种收窄 + ETH 轨道下架
`globalVars.CoinList` 收窄 USDT/USDC/GLC；`address.json` 删 `payToken.DAI/WETH` 与 `GreatEth/InvestmentEth/GuaranteePool`；清理 `isEth` 三元分支与 `wrapEthCoin`。

### D5：deadline 常量保留
`hooks/deadline.js` 依赖 `globalVars.PerBlockTime` —— `PerBlockTime` 是通用区块时长（非彩票专属），**保留**；仅删彩票专属的 `IssueInterval/BlockPeriods/getBlockTime/ServerUrl`。
- **理由**：方案删除清单的「如仅 lottery 使用」限定；deadline 是全站通用。

## Risks / Trade-offs

- [大改面广易回归] → 分里程碑（hooks→issue→mine→explore→investment→删除→i18n）；每步跑全套 vitest。
- [`eth_getLogs` 区间限制] → Recent Draws 默认回看 5000 块可切档；事件全 indexed。
- [C3 ABI 未同步] → 枚举回退；同步后切 view（D2）。
- [i18n 缺键运行时抛错] → 改 `lottery.*` 时同步 7 locale，新增键全语言补齐。

## Migration Plan
1. 三 hook 重写（对齐 ABI）+ 删 targetBlock。
2. issue 页重写。3. mine 页接 C1 层。4. explore。5. investment 收窄。
6. 删除清单 + globalVars/address/.env + layout + management/rewardM。7. i18n `lottery.*` 重写。
- **回滚**：分里程碑提交；任一里程碑可独立回退。

## Open Questions
- Recent Draws 默认回看档位（5000）可按主网节点实测调整（不阻塞）。
