# 整体网站 · 异步开奖改造方案

> **版本**：v1 · 2026-06-14
> **状态**：设计已评审通过（六段逐段确认），待拆解为 OpenSpec changes
> **取代**：本文档 **supersede** 以下两份旧文档（其前提已与现合约脱节，详见 §0）：
> - ~~`doc/instant-lotto-frontend-plan.md`~~（v1.1，假设彩票合约去掉了 `userRandomNumber` —— 与现合约不符）
> - ~~`doc/manual-reveal-recovery-flow.md`~~（draft，按旧 ScratchCard `retryDraw` 写，开奖逻辑已抽象进 `EntropyConsumerBase`）
>
> **关联合约（现状，已部署/已改完）**：
> - 开奖抽象基类：[infrastructure/contracts/base/EntropyConsumerBase.sol](../../infrastructure/contracts/base/EntropyConsumerBase.sol)
> - 彩票：[GreatLottoCore/contracts/{GreatLotto,GreatLottoNFT,PrizePool}.sol](../../GreatLottoCore/contracts/)
> - 刮刮卡：[ScratchCard/contracts/{ScratchCard,ScratchCardNFT,PrizePool}.sol](../../ScratchCard/contracts/)
>
> **参照实现**：已跑通异步开奖的 [src/app/launch/scratchcard/](../src/app/launch/scratchcard/)（但其恢复路径已与新合约脱节，见 §0 / §2）

---

## 0. 背景与关键发现

三个合约仓（infrastructure / GreatLottoCore / ScratchCard）均已改完，开奖逻辑被统一抽象进 `EntropyConsumerBase`（异步两阶段：`requestRandomness` → Pyth 回调 `entropyCallback`；推进手段为 `retryRequest`；付奖兜底为 `claimPayout`）。本轮前端工作据此对齐。

探查现状后，两份旧前端文档的核心前提**都已失效**：

