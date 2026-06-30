# 方案 Review: cache-contract-reads-react-query

status: approved
date: 2026-06-30（复核 update 同日）
reviewer: 独立方案 reviewer（flow-review-spec）

## 结论（复核更新）

初审 D5 FAIL：写前/签名前预读经 `fetchQuery` 落 60s staleTime 缓存 → 签名用陈旧 nonce、approve 后 re-read 命中旧 allowance。作者已按三处必改修复，复核确认全部到位且未引入新问题，**整体转 approved**：

1. **design**：新增 **D6: 写前/签名前预读豁免 staleTime（fresh read）**，把流程读分弱时效（name/version/entropyTimeout 可命中缓存）与强时效（`nonces` / approve 后 `allowance` re-read / 喂写交易的 `balance`·`fee` MUST `staleTime: 0` fresh read，等价做法读前 invalidate 再 fetch），带 Alternatives；Risks 段第一条已补该风险 + 测试断言要求。✓
2. **spec**：原「命令式读取命中缓存直接返回」Scenario 已收窄为「**弱时效**流程读取命中已填充缓存」（第 24–26 行）；新增 Requirement「强时效写前预读取最新值」含两个 Scenario——签名前读 nonce 取链上最新（连续 permit 不复用旧值、不因 nonce 失配 revert）、approve 后 re-read allowance 取最新（不误报余额不足、不误跳过授权）。✓
3. **tasks**：2.3（permit `nonces` fresh read + 连续 permit nonce 不复用断言）、2.4（approve 后 allowance fresh read）、4.4（区分展示用吃缓存 vs 授权/花费决策用 fresh + approve 后 re-read 不命中旧值断言）、5.3（喂 draw value 的 fee 预读 fresh read）全部点名 `staleTime: 0`（D6）。Migration Plan 第 5 步亦补「fresh-read（D6）断言」。✓

复核仅看这三项与是否引入新问题；未发现新问题（fresh read 仍写入 cache 供展示去重，不破坏 D2 invalidate/去重语义）。`openspec validate --strict` 已通过。其余 5 维（D1/D2/D3/D4/D6-alt）初审即 PASS，本次未重审。

> 以下为初审（needs-revision）时的 6 维判定与必改项，保留备查。

---

## 6 维逐项判定

### D1 Scope 单一 — PASS
change 只做一件事：把命令式 `readContract` 读取迁入 React Query 缓存（展示读取走 hook、流程读取走 fetchQuery、写后精准 invalidate、QueryClient 默认值）。Non-Goals 明确排除改合约/ABI、multicall、新 RPC、i18n/视觉。tasks 6 个阶段全部围绕读取缓存，无夹带。

### D2 Breaking 标注 — PASS
- 核实 `openspec/specs/` 下现有 11 个能力 spec（admin-console-ui / async-draw-shared-layer / sales-vault-ui 等），**确无 contract-read / caching 能力 spec**。新增 `contract-read-caching` 用 `## ADDED Requirements` 正确，proposal 的 Modified Capabilities 注释（"本仓无对应能力 spec"）属实。
- 边界约束清楚：proposal Impact 段 + tasks 1.1 + design Non-Goals/Risks 三处都显式标注「不得回退已落地的 batch transports 与 watchChainId effect 化」「不改合约/ABI」。

### D3 决策覆盖 tasks — PASS（有一处小瑕疵，不致 FAIL）
- D1（双轨：展示 hook / 流程 fetchQuery）→ tasks 2.1–2.3、5.1–5.4。
- D2（精准 invalidate）→ tasks 2.4、3.x、4.x 的「写后 invalidate」。
- D3（集中 queryKey 工具）→ task 1.2。
- D4（QueryClient 默认值）→ task 1.3。
- D5（测试 mock 改 queryKey-based）→ tasks 2.7、3.6、4.7。
- 反向无明显「task 落在 design 没提处」。瑕疵：Open Question Q3（`mine`/`management/coin` 是否改 `useReadContracts` 批量）在 tasks 4.4/4.5 写成「评估」，与 Q3「二期评估」一致，可接受。

