## 1. 合约 hook 重写（对齐真实 ABI）

- [x] 1.1 `GreatLotto.js`：删 `draw/checkDraw/rollupCollection/get*Reward/get*Cost`；新增 `issueTicket[WithSign]`/`issueTicketAndDraw[WithSign](IssueParam, userRandom)`(payable, value=fee)/`requestDraw(tokenId, userRandom)`(payable)/`claimDebt`/`quoteTicket`/`getEntropyFee`
- [x] 1.2 `GreatLottoNft.js`：删 `getTicketsByTargetNumber`；适配新 `Ticket`(drawState/sequenceNumber/drawNumber/normalAward/topBonusAmount)；接 C3 `tokenIdsOfOwner`/`getTicketsByOwner`(回退 `balanceOf+tokenOfOwnerByIndex+getTicket`)
- [x] 1.3 `PrizePool.js`：删 `getBlock*`；新增 `getNormalPoolBalance`/`getRollingPoolBalance`/`getTotalDebt`/`getDebt`/`claimPayout`/`pendingPayoutOf`/`investmentDeposit[WithSign]`/`investmentRedeem`

## 2. 去服务端 + 全局清理

- [x] 2.1 删 `hooks/targetBlock.js`；`.env*` 删 `NEXT_PUBLIC_SERVER_URL`
- [x] 2.2 `globalVars.js`：删 `ServerUrl/IssueInterval/BlockPeriods/getBlockTime`（保留 `PerBlockTime`，deadline 用）；`CoinList` 收窄到 **GLC + USDC**（用户决策：USDT/DAI + GLETH/WETH ETH 轨全清；`ScratchCardPayCoins → ['USDC']`；同时删 `GreatEthDecimals`/`InvestmentMinDepositAssetsByEth` 残留）
- [x] 2.3 `address.json`：删 `payToken.DAI/WETH`、`GreatEth/InvestmentEth/GuaranteePool` 地址键（payToken 收窄为 USDC；同步补 `ScratchCardPrizePoolContractAddress` 全链 + 填入各测试网/主网 Pyth entropy 地址；address.test.jsx 3 处过期断言已对齐）

## 3. 购票页 `/issue`

- [x] 3.1 删 `components/{blockNumber,totalShow}.js` + `multiple.js` 的 `Periods`
- [x] 3.2 重写 `issue.js`：选号+倍数+渠道+PayCoin(USDT/USDC/GLC)+☐立即开奖(默认勾)；接 `issueTicket`/`issueTicketAndDraw`(+userRandom+fee 估算+多付提示)

## 4. 我的票 `/mine`

- [x] 4.1 重写 `mine/components/tickets.js`：按 drawState 渲染 Request Draw / recoverable(手动揭示·重试互斥+二次确认) / Claim Debt / Claim Payout
- [x] 4.2 接 C1 `useDrawWatcher`/`useDrawActions`/`useEntropyFee`/`DrawStateBadge`，`storagePrefix='lottery:pending:'`，draw 持久化含 userRandom+entropyProvider（eventName='LottoDrawRequested'）
- [x] 4.3 删 `mine/components/wrapEthCoin.js`；`myCoinBase.js` 去 ETH/GLETH 字段

## 5. 浏览 `/explore` + 投资 `/investment`

- [x] 5.1 `explore`：池子换 normal/rolling/totalDebt + Recent Draws(`getLogs(LottoDrawFulfilled)`，回看 5000)；删 ETH 轨道
- [x] 5.2 `investment`：仅稳定币 ERC4626 入口；删 ETH 投资子组件

## 6. 删除子树 / 导航 / management

- [x] 6.1 删 `lottery/draw/*`；`lottery/layout.js` 子导航去 `Draw`
- [x] 6.2 删 `management/components/rewardM.js`；`management/page.js` 摘 `RewardManagement`

## 7. i18n

- [ ] 7.1 `messages/*.json`(7 语言)：`lottery.draw.*` 重写、`lottery.issue.*` 删 periods/targetBlock 键、`management.reward.*` 删；新增即开/恢复文案全语言补齐 — **暂缓（用户决策），移交协调文档「待办（部署期/收尾）」**

## 8. 测试与验收

- [x] 8.1 hook 单测：`issueTicketAndDraw` value 拼装、`requestDraw`/`retryRequest` 含 userRandom、`claimDebt`/`claimPayout`、池子读数
- [x] 8.2 组件测：PayCoin 不暴露 DAI/WETH/GLETH（`payCoin.test.jsx`，断言 `getCoinListByIsEth(false, CoinList)` 仅 GLC+USDC、`(true)→[]`）。**issue 立即开奖分支 / mine 按 drawState 渲染的「组件渲染」测试暂缓** — 需 import JSX-in-`.js` 组件，当前 vitest 配置无法转换（强行改 esbuild loader 会级联打到 `.tsx`/`.jsx`，属应单独审慎决定的工作区级测试配置变更）；其底层合约调用拼装已由 `GreatLotto.test.jsx` 覆盖。移交协调文档「待办」。
- [x] 8.3 全站 `grep` 无 `ServerUrl`/`targetBlock`/`getTicketsByTargetNumber`/ETH 轨道残留
- [x] 8.4 `pnpm test:run` 全套绿
- [x] 8.5 `npx openspec validate async-draw-frontend-lottery --strict`
