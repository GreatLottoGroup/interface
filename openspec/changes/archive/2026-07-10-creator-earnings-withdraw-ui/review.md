status: approved
date: 2026-07-10
reviewer: independent 方案 review (flow-review-spec)

# 方案 Review — creator-earnings-withdraw-ui

独立方案 review（未参与撰写）。评审对象：interface 侧落地「刮刮卡创建者分成 pull-payment」的 OpenSpec change，消费合约 change `creator-earnings-withdraw-contract` 的 ABI 契约。

## 6 维打分

| 维度 | 结论 | 证据 |
|---|---|---|
| **D1 Scope single** | PASS | 只解决一件事：把合约 pull-payment 破坏性变更在前端落地（创建者查询/单卡提取 + 管理端只读总额 + ABI/hook/i18n/e2e 配套）。无夹带无关改动，proposal「不受影响」段明确排除 claimPayout / buy-draw / 渠道金库 UI。 |
| **D2 Breaking annotation** | PASS | 正确依赖合约 ABI break（`creator-earnings-withdraw-contract`），proposal Why/Impact「前置」+ 协调文档「依赖顺序」均声明合约先行、两侧不并行。Spec delta 忠实：new capability `scratchcard-creator-earnings-ui`（hook + 详情页）+ `admin-console-ui` 用 `## ADDED Requirements`（在既有 capability 下增需求，符合 OpenSpec 约定，与 proposal「Modified Capabilities」一致）。先于合约上线部署会让新 read/write 指向不存在的合约函数——但读经 `cachedRead` fail-closed（可见失败），且 change 明确 gate 在「合约本地部署 chain-31337 + artifacts 就绪」之后，破坏依赖标注正确。 |
| **D3 Decisions↔tasks** | PASS | D1→tasks 3.1-3.5；D2→2.1/3.5；D3→3.1/4.1；D4→2.2/2.3/3.2；D5→4.1-4.2；D6→5.1-5.3。每条设计决策都有任务承接，无无背景任务（e2e/单测/verify 任务均可回溯到 design e2e 策略与影响面段）。 |
| **D4 Cross-repo consistency** | PASS | `withdrawCreator(uint256)→uint256` ↔ hook `args:[tokenId]` 一致；5 read + `creatorOf` getter 名称/类型与合约 spec 逐一对齐；事件 `CreatorCredited/CreatorWithdrawn` 经 ABI 重导出。**关键单位贯通正确**：账本 wei，design D3 + proposal Impact + 两处 spec 均明写 `formatAmount(v,18)` 且**显式禁用** `formatWholeToken`。依赖顺序（合约先）在 proposal 与协调文档双声明。 |
| **D5 Correctness/UX risk** | PASS | `useStableApi` 包裹（D4 + task 2.3 + spec 强制）、`useWrite` 失败 `[undefined]` + 成功 `if(tx)` 守门（D4 + task 3.2）、toast 形状 `{status,subTitle,message}`（task 3.2，与 myChannel.js 一致）、e2e 显示断言用 `data-testid`（3.4/4.2）、非本人卡隐藏提取块（3.3 + spec Scenario）——五个陷阱全部捕获。 |
| **D6 Alternatives** | PASS | design D1 记录否决「列表页批量提取」（避免 N 次 write + 多按钮混淆），D2 记录否决 `creatorLedgerBatch` / 折进 `CardOverview`（避免全局扫描变重）。tradeoff 有载（部分继承自合约侧锁定决策，前端侧忠实回显）。 |

**无任一维度 FAIL（D2/D4 均 PASS）→ overall approved。**

## 具体风险排查（逐条命中检查）

1. **i18n 7 语言** — 7 个 locale 文件全部存在（en/zh-CN/zh-HK/ja/pt/fr/es ✓）；`ScratchCard.manage`（en.json:400）与 `Management.scratchcardAdmin`（en.json:666）命名空间已存在，新键可自然挂入。D6 要求「无空键」。**唯一小瑕**：design/tasks 把命名空间写成「`ScratchCard.manage.*` 或 新 `ScratchCard.earnings.*`」二选一未定；详情页现用 `useTranslations('ScratchCard')` + `t('manage.xxx')`，建议实现时钉死 `ScratchCard.manage.earnings*` 以消歧。非阻塞。