### D4 跨仓一致性 — PASS（按纯前端口径）
所有改动点（hooks/contracts/*、hooks/{coin,permit,useDrawWatcher,useEntropyFee,useDrawActions}、~11 页面、layout.js QueryClient、__tests__）均在 `interface` 仓内，**不动任何 ABI / 合约接口 / 对外事件**，不触发跨仓流程。判定 PASS。

### D5 不可逆/资金风险 — **FAIL**
本维要求论证「写前预读读到缓存旧值」是否会误导用户/交易。核查源码后发现 design 的 D5/Risks 只覆盖了「展示数据陈旧」与「pending draw 实时性（由 watcher 5s 轮询兜底）」，**遗漏了写交易前预读经 fetchQuery 命中 60s staleTime 缓存这一类风险**，且证据确凿：

1. **permit nonce（资金/签名正确性）**：`hooks/permit.js` `getSignMessage` 在签名前 `await readContract(... 'nonces')`，task 2.3 要把它改 `fetchQuery`。EIP-2612 nonce **每成功一次 permit 即自增**；若 fetchQuery 在 60s staleTime 内返回上一次的旧 nonce，签名将对当前链上 nonce 无效 → permit 交易 revert。spec.md 第 26 行恰恰把「fetchQuery 直接返回缓存值、不发起新 RPC」写成期望 Scenario —— 对 nonce 这是错误的。

2. **allowance approve-后 re-read（误判 + 误操作）**：`lottery/buy-ticket/components/payCoin.js` `payExecute`：`if (payCoin.allowance >= payAmount)` 决定是否跳过授权直接花费（行 61）；`increaseAllowance`（approve 交易）成功后 `updatePayCoin('allowance')` **再读 allowance 并据此 gate**（行 69–71，不足则 toast「allowanceNotEnough」并中止）。`scratchcard/card/page.js` `changeCoin` 亦同。这些 allowance 读取来自 `hooks/coin.js getAllowance/getBalance`（proposal Impact 列入、task 4.4 迁移）。若走 60s staleTime 缓存：
   - approve 成功后 re-read 命中旧（更小）allowance → 误报余额不足、阻断购买；
   - 反向，旧（更大）allowance 命中 → 误判已授权、跳过 approve → 真实花费交易 revert。

3. **draw value 预读（资金）**：`getEntropyFee` 用于 draw 的 `value`。这条**当前由 `useEntropyFee`（独立 10s 轮询，非被迁的 readContract 展示路径）供给**，design 正确地把 useEntropyFee「保留轮询调度、仅内部读取接 fetchQuery」。但 task 5.3「useDrawActions fee 预读改 fetchQuery」+ ScratchCard.js draw 的 `opts.fee ?? await getEntropyFee()` 回退路径若也落 60s 缓存，entropy fee 报价偏旧叠加现有 1.2–1.3x buffer 大概率仍兜得住，风险较低但仍应显式声明 fee 预读不吃 staleTime。

**design 必须补**：把「写交易前预读 / 签名前读 / approve-后 re-read」从「与展示读取共享同一缓存命中」中**显式豁免**，要求这类 fetchQuery 用 `staleTime: 0`（或读前 invalidate / `fetchQuery` 强制 refetch），即「接同一 cache 做写入与去重、但读取语义为 fresh」。并在 spec 的 Scenario「命令式读取命中缓存直接返回」中区分：**安全的流程读（name/version、entropyTimeout 等不可变/弱时效）可命中缓存；nonce / allowance / 余额 / fee 这类「喂给写交易或授权决策」的预读 MUST 取最新值**。Risks 段需新增此条并给兜底。

### D6 替代方案 — PASS
design 每个 Decision 都带 Alternatives 并说明否决理由（D1 全量硬迁 hook 破坏控制流 / 裸 readContract 不接缓存收益打折；D2 粗粒度全量失效用户已否决 / 纯靠 staleTime 过期体验差；D3 复用 wagmi 私有 queryKey 脆弱；D4 每点单独传 staleTime 易漏）。另有 3 个 Open Questions 记录待定项。充分。

---

## 需要修复项（needs-revision 必改）

1. **[D5 必改] 写前/签名前预读豁免 staleTime**：在 design 新增决策（或扩 D1）——明确 permit `nonces`、`getAllowance`/`getBalance` 在 approve 后的 re-read、以及任何喂给写交易 value/授权判断的预读，经 fetchQuery 时 MUST `staleTime: 0`（fresh read），仅写入/共享 cache 用于后续展示去重，**不得返回 staleTime 内的旧值**。
2. **[D5 必改] 修正 spec Scenario**：spec.md「命令式读取命中展示读取已填充的缓存 → 直接返回缓存值、不发起 RPC」需限定到「弱时效/不可变的流程读」，并新增一条 Scenario 约束「nonce/allowance/余额等写前预读取最新值」。Risks 段同步补该风险与兜底。
3. **[D5 建议] tasks 补任务**：在 task 2.3（permit）、2.4 / 4.4（allowance/balance 写前与 approve 后 re-read）显式写「fresh read（staleTime:0），并加测试断言：approve 成功后 re-read 不命中旧 allowance；连续 permit 的 nonce 不被缓存复用」。

其余 5 维（D1/D2/D3/D4/D6）通过。改完 D5 后可转 approved。
