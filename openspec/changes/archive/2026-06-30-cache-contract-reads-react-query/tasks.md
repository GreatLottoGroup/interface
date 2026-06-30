# Tasks: cache-contract-reads-react-query

## 1. 基础设施（不改任何读取，先打底）

- [x] 1.1 **确认不回退前置**：`layout.js` 的 `http(url,{batch:true})` transports 与 `transactionBar.js` 的 `watchChainId` effect 化保持不动（仅核对，不改）— 已 commit 在 8f8b24c，确认无回退
- [x] 1.2 新增 `src/app/launch/hooks/contracts/queryKeys.js`：导出 `readKey({ chainId, address, functionName, args })` 返回稳定数组，处理 bigint args 归一；附单测验证「同逻辑读取在不同调用点生成相等 key」「不同 args 产生不同 key」— `queryKeys.test.js` 10 tests 全过
- [x] 1.3 `layout.js` 的 `QueryClient` 加 `defaultOptions.queries`：`staleTime: 60_000`、`gcTime: 300_000`、`refetchOnWindowFocus: false`、`retry: 1`
- [x] 1.4 跑 `pnpm test:run` 确认基础设施无回归 — 364 tests 全绿

## 2. 试点：scratchcard/card（读最密、写最多）

- [x] 2.1 `hooks/contracts/ScratchCard.js`：全部展示读取经 `queryClient.fetchQuery`+`readKey`（D1 修订为统一 fetchQuery 形态）；`getEntropyFee` fresh（D6）；写方法成功后 `invalidateContractReads`（D2）；queryKey 经 1.2 工具；保留写方法
- [x] 2.2 `hooks/contracts/ScratchCardNFT.js`：全部读取经 `fetchQuery`+`readKey`（含 getNftSVG/getTicket 后处理保留）；pauseCard/unpauseCard/changeNFTSVGAddress 写后 invalidate；测试补 useChainId+rq 桩，16 tests 全过
- [x] 2.3 `hooks/permit.js`：name/version 经 `queryClient.fetchQuery`（弱时效，可命中缓存）；**`nonces` 强时效——`fetchQuery` 传 `staleTime: 0` fresh read（D6），不得复用旧缓存**。key 均经工具。测试断言：连续两次 permit，第二次 nonce 不命中第一次填充的旧值 ✓（permit.test.jsx 新增 D6 断言）
- [x] 2.4 写操作成功分支精准 invalidate（已在 ScratchCard.js hook 内 `invalidateContractReads`，页面保留 refresh() 协同重读）；**approve 后 allowance/balance re-read 走 fresh（D6）已收敛到 `coin.js`(`{fresh}` 参数) + `payCoin.js`(payExecute/increaseCoinAllowance 传 fresh)**；coin.test 新增真实「缓存命中 vs fresh 绕过」D6 实证，6 tests 全过
- [x] 2.5 `scratchcard/card/page.js`：页面 `refresh()` 经迁后的 `getCardOverview`（已入缓存）；写后 hook 内 invalidate + 页面 refresh 协同（保留 setState 展示模型，不删现有控制流——D1 统一 fetchQuery 形态下无需重写页面）
- [~] 2.6 本地实测（**需用户本地 + 钱包人工操作**）：返回上一页 / 切 tab / 切账户在 staleTime 内瞬时回显、无 loading 闪烁；校准 staleTime — 待用户起 `pnpm dev` 验证
- [x] 2.7 试点页测试重写为 queryKey-based mock（fetchQuery/invalidate 桩）+ 新增「写成功 → invalidate（D2）」「getEntropyFee fresh staleTime:0（D6）」断言；ScratchCard.test.jsx 28 tests 全过

## 3. 铺开：ScratchCard 其余页面

> **D1 修订后落地说明**：读取入缓存 + 写后 invalidate 统一在 **contract hook 层** 实现（`cachedRead`/`invalidateContractReads`）。页面调的就是这些 hook 的 getter，getter 已入缓存，故 3.1–3.4 的「页面列表读取」由对应 hook 改动**自动覆盖**，页面控制流无需改写（保留现有 useEffect→refresh→setState）。

- [x] 3.1 `scratchcard/buy-card` 列表读取（totalSupply/tokenByIndex/getCardOverviewBatch/getNftSVG）——由 `ScratchCard.js` + `ScratchCardNFT.js` hook 改动覆盖（全经 cachedRead）
- [x] 3.2 `scratchcard/manage-cards`（含 detail）creator 卡列表 + 写后 invalidate——由 `ScratchCardNFT.js`（listCreatorCardIds 等经 cachedRead）+ pause/unpause invalidate 覆盖
- [x] 3.3 `scratchcard/my-cards` owner 卡列表——由 `ScratchCardNFT.js` 覆盖；`watcher.reload()` 与 invalidate 独立衔接（watcher 走 localStorage，不受影响）
- [x] 3.4 `scratchcard/my-tickets` ticket 列表——由 `ScratchCardPrizePool.js` + `ScratchCardNFT.js` 覆盖
- [x] 3.5 `hooks/contracts/ScratchCardPrizePool.js`：读取经 cachedRead，claimPayout/setSellBenefitRate 写后 invalidate
- [x] 3.6 ScratchCardNFT 测试 mock 重写（16 tests）；本批 `pnpm test:run` 全绿