1. **`userRandomNumber` 回归且为必填。** 旧彩票前端方案假设合约去掉了 `userRandomNumber`，但 [`EntropyConsumerBase._requestRandomness`](../../infrastructure/contracts/base/EntropyConsumerBase.sol#L55) 强制 `userRandomNumber != bytes32(0)`，彩票真实入口是 `requestDraw(tokenId, bytes32 userRandomNumber)` / `issueTicketAndDraw(IssueParam, bytes32 userRandomNumber)`，retry 走 `retryRequest(oldSeq, newUserRandomNumber, deadline)`。→ CSPRNG `userRandom.js` **必需**，不删。
2. **无 per-call `gasLimit`。** `requestDraw` 不带 gasLimit，`callbackGasLimit` 是基类全局 admin 态；`getEntropyFee()` 无参。
3. **§6 便捷 view 当时并未落地。** 彩票 NFT 是裸 `ERC721Enumerable`，无 `tokenIdsOfOwner` / `getTicketOverview`。本轮按"可补少量 read-only view"补一个批量枚举 view（§5）。
4. **退款已被重试取代，且 ScratchCard *前端* 现已与自身合约脱节。** ScratchCard 合约走 `retryRequest` + `claimPayout`，但 ScratchCard 前端 hook 仍调 `claimTimedOutDraw(seq)` / `claimFailedDraw(seq)`（合约已删的函数）。→ scratchcard 前端必须再对齐（§2）。
5. **手动揭示（`revealWithCallback`）两端都还没实现** —— 仅停留在提案 doc。本轮一并做（§4）。

**结论**：合约层已经把两个产品收敛到同一套 `EntropyConsumerBase` 语义，前端就该只有**一套通用异步开奖层 + 两个薄消费端**。采用**路线 A（地基优先）**：先建通用层 → 先迁 scratchcard 验证 → 再建彩票。

---

## 1. 通用异步开奖层（地基）

位置 `src/app/launch/{hooks,lib,components}/`，与产品无关，scratchcard 与 lottery 共享。

### 1.1 新状态机（替代旧退款模型）

合约侧只剩三态推进，前端状态机必须对齐：

```
                 requestDraw / issueTicketAndDraw
   (None) ───────────────────────────────────────────▶ (requested)
                                                            │
              ┌─────────────────────────────────────────────┤
   Pyth 回调成功                              超时 或 回调失败(CALLBACK_FAILED)
              │                                             │
              ▼                                             ▼
          (drawn)                                  (recoverable)
                                                            │
                                          ┌─────────────────┴─────────────────┐
                                   ① 手动揭示(免新 fee)              ② retryRequest(付新 fee)
                                   revealWithCallback                 旧 seq 作废 → 新 seq
                                          │                                  │
                                  成功 → (drawn)                      回到 (requested)
                                  失败 → 仍 (recoverable)
```

`useDrawWatcher` 暴露的状态枚举收敛为：`requested` / `recoverable`（细分 `timed-out` 与 `callback-failed`，处置相同：先劝手动揭示、后 retry）/ `drawn` / `unknown`（轮询竞态窗口）。**彻底删除** `failed-claimable` / `timed-out-claimable` / `*-claimed` 旧退款态。

### 1.2 模块清单与签名

| 模块 | 路径 | 处置 | 关键签名 |
|---|---|---|---|
| `useEntropyFee` | `hooks/useEntropyFee.js` | 抽离+参数化 | `useEntropyFee({ contractAddress, abi, feeFn='entropyFee', refreshMs, enabled })` → `{ fee, withBuffer, error, loading, refresh }`（无参 `entropyFee()`） |
| `useDrawWatcher` | `hooks/useDrawWatcher.js` | 抽离+对齐新态 | `useDrawWatcher({ contractAddress, abi, entropyAddress, entropyProvider, eventNames, storagePrefix, pollMs })` → `{ watched, addPending, forget, reload }` |
| `pendingDraws` | `lib/pendingDraws.js` | 抽离+参数化 prefix | entry 保留 `userRandomNumber`（必填）+ 新增 `entropyProvider`（请求时快照，供 §4）；prefix `scratchcard:pending:` / `lottery:pending:` |
| `userRandom` | `lib/userRandom.js` | 抽离（**保留**） | `generateUserRandomNumber()` / `isValidUserRandomNumber()` |
| `drawReceipt` | `lib/drawReceipt.js` | 抽离+事件名参数化 | `decodeRequestedEvent({ config, txHash, eventName })` / `persistPendingFromReceipt(...)` |
| `manualReveal` | `lib/manualReveal.js` | **新增** | `fetchRevelation({ pythChainId, seq, provider })` / `simulateReveal(...)` / `buildRevealCall(...)`（§4） |
| `useDrawActions` | `hooks/useDrawActions.js` | **新增（薄封装）** | 把 `requestDraw / retryRequest / 手动揭示 / claimPayout` 统一成产品无关写操作钩子，两端注入合约地址+abi+fn 名映射 |
| `DrawStateBadge` | `components/DrawStateBadge.js` | **新增** | 渲染 `requested / recoverable / drawn` chip |

### 1.3 retry 调用对齐

旧前端假设的 `retryDraw(tokenId, gasLimit)` **不存在**。真实入口是基类的：

```solidity
retryRequest(uint64 oldSequenceNumber, bytes32 newUserRandomNumber, uint256 deadline)
    external payable returns (uint64 newSequenceNumber)
```

放行条件：`超时(requestedAt + entropyTimeout)` 或 `Pyth callbackStatus == CALLBACK_FAILED`；需**重新生成 userRandom**、带 `deadline`、**重付一笔 entropy fee**（旧 fee 不退）。`useDrawWatcher` 用 `block.timestamp ≥ requestedAt + entropyTimeout` 算超时态，对未超时的再查一次 `entropy.getRequestV2(provider, seq).callbackStatus`。

### 1.4 兼容策略（两步走，避免一次性砸坏 scratchcard）

1. 公共模块先建好并单测通过；
2. scratchcard 旧路径文件改为 `export * from '@/lib/...'` 薄封装 → scratchcard UI 改调新写操作（同时修复对已删合约函数的调用）；
3. 第二阶段（收尾 M9）物理删除薄封装。

---

## 2. ScratchCard 前端再对齐

### 2.1 恢复路径：退款 → 重试（核心修复）

- **删除** 对 `claimTimedOutDraw(seq)` / `claimFailedDraw(seq)` 的调用（合约已随 `replace-refund-with-retry` 移除）。`scratchcard/mine` 的 `PendingTab` 与 `useDrawWatcher` 的 `failed-claimable` / `timed-out-claimable` / `*-claimed` 分支全删。
- **改为** §1 新状态机：`recoverable` 态下两个互斥按钮——「手动揭示（免新 fee）」+「重新抽奖 `retryRequest(oldSeq, newUserRandom, deadline)`」。
- `draw(tokenId, qty, userRandomNumber, deadline)` / `buyAndDraw(buyParam, userRandomNumber)` 入口签名未变（scratchcard 一直在传 userRandom），保留。

### 2.2 资金接口迁到独立 PrizePool

奖池已从 `ScratchCard is PrizePool` 分离为独立部署的 PrizePool（`separate-prizepool-contract`）。三处改指向：

- **付奖兜底**：`claimPayout()` / `pendingPayoutOf(user)` 调**独立 PrizePool 地址**，去掉 `isEth`（单一币种 GLC）。
- **approve / permit spender**：用户购卡/发行授权对象（spender）改为 **PrizePool 地址**（非 ScratchCard）。
- `getPrizePool(tokenId)` 等读在 PrizePool 合约；ScratchCard 的 `getCardOverview` 内部已跨合约读取，前端读 overview 不变。

> ⚠️ **前置检查**：核对 interface `address.json` 是否已有 `ScratchCardPrizePoolContractAddress` 及对应 `ScratchCardPrizePool.json` ABI（探查发现 ABI 存在，但 address.json 桶里未见该地址）。

### 2.3 采纳通用层 + 手动揭示 UI

- `scratchcard/hooks/{useDrawWatcher,useEntropyFee}.js`、`scratchcard/lib/{pendingDraws,drawReceipt,userRandom}.js` 改为 re-export `@/hooks/*` `@/lib/*` 薄封装。
- `pendingDraws` entry 已含 `userRandomNumber`，手动揭示直接复用。
- `PendingDrawList` / `DrawProgress` 接入 `DrawStateBadge` + 互斥恢复按钮。

### 2.4 验收

scratchcard 现有 lib 单测抽离后继续全绿；新增 `retryRequest` 拼装与「手动揭示↔retry 互斥」接入测试。**scratchcard 是通用层第一个验证消费端**——它跑通即证明层对齐了 `EntropyConsumerBase`。

---

## 3. 彩票前端改造（`/launch/lottery`）

从「目标区块统一开奖」转为「即开型 + 异步自助开奖」。

### 3.1 合约调用面（按真实接口）

| 操作 | 真实签名 | 说明 |
|---|---|---|
| 仅购买 | `issueTicket(IssueParam)` / `issueTicketWithSign(IssueParam, v,r,s)` | `msg.value=0`，稳定币走 ERC20/permit |
| 购买并开奖 | `issueTicketAndDraw(IssueParam, bytes32 userRandom)` / `...WithSign(...)` payable → `(tokenId, seq)` | `msg.value=entropyFee`，多付自动退 |
| 已购票开奖 | `requestDraw(tokenId, bytes32 userRandom)` payable → `seq` | **无 gasLimit** |
| 重试 | 基类 `retryRequest(oldSeq, newUserRandom, deadline)` payable | 同通用层 |
| 领债 | `claimDebt(tokenId)` → `(paid, remaining)` | 奖池不足时欠款 |
| 领兜底 | `claimPayout()`（PrizePool soft-pay 兜底） | 与 debt 是两条独立欠款线 |
| fee | `getEntropyFee()` 无参 → uint128 | |
| 报价 | `quoteTicket(NumberParam)` pure → `(count, price)` | 去掉 periods |

`IssueParam = { numbers: uint8[][3][], multiple: uint8, token, channelId, deadline }`（无 targetBlock/periods/interval）。

`DrawState { None, Requested, Drawn }`；`Ticket` 关键字段：`drawState / sequenceNumber / requestBlockNumber / drawNumber[7] / normalAward / topBonusMultiples / topBonusAmount`。

### 3.2 购票页 `/issue`（三步表单）

```
STEP 01 选号    BallSelect + BallGroup（不变）
STEP 02 倍数    Multiple(1–100)；删 Periods/BlockNumberSelect/TotalShow
STEP 03 支付    PayCoin(仅 USDT/USDC/GLC) + Channel + ☐立即开奖(默认勾)
               勾选→issueTicketAndDraw(+userRandom,+fee)；未勾→issueTicket
               展示预估 Pyth fee + 「多付自动退还」提示
```

### 3.3 我的票 `/mine`（开奖入口并入，删除独立 `/draw`）

每张票按 `drawState` 渲染（复用 `useDrawWatcher` + `DrawStateBadge`）：

| drawState | 主操作 | 次/只读 |
|---|---|---|
| `None` | **Request Draw**（`requestDraw(tokenId, userRandom)` + fee） | 显示 fee 估算 |
| `Requested` | 「等待 Pyth 回调…」 | 超时/失败 → recoverable：手动揭示 / 重试（互斥） |
| `Drawn` + debt>0 | **Claim Debt** | 展示 drawNumber / normalAward / topBonusAmount + 已付/未付 |
| `Drawn` + debt=0 | （只读）票面结果 | pendingPayout>0 时另显 **Claim Payout** |

`pendingDraws` 用 `storagePrefix='lottery:pending:'`，请求成功即写 entry（含 `userRandomNumber` + `entropyProvider`），回调后清。

### 3.4 浏览页 `/explore`

奖池卡换成 `getNormalPoolBalance()` / `getRollingPoolBalance()` / `getTotalDebt()`（仅稳定币轨道，ETH 全下架）。新增 "Recent Draws"：`getLogs(LottoDrawFulfilled)` 默认回看 5_000 块，超出提示切档/归档节点（`tokenId`/`sequenceNumber`/`winner` 均 indexed）。

### 3.5 投资页 `/investment`

ERC4626 金库：`investmentDeposit` / `investmentDepositWithSign` / `investmentRedeem`（份额对应 rollingPool；normalPool 不可赎回）。**移除 ETH 投资入口**，仅稳定币。

### 3.6 删除清单

- 整树：`lottery/draw/*`、`hooks/targetBlock.js`、`management/components/rewardM.js`
- 文件/组件：`issue/components/{blockNumber,totalShow}.js`、`multiple.js` 里的 `Periods`、`mine/components/wrapEthCoin.js`
- 配置：`.env` 删 `NEXT_PUBLIC_SERVER_URL`；`globalVars.js` 删 `ServerUrl/IssueInterval/BlockPeriods/PerBlockTime`、`CoinList` 收窄到 `USDT/USDC/GLC`；`address.json` 删 `payToken.DAI/WETH`、`GreatEth/InvestmentEth/GuaranteePool` 地址；`management/page.js` 摘 `RewardManagement`
- layout 子导航去 `Draw`，保留 `Issue/Explore/Mine/Investment`
- i18n：`lottery.draw.*` 重写、`lottery.issue.*` 删 periods/targetBlock 键、`management.reward.*` 删

### 3.7 合约 hook 重写

`GreatLotto.js` / `GreatLottoNft.js` / `PrizePool.js` 三个 hook 按上表对齐新 ABI（删 `draw/checkDraw/rollupCollection/get*Reward/get*Cost`、`getBlock*`、`getTicketsByTargetNumber` 等旧函数）。部署后从 GreatLottoCore artifacts 重新同步三个 ABI json。

### 3.8 去服务端缓存：所有请求直读链上（无 fallback）

**原则**：彩票前端**不再依赖任何服务端**。所有数据来源收敛为「合约 view + viem `getLogs` + viem `multicall`」，**硬删** `NEXT_PUBLIC_SERVER_URL` 与 `hooks/targetBlock.js`，**不保留任何服务端 fallback 分支**（与 scratchcard 现状一致——scratchcard 本就纯链上 + localStorage，无服务端）。

`targetBlock.js` 原有能力按下表逐一迁到链上：

| 旧服务端函数 | 新去处（纯链上） |
|---|---|
| `getBlockListFromServer` / `getBlockListByStatusFromServer` / `searchBlockFromServer` / `getBlockListByNumbersFromServer` | **整体移除**（区块/统一开奖概念已不存在） |
| `getTicketsByOwnerFromServer(owner, page, size)` | C3 的 `getTicketsByOwner(owner, offset, limit)` view；C3 未就绪期回退 `balanceOf + tokenOfOwnerByIndex` 枚举 |
| `getTicketsByTokensFromServer(tokens[])` | 合约 `getTicket(tokenId)`，viem `multicall` 批量 |
| "最近开奖"列表 | viem `getLogs(LottoDrawFulfilled)`（§3.4，默认回看 5_000 块，可切档） |
| `listStatus` / `getStatusEl` | 按 `drawState` 维度的 `DrawStateBadge`（§1.2 通用组件） |

**派生影响**：

- 不引入任何新的服务端/索引器依赖；静态导出（`output: 'export'`）下所有动态行为在客户端 + 链上完成。
- RPC 压力对策见 §6.4（`getLogs` 回看分档、`multicall` 批量、C3 批量 view）。
- `.env.example` 同步删除 `NEXT_PUBLIC_SERVER_URL`；全站 `grep` 确认无 `ServerUrl` / `fetch(.*Server` 遗留（收尾 M8 验收项）。

> 注：本条仅约束**彩票**前端去服务端；scratchcard 端无服务端依赖，无需改动。

---

## 4. 手动揭示恢复流程（通用，两端共享）

合约**零改动**——`EntropyConsumerBase.entropyCallback` 只校验 `msg.sender == address(entropy)`，keeper 与手动 reveal 触发都通过；且 `if (!req.exists) return` 天然幂等。纯前端通道，落 `lib/manualReveal.js`。

### 4.1 原理与收益

`recoverable` 态下绝大多数失败根因是回调 OOG（keeper gas 预算固定，默认 500_000）。用户用一笔普通 gas 的 tx 调 Pyth `revealWithCallback`，复用原请求 `randomNumber`、自定义更高 gas（1M~2M），即可推进开奖——**无需重付 entropy fee**。retry 只作兜底。

### 4.2 标准恢复流程

```
recoverable
  ① fetchRevelation: GET https://fortuna.dourolabs.app/v1/chains/{pythChainId}/revelations/{seq}
       → providerContribution (hex bytes32)
  ② simulateReveal: eth_call 模拟 revealWithCallback，OOG 则提高 gas 直到通过，×1.5 提交
  ③ revealWithCallback(provider, oldSeq, userContribution, providerContribution)
       ├─ ✅ 成功 → DrawFulfilled 触发，落地，forget(seq)
       └─ ❌ revert
            ├─ OOG → 继续加 gas 重试 ②
            ├─ 确定性业务 revert → retry 也救不回，提示链下个例
            └─ provider 失活 / fortuna 无 contribution → ④
  ④ 兜底 retryRequest(oldSeq, newUserRandom, deadline) 付新 fee
```

### 4.3 关键边界

1. **顺序敏感 + 互斥**：必须**先手动揭示再 retry**。一旦调 `retryRequest`，`_request[oldSeq]` 被 delete，再对 oldSeq 揭示会被回调静默吞掉（白付 gas + randomNumber 作废）。两按钮做成单选互斥，点 retry 前弹「已尝试手动揭示？」二次确认。
2. **userContribution 持久化**：即原始 `userRandomNumber`，已在 `pendingDraws` entry（请求时即写）。丢失则只能 retry。
3. **provider 按 oldSeq 绑定**：owner 若调过 `setEntropyProvider`，老 in-flight seq 仍用**请求时的 provider** 揭示；fortuna 按 entry 里快照的 `entropyProvider` 查，而非当前 provider。
4. **pythChainId ≠ EVM chainId**：用 Pyth chainlist 字符串 ID 映射表（`lib/manualReveal.js` 常量）。
5. **gas 估算**：先模拟取 gas，×1.5 提交；模拟报 OOG 再往上加。

### 4.4 UI 与文案

`recoverable` 卡片两按钮：主「手动揭示（仅花 gas）」/ 次「重新抽奖（付新 fee）」。文案明示：手动揭示可能失败（确定性 revert / provider 失活），失败后再走重试；票本金/卡价/奖金占用永不退，仅多付的 entropy fee 自动退。

### 4.5 测试

- `manualReveal.js` 单测：fortuna 响应解析、pythChainId 映射、gas 升档、provider 按 seq 取值。
- 接入测：互斥按钮状态、retry 二次确认、揭示成功后 `forget(seq)`。
- anvil 集成：MockEntropy 模拟 OOG 回调失败 → 手动揭示成功推进。

---

## 5. 少量合约 view 增强（GreatLottoCore）

唯一值得加的是**彩票票据批量枚举 view**，把「我的票」RPC 扇出从 `1 + 2N` 压到 1~2 次。

### 5.1 加 view（read-only，低风险）

```solidity
// GreatLottoNFT 或 GreatLotto 上择一暴露
function tokenIdsOfOwner(address owner, uint256 offset, uint256 limit)
    external view returns (uint256[] memory);              // limit ≤ 32

function getTicketsByOwner(address owner, uint256 offset, uint256 limit)
    external view returns (Ticket[] memory);               // 批量票面，limit ≤ 32
```

命名沿用 scratchcard M2 的 `tokenOfCreatorByIndex / getCardOverviewBatch` 风格，`limit ≤ 32` 防 gas 超限。**优化项不是阻塞项**：view 未就绪期前端用 `balanceOf + tokenOfOwnerByIndex + getTicket` 枚举回退，view 落地即切，**不写双路径常驻代码**。

### 5.2 明确不加

- **entropy 地址/provider**：`EntropyConsumerBase` 已暴露 `entropy`（public immutable）+ `entropyProvider`（public）+ `entropyFee()` + `getRequest(seq)`，两端白拿。
- **debt/pool 聚合**：`getDebt(tokenId)` / `getTotalDebt()` / `getNormalPoolBalance()` / `getRollingPoolBalance()` 已齐。
- scratchcard `getCardOverviewBatch` 已有，不动。

### 5.3 跨仓影响

属 GreatLottoCore 合约变更 → 跨仓流程（独立 worktree + `/flow-review-spec` + `/security-review`，纯 read-only view 安全面小）；部署后重新同步 `GreatLotto.json` / `GreatLottoNFT.json` 到 interface。

---

## 6. 拆解 · 里程碑 · 测试 · 风险

### 6.1 OpenSpec changes（跨仓，协调主题 `2026Q2-async-draw-frontend`）

| # | change-id | 仓 | 内容 | 依赖 |
|---|---|---|---|---|
| C1 | `frontend-async-draw-shared-layer` | interface | 通用层抽离 + 新状态机 + `manualReveal` lib + `useDrawActions` + `DrawStateBadge`；两步走兼容 | — |
| C2 | `realign-scratchcard-frontend` | interface | scratchcard 迁通用层、退款→重试、资金迁独立 PrizePool、手动揭示 UI | C1 |
| C3 | `lottery-batch-ticket-views` | GreatLottoCore | 加 `tokenIdsOfOwner` / `getTicketsByOwner` view | — |
| C4 | `lottery-frontend-renovation` | interface | 彩票 issue/mine/explore/investment 重写 + 删除清单 + 三 hook 重写 + 接 C3 view | C1（硬）, C3（软） |

协调文档落 `.claude-workspace/coordination/2026Q2-async-draw-frontend.md`；每仓各开 git worktree。

### 6.2 里程碑顺序

```
C1 (M0 抽离 → M1 manualReveal+状态机)
   ├─▶ C2 (M2 scratchcard 再对齐 —— 第一个验证消费端)
   └─▶ C4 (M4 hook 重写 → M5 issue → M6 mine+恢复 → M7 explore+investment → M8 删除/清理/i18n)
C3 (合约 view，与 C1/C2 并行，早部署)
收尾：M9 物理删除薄封装
```

C1 先行；C2 与 C3 在 C1 后并行；C4 在 C1 后启动、C3 就绪即切 view。

### 6.3 测试

- **单测 (vitest)**：通用 lib（`pendingDraws`/`drawReceipt`/`userRandom`/`manualReveal`）；`useDrawWatcher` 新状态机分类；hook 写操作拼装（`value=entropyFee`、retry 签名、claimDebt/claimPayout）。
- **组件**：issue「立即开奖」开关分支、mine 按 drawState 渲染、手动揭示↔retry 互斥+二次确认、PayCoin 不再暴露 DAI/WETH/GLETH。
- **anvil 集成**：MockEntropy 模拟 OOG 回调失败 → 手动揭示推进 → 再造 retry 窗口 → 造 debt 路径断言 Claim Debt；与 scratchcard fixture 端口/合约名不冲突。
- **手动 e2e**：Base Sepolia + Arbitrum Sepolia 真实 Pyth 回调；钱包切换 pendingDraws 分桶隔离。

### 6.4 风险与对策

| 风险 | 对策 |
|---|---|
| 抽离破坏 scratchcard 主线 | 两步走：公共模块先单测通过 → scratchcard 旧路径 re-export → 最后物理删；C2 全程跑 scratchcard 单测 |
| `eth_getLogs` 区间限制 | Recent Draws 默认回看 5_000 块，可切档；关键字段全 indexed |
| address.json / ABI 漂移 | 前置核对 `ScratchCardPrizePool` 地址+ABI；各 change 部署后强制重新同步 ABI |
| fortuna 不可用 / pythChainId 错配 | 映射表集中常量；fortuna 失败自动提示降级到 retry |
| userRandom 跨设备丢失 | 丢失则只能 retry（手动揭示需 userContribution）；UI 明示，备份留后续 |
| NFT 转移状态错位 | pendingDraws 按 `(chainId, address)` 分桶；链上状态变即 `forget`；mine 页加注脚 |
| 加 view 的跨仓打穿 | 纯 read-only view，过 `/flow-review-spec` + `/security-review`；前端不写双路径 |

---

## 附录 A：合约调用面速查（现状，已验证）

### A.1 GreatLotto（彩票主入口）

```
issueTicket(IssueParam) → tokenId
issueTicketWithSign(IssueParam, v,r,s) → tokenId
issueTicketAndDraw(IssueParam, bytes32 userRandom) payable → (tokenId, seq)
issueTicketAndDrawWithSign(IssueParam, v,r,s, bytes32 userRandom) payable → (tokenId, seq)
requestDraw(uint256 tokenId, bytes32 userRandom) payable → seq
claimDebt(uint256 tokenId) → (paid, remaining)
quoteTicket(NumberParam) pure → (count, price)
getEntropyFee() view → uint128
// 继承自 EntropyConsumerBase：
retryRequest(uint64 oldSeq, bytes32 newUserRandom, uint256 deadline) payable → newSeq
entropyFee() view → uint256        getRequest(uint64 seq) view → Request
entropy() / entropyProvider() / callbackGasLimit() / entropyTimeout()  // public getter
事件：LottoTicketMinted(payer*, tokenId*, amount, netAmount, drawRequested)
      LottoDrawRequested(tokenId*, sequenceNumber*, requester*)
      LottoDrawFulfilled(tokenId*, sequenceNumber*, winner*, drawNumber[7], normalAward,
                         normalAwardPaid, normalAwardDebt, topBonusMultiples, topBonusAmount)
      DebtClaimed(tokenId*, claimer*, paid, remaining)
错误：GreatLottoNotTokenOwner / GreatLottoInvalidDrawState
```

### A.2 GreatLottoNFT（ERC721Enumerable 票）

```
getTicket(tokenId) → Ticket          getDrawState(tokenId) → DrawState{None,Requested,Drawn}
getSequenceNumber(tokenId) → uint64  getRequestBlockNumber(tokenId) → uint64
balanceOf(owner) / tokenOfOwnerByIndex(owner,i) / totalSupply()  // ERC721Enumerable
// 本轮拟加：tokenIdsOfOwner(owner,offset,limit) / getTicketsByOwner(owner,offset,limit)
```

### A.3 PrizePool（彩票）

```
getNormalPoolBalance() → uint256     getRollingPoolBalance() → uint256
getTotalDebt() → uint256             getDebt(tokenId) → uint256
investmentDeposit(token, amount, deadline) / investmentDepositWithSign(...) / investmentRedeem(shares, token, deadline)
claimPayout() / pendingPayoutOf(user)   // 继承 PrizePoolBase，soft-pay 兜底
事件：DebtRecorded(tokenId*, winnerAtFulfill*, amount) / InvestmentDeposited / InvestmentWithdrawn
错误：PrizePoolNoDebt / PrizePoolInsufficientRolling / PrizePoolInvariantViolated
```

### A.4 EntropyConsumerBase.Request 结构

```solidity
struct Request { uint256 tokenId; address requester; uint64 requestedAt;
                 uint32 itemCount; uint128 paidFee; bool exists; }
```

> 来源：本方案基于 2026-06-14 探查的合约现状。GreatLottoCore 相关 OpenSpec 归档：`2026-05-28-instant-lotto-redesign` / `…-drop-eth-investment-and-prizepool-track` / `…-delegate-entropy-to-base` / `…-migrate-to-prize-pool-base` / `2026-06-10-prizepool-softpay-core` / `2026-06-14-decouple-nft-from-prizepool`。
