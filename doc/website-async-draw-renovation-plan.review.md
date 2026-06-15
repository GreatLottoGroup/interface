# 方案 Review：整体网站 · 异步开奖改造方案

status: approved
date: 2026-06-14
reviewer: independent 方案 review (claims verified against actual source, not the doc's self-description)
artifact: [website-async-draw-renovation-plan.md](./website-async-draw-renovation-plan.md)
companion: [.claude-workspace/coordination/2026Q2-async-draw-frontend.md](../../.claude-workspace/coordination/2026Q2-async-draw-frontend.md)

## 结论

**approved.** 六维全 PASS。方案对合约现状的探查准确（逐条核对真源），跨仓拆解干净（C1–C4 各一件事），breaking/资金风险识别诚实，最危险的「手动揭示 vs retry 顺序」hazard 处理正确。无 D2/D5 级别问题。下方「建议（非阻塞）」是可在 OpenSpec 拆解阶段顺手收紧的小项，不影响通过。

## 六维打分

| 维度 | 结论 | 证据 |
|---|---|---|
| **D1 Scope** | PASS | C1（通用层）/C2（scratchcard 再对齐）/C3（Core read-only view）/C4（彩票改造+去服务端）各自单一关注点，依赖明确（plan §6.1 表；coordination L11-18）。C1 是 C2/C4 硬前置、C3 是 C4 软依赖——拆分粒度合理，无 sprawling 单 change。M0–M9 里程碑（§6.2）与四个 change 一一对应。 |
| **D2 Breaking / downstream** | PASS | 合约层本轮确实只有 C3 一处**纯新增 read-only view**（`tokenIdsOfOwner`/`getTicketsByOwner`，plan §5.1），其余三仓合约「已改完、零改动」属实：`EntropyConsumerBase.sol` 已定稿（retryRequest/entropyFee/getRequest/public entropy·entropyProvider 全在，L18-19/40/44/96）；`GreatLotto.sol`+`IGreatLotto.sol` 的 issueTicket/issueTicketAndDraw/requestDraw/claimDebt/quoteTicket/getEntropyFee 签名与 §3.1+§A 完全一致；ScratchCard 已用 retryRequest+claimPayout、`claimTimedOutDraw/claimFailedDraw` 在合约里**已不存在**（仅 mock 注释提及 retryRequest）。每个 ABI 变更都挂了下游对齐步骤（coordination L36-41「接口契约」表 + L51-55 checklist）。无隐藏 breaking。 |
| **D3 Decision → tasks** | PASS | 每条设计决策都落到 work：新状态机→C1 §1.1；userRandom 必填不删→C1 §1.2（`userRandom.js` 保留）；retry 真签名→§1.3；scratchcard 退款→重试+资金迁 PrizePool→C2 §2；手动揭示→§4（落 `manualReveal.js`）；去服务端→C4 §3.8 含逐函数迁移表；批量 view→C3 §5。反向也成立：无「计划了但设计没 justify」的工作——删除清单（§3.6）每项都能回指一个失效前提（targetBlock/periods/ETH 轨道）。 |
| **D4 Cross-repo consistency** | PASS | coordination 列对了仓：infrastructure 零改动、Core=C3(view)、ScratchCard 合约零改动（前端再对齐在 interface=C2）、interface=C1/C2/C4。依赖序无环：`EntropyConsumerBase → C1 → {C2, C4}`，`C3 ‖ C1/C2 → (软) C4`（coordination L20-32）。ABI re-sync 步骤齐全：C4 部署后同步 `GreatLotto.json`/`GreatLottoNFT.json`；C2 核对 `ScratchCardPrizePool.json` + 补 address.json。**核对真源：address.json 确无 `ScratchCardPrizePool*` 地址键**（5 个网段只有 `PrizePoolContractAddress`〔属彩票〕+ `ScratchCard*`/`ScratchCardNFT*`），而 `abi/ScratchCardPrizePool.json` ABI 文件**确已存在**——plan §2.2/§6.4 的「ABI 在、地址缺」诊断与现状完全吻合。 |
| **D5 Irreversible / fund risk** | PASS | 每个失败模式都有显式兜底：entropy fee 不退（§4.4 文案明示，与 base `_refundFee` 仅退超付一致）；retry 不可逆推进有放行条件（§1.3 与 `EntropyConsumerBase.retryRequest` L109-115 的 timedOut‖CALLBACK_FAILED 完全对齐）；付奖失败→claimPayout、奖池不足→claimDebt 两条独立欠款线（§3.3）。**最关键的 reveal-vs-retry 顺序 hazard 处理正确**：§4.3-①「必须先手动揭示再 retry，retry 会 delete `_request[oldSeq]`，对 oldSeq 再揭示被回调静默吞掉」——核对 `EntropyConsumerBase.retryRequest` L125 `delete _request[oldSeq]` + `entropyCallback` L90 `if(!req.exists) return`，hazard 描述属实；对策为单选互斥按钮 + retry 前二次确认（§4.4）。「零合约改动」claim 也成立：`IEntropyConsumer._entropyCallback` 唯一鉴权是 `require(msg.sender==entropy)`，keeper 与手动 `revealWithCallback` 都过；`revealWithCallback(provider, seq, userRandomNumber, providerRevelation)` 签名与 §4.2 一致，SDK 注明「anyone can call, callback 只回原 requester」——支撑 provider 按 oldSeq 绑定（§4.3-③）。 |
| **D6 Alternatives** | PASS | 记录了被否方案：路线 A 地基优先（§0 结论，相对 lottery-first 隐含对比）；合约「冻结 + 仅加 view」vs 不加（§5.2 明确「不加 entropy 地址/debt 聚合——base 已暴露」）；view 未就绪期「枚举回退、不写双路径常驻」vs 双路径（§5.1/§6.4 + coordination L32）；去服务端「硬删无 fallback」vs 保留 fallback（§3.8）。两份旧 doc 的 supersede 理由逐条给出（§0 五点失效前提）。 |

## 验证到的关键事实（真源核对）

- `EntropyConsumerBase.sol`：`userRandomNumber != bytes32(0)` 强制（L55、L104）；`entropyFee()` 无参（L40）；`getRequest(seq)`（L44）；`entropy`(public immutable L18)/`entropyProvider`(public L19) getter；`entropyCallback` 幂等 `if(!req.exists) return`（L90）；retry 放行 timedOut‖CALLBACK_FAILED（L109-115）→ plan §0/§1.3/§4 全部属实。
- `GreatLotto.sol`/`IGreatLotto.sol`：issueTicket(WithSign)/issueTicketAndDraw(WithSign)/requestDraw(tokenId,userRandom)/claimDebt→(paid,remaining)/quoteTicket pure/getEntropyFee()→uint128 与 §3.1+§A.1 逐一吻合；事件 LottoDrawRequested/LottoDrawFulfilled/DebtClaimed 的 indexed 字段与 §A.1 一致（tokenId/seq/winner·requester·claimer 均 indexed）。
- `GreatLottoNFT.sol`：确为裸 `ERC721Permit, ERC721Enumerable`，无 `tokenIdsOfOwner`/`getTicketsByOwner`（只有 ERC721Enumerable 的 balanceOf/tokenOfOwnerByIndex/totalSupply）→ §5 加 view 的前提成立。`Ticket` 字段含 drawState/sequenceNumber/requestBlockNumber/drawNumber[7]/normalAward/topBonusMultiples/topBonusAmount，与 §3.1 一致。`DrawState{None,Requested,Drawn}`（IGreatLottoNFT L23）一致。
- `PrizePool.sol`(Core)：getNormalPoolBalance/getRollingPoolBalance/getTotalDebt/getDebt + investmentDeposit(WithSign)/investmentRedeem + claimPayout/pendingPayoutOf(继承 PrizePoolBase) 与 §3.4/§3.5/§A.3 吻合。
- ScratchCard 仓：合约用 retryRequest+claimPayout，`claimTimedOutDraw/claimFailedDraw` 已删除；奖池为独立部署 PrizePool（`ScratchCard.PrizePoolAddress` immutable，经 IPrizePool 跨合约）→ §2.2 属实。
- interface 现状（C2/C4 前提）：`scratchcard/card/page.js`/`mine/page.js`/`hooks/contracts/ScratchCard.js` **仍在调** `claimTimedOutDraw`/`claimFailedDraw`（合约已删）；`useDrawWatcher.js` 仍有 `failed-claimable`/`timed-out-claimable` 旧态——「前端已与自身合约脱节」属实。`hooks/targetBlock.js`、`globalVars.js` 的 `ServerUrl=NEXT_PUBLIC_SERVER_URL`、`lottery/draw/` 整树、`GreatLotto.js` hook 的 `checkDraw`/`draw`/`rollupCollection`（且无 requestDraw/issueTicketAndDraw/claimDebt）均存在——§3.6/§3.7/§3.8 删除/重写清单的前提全部成立。

## 建议（非阻塞，可在 OpenSpec 拆解时顺手收紧）

1. **§4.2 命名对齐 SDK**：plan 写 `providerContribution` / `userContribution`，Pyth SDK `revealWithCallback` 形参是 `userRandomNumber` / `providerRevelation`，fortuna 端点返回 revelation。语义无误，但拆 C1 `manualReveal.js` 时建议变量名贴 SDK（`providerRevelation`）以减少读代码时的对照成本。
2. **§4.2 fortuna URL/pythChainId 固化为常量并标注来源**：`https://fortuna.dourolabs.app/v1/chains/{pythChainId}/revelations/{seq}` 与 pythChainId 映射表是手动揭示的唯一外部依赖（fee 不退、揭示失败才退路 retry），建议在 C1 change 的 tasks 里明确「映射表来源链接 + 端点变更监控」一项，避免 §6.4「fortuna 不可用」对策停留在文案。
3. **C3 view 命名最终定夺**：plan §5.1 用 `tokenIdsOfOwner`/`getTicketsByOwner`，coordination L14/L40 一致；但 ScratchCard M2 既有风格是 `tokenOfCreatorByIndex`/`getCardOverviewBatch`。建议在 C3 提案里一次性敲定命名（含 `limit ≤ 32` 边界 revert error 名），避免部署后再改 ABI 触发二次 interface re-sync。
4. **address.json 补键的归属写清**：现 address.json 的 `PrizePoolContractAddress` 是**彩票**奖池；C2 要补的是 **ScratchCard 专属** PrizePool 地址键。建议 C2 tasks 明确新键名（如 `ScratchCardPrizePoolContractAddress`）并确认 ABI 文件名 `ScratchCardPrizePool.json` 与之配对，防止与彩票 PrizePool 键混淆。