2. **详情页 hook 接线 + `overview.card.creator`** — 详情页现用 `useScratchCard`/`useScratchCardNFT`，**未**引入 `useScratchCardPrizePool`。tasks 3.1 按名点了 3 个 read 但**未显式**写「import 并接线 `useScratchCardPrizePool` + 扩展 `refresh()` 拉取三值」。建议实现任务写明。`overview.card.creator` **确实存在**（detail/page.js:79 已有 `isCreator` 做 `.toLowerCase()` 大小写不敏感比对）——因此鉴权展示数据已就绪；建议直接复用既有 `isCreator`，勿用 spec 里字面 `==`（原始 `==` 遇 checksum 大小写不一致会误判）。非阻塞实现注记。

3. **无批量 getter 的 react-query 缓存 / 无限刷新** — 详情页 3 次单读走既有 `refresh()`/useEffect（keyed `[tokenId, address]`），只要 hook 返回续包 `useStableApi`（D4 硬性）即不会复发「Maximum update depth exceeded」。列表徽标才是历史上触发该 bug 的路径，design D2 用 `chunkedAll`+缓存+useStableApi 兜住且明确标为可选/可后置——处理得当。

4. **`withdrawCreator` 返回约定** — 计划用 `[tx]` + `if(tx)`，与被镜像的 `SalesChannel.withdraw` 及**同 hook 内 `setSellBenefitRate`** 一致；但同 hook 的 `claimPayout` 用 `[tx,status]` + `if(status==='success')`。即改后 hook 将并存两种约定。二者都是合法 useWrite 用法，且 UI 侧镜像的是 myChannel（`if(tx)`），选择站得住。**注记**（非阻塞）：实现时有意选 `[tx]`/`if(tx)`，并知悉 `claimPayout` 口径不同，勿混抄。

5. **e2e 1:1 守恒 + 显示断言忠实度** — 忠实镜像 04：`creator-pending`/`creator-withdrawn` 对位 `channel-pending`/`channel-withdrawn`，链上 `pending→0`/`withdrawn+=pend0`/`creator GLC+=pend0`/`PrizePool GLC-=pend0` + reload 后显示文本 `0 GLC` / `formatUnits(...)GLC` 全部照搬。helper 落 `e2e/helpers/scratchcard.js`（**已存在**，且该文件已在作用域引用 `ScratchCardPrizePoolContractAddress`，是合理的领域归属）；注：被镜像的 `readChannelPending` 实际在 `onchain.js` 而非 `channel.js`，但 scratchcard.js 归属同样合理。编号：现有 scratch spec 止于 18，19 已被 `channel-attribution`/`pay-widget` 双占，`20-scratch-creator-withdraw` 是自然下一号。忠实 ✓。

## 结论

方案 **approved**。跨仓契约（签名/事件/单位）两端一致，5 个前端历史陷阱全数捕获，e2e 精确守恒范式忠实镜像 04。下列均为**非阻塞实现注记**，实现/代码 review 时带上即可，无需重设计：

- 钉死 i18n 命名空间为 `ScratchCard.manage.earnings*`（消 design 的「或」二义），补齐 7 语言无空键。
- 详情页任务显式写「引入 `useScratchCardPrizePool` + 扩展 `refresh()` 并行拉取 3 值」，鉴权直接复用既有大小写不敏感的 `isCreator`（勿用字面 `==`）。
- `withdrawCreator` 有意采用 `[tx]`/`if(tx)`，与同 hook `claimPayout` 的 `[tx,status]` 口径差异知悉即可。
- 管理端 `scratchcardAdmin.js` 同样需接线 `useScratchCardPrizePool`（现仅用 `useScratchCard`）——task 4.1 隐含，建议写明。