## 4. 铺开：lottery / vault / mine / management / channel

- [x] 4.1 `lottery/my-tickets`：由 `PrizePool.js`（pool/debt/pendingPayout 经 cachedRead）+ `GreatLotto.js`（claimDebt/requestDraw 写后 invalidate）+ `PrizePool.claimPayout` invalidate 覆盖
- [x] 4.2 `hooks/contracts/{PrizePool,GreatLotto,GreatLottoNft}.js`：读取经 cachedRead；GreatLotto `getEntropyFee` fresh（D6）；各写方法成功后 invalidate
- [x] 4.3 `vault` + `hooks/contracts/SalesVault.js`：read helper 经 fetchQuery；deposit/mint/redeem/adminMint 写后 invalidate
- [x] 4.4 `mine` + `hooks/coin.js`：getAllowance/getBalance/totalSupply 经 cachedRead；**`{fresh}` 参数区分展示用（吃 60s）vs 授权/花费决策用（staleTime:0，D6）**；payCoin.js 的 approve 后 re-read 传 fresh；coin.test 新增「缓存命中 vs fresh 绕过」实证断言
- [x] 4.5 `management` + `hooks/contracts/usePartnerRole.js`：读取经 cachedRead（PARTNER_CONTRACT_ROLE/hasRole 弱时效）；grant/revoke 写后 invalidate
- [x] 4.6 `channel` + `hooks/contracts/{SalesChannel,InvestmentPosition}.js`：read helper 经 fetchQuery；register/changeName/withdraw、changeSVGAddress 写后 invalidate
- [x] 4.7 各对应 `__tests__/*` mock 补 useChainId + react-query 桩（6 文件 54 tests）；本批 `pnpm test:run` 全绿

## 5. 流程 hook 接入缓存

- [x] 5.1 `hooks/useEntropyFee.js`：fee 读取改 `fetchQuery`（保留 10s 轮询调度），**fresh staleTime:0（D6，喂 draw value）**，key 经工具；测试加稳定 QUERY_CLIENT 桩，7 tests 全过
- [x] 5.2 `hooks/useDrawWatcher.js`：`entropyTimeout` 经 fetchQuery（弱时效，可缓存）；`readRequest(seq)` 经 fetchQuery **fresh staleTime:0**（5s 轮询实时状态不可吃缓存）；不改 watcher 状态机，helpers 9 tests 全过
- [x] 5.3 `hooks/useDrawActions.js`：喂 retry `value` 的 fee 预读改 `fetchQuery` **fresh staleTime:0（D6）**；测试加 react-query 桩 + D6 staleTime:0 断言，5 tests 全过
- [x] 5.4 流程读取经同一 `readKey` 入同一缓存（fresh 读仍写入 cache 供同 tick 去重）；coin.test 的「缓存命中 vs fresh 绕过」实证此机制

## 6. 收尾与验证

- [x] 6.1 全仓搜残留命令式展示读取：仅剩 `useDrawWatcher.js` 的 `readPythCallbackStatus`（独立导出纯函数，非 hook，无法持 queryClient；Pyth callbackStatus 是 drawn 判定的辅助二次确认，pending 实时性已由 fresh `readRequest` 驱动）—— 有意保留
- [x] 6.2 `pnpm test:run` 全绿（42 files / 373 tests）+ `pnpm lint` exit 0 无新增警告
- [x] 6.3 `pnpm e2e` 完整跑 **12/12 全过（1.3m）**；过程中抓到并修复一个真实回归：投资写在 PrizePool 但仓位列表读在 InvestmentPosition 合约 → 跨合约 invalidate 缺口（`invalidatePositionReads` 修复 + PrizePool.test 加 3 守护断言）
- [x] 6.4 `openspec validate cache-contract-reads-react-query --strict` 通过（早前验证；下方收尾再验一次）
- [x] 6.5 过代码 review：3 轮（含 1 轮全新上下文独立子代理）累计修 11 个真实问题——R1 修 payCoin 4-arg crash + 买后陈旧 + pause 跨合约失效；R2 扫跨合约失效缺口修 6 处（buy/draw/issue/claimDebt 跨合约 + entropy setter 漏 invalidate），失效模型升为「一次操作清 self+NFT+PrizePool 三兄弟前缀」；R3 独立复审确认核心失效逻辑正确完整+守护测试有效，再补 2 处 D6 spend-gate（investment/vault deposit 的 approve gate 加 fresh）。终验 test 374 / lint 净 / e2e 12/12。方案 review `/flow-review-spec` 早前已 approved。
