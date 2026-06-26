---
status: approved
date: 2026-06-26
reviewer: 独立方案 reviewer（flow-review-spec，全新上下文）
change: frontend-contract-sync-2026q2 (interface)
verdict: approved (6/6 PASS)
---

# 方案 Review：frontend-contract-sync-2026q2

> 流水线硬门之一（方案 review），与代码 review / 安全 review 平级。
> 必读材料全部读毕：proposal / design / tasks / 6 个 spec delta / `doc/contract-sync-renovation-{design,plan}.md` / 两个 coordination 文档；并核对合约源码
> `GreatLottoCore/contracts/InvestmentPosition.sol`（现状）+ `GreatLottoNFT.sol`（Enumerable 参照）。

## 总体结论：approved（6/6 PASS）

无 FAIL 维度。D2（breaking 标注）与 D5（资金/不可逆风险）这两个最易触发 needs-revision 的维度均 PASS，详见下。

---

## D1 Scope 单一 — PASS

- 本 change 把 6 块前端落地（投资仓位 / 金库 / 渠道 / 管理员 / 刮刮卡 SVG / 导航）合并为一个 interface change，是用户 2026-06-26 的显式决策，并在 design D5 与两个 coordination 文档登记了「原各槽位合并入本 change」的可追溯链接。
- **判定理由**：6 块的共同主题是单一且收敛的——「前端语义全量对齐同一批已部署的合约大改，消除旧 ABI 静默漂移」。它们共享同一套删除骨架（导航重构 + 旧 DAO/旧投资 hooks 删除是其余各页的公共前提），分拆成 6 个 change 反而割裂耦合面（design D5 / Risks 已论证）。这不是 scope 过宽，而是「同一次合约批量升级的前端对齐」这一单一可交付目标。**判定为单一主题**。
- 唯一的「非前端」改动（GreatLottoCore InvestmentPosition Enumerable）被严格框定为「前端枚举的最小前置依赖、纯增量视图」，未夹带任何业务逻辑改动 → 不破坏 scope 单一性（详见 D2）。

## D2 Breaking 标注 — PASS

- 6 个 spec delta 的 REMOVED 标注如实且配 Reason + Migration：`investment-position-ui`（REMOVED: ERC4626 份额 deposit/redeem）、`sales-vault-ui`（REMOVED: DAO 分红页面与 executeBenefit）、`sales-channel-ui`（REMOVED: 启用/禁用 UI）、`admin-console-ui`（REMOVED: DAO/治理币管理面板）、`scratchcard-onchain-svg`（REMOVED: 前端客户端手生成卡面）。Modified Capabilities 段明确注记「现有 specs 仅覆盖 async-draw，与本 change 正交」——无既有 REQUIREMENT 被改而漏标。
- **关键核查项「前端 change 偷偷夹带合约改动」→ 不成立**：本 change 连带的 GreatLottoCore `InvestmentPosition` ABI 改动**有对应的上游登记**，且登记清晰：
  - coordination `2026Q2-investment-pool-nft.md` 接口契约表最后一行已登记 InvestmentPosition 的 ABI 变更链，并把「Enumerable + listPositionsByOwner」明确标为「interface change 唯一连带合约前置，纯增量、必跑 `/security-review`」。
  - proposal「What Changes」末条 + Impact 段 + design D1 + tasks §1（4 个 task）+ plan 阶段 A（Task A1/A2）全部把该合约改动**显式提到台面**，标 BREAKING（改 NFT ABI / 须重同步 `InvestmentPosition.json`），并钉死前置顺序（阶段 A 先行、forge test 绿 + 同步 ABI 后前端才联调）。
  - 这是「前端 change 的合约前置被如实登记 + 走合约仓 forge test + 强制 /security-review」，**不是偷偷夹带**。唯一可议之处是该合约前置没有单独建一个 GreatLottoCore openspec change（而是作为 interface change 阶段 A 内联）；但鉴于它是纯增量枚举视图（无业务逻辑、无存量迁移、镜像已审计的 GreatLottoNFT 模式）、且 design/plan/coordination 三处登记 + 强制安全门，可追溯性已足够，不构成「下游被打穿无对应 change」。
- **核对合约源码无虚标**：现 `InvestmentPosition.sol` 确为 `ERC721Permit`（非 Enumerable），`_update` 为单继承 `override`、`supportsInterface` 为 `override(AccessControl, ERC721, IERC165)` —— 与 design §2.5「当前非 Enumerable」陈述一致；plan Task A1 提议的 override 列表（加 `ERC721Enumerable`、补 `_increaseBalance`）精确镜像同仓 `GreatLottoNFT`（已是 Enumerable 的参照），无错标。

## D3 决策覆盖 tasks — PASS

逐一映射 design 决策（注：design 决策实际编号 D1–D5，proposal/D5 把它们称作 D1–D5；本维度题面写「D1–D5」一致）：
- **D1（仓位枚举用合约 Enumerable）** → tasks §1.1–1.4（合约改 + 测试 + 体积 + ABI 同步）+ §6.2（InvestmentPosition hook 枚举）+ §6.4（画廊枚举）。
- **D2（金库申购受 1 亿硬上限：maxMint 查询 + clamp）** → tasks §4.3「**核心：maxMint==0 禁用、输入 clamp 到 maxDeposit**」+ sales-vault-ui spec 三个 scenario。
- **D3（刮刮卡读链上 tokenURI，删手生成）** → tasks §8.1–8.4。
- **D4（管理员重写为实际 admin 函数 + 测试链 mint/burn 守卫）** → tasks §7.1–7.5（§7.4 测试链 chainId 守卫）。
- **D5（合并为单一 interface change）** → 由整个 change 结构与 coordination 登记承载（非单个 task，合理）。
- **反向检查（task 落在 design 没提的地方）**：tasks 全部任务都能回溯到 design 章节或 plan 阶段（导航 §2↔design §1、删旧 §3↔design §2.6/§3.3、渠道 §5↔design §4、i18n §9↔design §7.1 末行）。无孤儿 task。

## D4 跨仓一致性 — PASS

- 本 change 动的 GreatLottoCore 接口（InvestmentPosition 加 Enumerable 视图）在 `2026Q2-investment-pool-nft.md` 接口契约表登记，且依赖顺序正确：`PrizePoolBase（契约源，已定稿）→ GreatLottoCore investment-pool-nft-redesign（PrizePool/InvestmentPosition ABI 定稿）→ interface frontend-contract-sync-2026q2（消费新 ABI）`，并明示「GreatLottoCore change 是 interface change 的硬前置，不写双 ABI 兼容路径」。本 change 的 design「不写双 ABI 兼容」Non-Goal 与之一致。
- 两个 coordination 文档（investment-pool-nft / sales-vault-replace-dao）的 interface 行都已更新为「原槽位**合并入** `frontend-contract-sync-2026q2`（用户决策 2026-06-26）」，指向同一 interface change + 同一 design/plan 路径 → 合并登记清晰、双主题可追溯。
- sales-vault-replace-dao 主题的上游（infra/Core/ScratchCard）三仓 change 均已 implemented/archived（coordination 进度日志 2026-06-22 记录三仓 forge 全绿、安全 review clean），interface 为正确的后置末环。依赖顺序成立、无环、无中间态编译失败风险。

## D5 不可逆 / 资金风险 — PASS

- 触及的资金/不可逆路径：金库 `deposit`/`redeem`、仓位 `investmentDeposit`/`claimBenefit`/`investmentRedeem`、合约 `_update` 转移钩子。**但本 change 是前端对齐 + 一处纯增量合约视图**——前端不新增任何资金语义，合约侧不动 `_positions` 账本/分配逻辑。
- **`_update` 安全边界已显式论证**：design D1「代价」+ plan Task A1 Step 2 的 override 注释钉死「转让整仓打包：只换 ownerOf + Enumerable 索引，MUST NOT 重置/修改任何 Position 字段」。核对现合约源码（`InvestmentPosition.sol` line 136-137）确认该「Position 字段转让不重置（尤其 paidBenefit 封顶进度防洗白）」边界**已是现有合约的明文约束**，加 Enumerable 后 `super._update` 链不触碰 `_positions`（镜像 GreatLottoNFT 同款无状态 `_update`）→ 边界保持。这正是 coordination 列出的「paidBenefit 转让不重置防洗白套利」资金安全点。
- **失败兜底 + 必跑安全门均显式标注**：proposal Impact「**合约改动必跑 `/security-review`**」、design Migration「三道 review 门 …`/security-review`（合约改动必跑）」、tasks §9.4、plan Task I2 Step 3 + 阶段 A 末行——四处强制 GreatLottoCore 合约改动过 `/security-review`，且点名「`_update` 钩子涉及转移路径，须确认未破坏 Position 字段转让不重置安全边界」。回滚论证齐全（design Migration「纯增量、回滚即恢复旧 InvestmentPosition、无存量迁移」）。
- 金库 D2 的 deposit-revert 失败兜底（maxMint==0 禁用 + 输入 clamp + 明示文案）在 design D2 + Risks + sales-vault-ui spec 三处论证，避免「初始铸满 1 亿 → deposit 必 revert」被误判为 bug。

## D6 替代方案 — PASS

- design 每个关键决策都记录被否决方案 + 理由：
  - D1：备选「纯前端 `PositionOpened`/`Transfer` 事件回扫」——否决理由「零合约改动但重且脆（静态导出站点事件回扫重、转让后归属判定需额外逻辑）」。
  - D2：备选「不查上限直接提交」——否决理由「交易必 revert、体验差」。
  - Risks/Trade-offs 段额外记录「静态导出无服务端 → 本次未选事件回扫方案（用合约枚举减轻风险）」的取舍。

---

## 结论

6 维全 PASS，整体 **approved**。本 change 的核心风险点（前端 change 连带合约 ABI 改动是否「偷偷夹带」、`_update` 资金安全边界）均经核对合约源码确认如实标注、有对应上游登记、并强制 `/security-review` 门 —— 不构成打回项。

**进入实现前的非阻塞提醒（实现期带着即可，无需回 writing-plans）：**
1. 实现期请确保按 plan 阶段 A 先行：GreatLottoCore InvestmentPosition Enumerable 改动 + forge test 绿 + 重同步 `InvestmentPosition.json` 之后，前端阶段 F 才联调（硬前置，coordination 已钉）。
2. GreatLottoNFT 的 `MAX_OWNER_QUERY_LIMIT = 20`，而 plan 给 InvestmentPosition 定 32 且前端 limit 默认 32n —— 两处常量不一致本身合法（不同 NFT 各自定值），但实现期保证「合约常量 = 前端默认 limit」对齐即可（spec 写 limit ≤ 32，plan Task A1 写 32，一致；勿误抄 GreatLottoNFT 的 20）。
3. 删 `BeneficiaryBase`/`InvestmentCoinBase` 双引用前务必执行 plan Task C1 Step 1 的全量 grep（历史 `interface-abi-drift-dao-benefit` 静默漂移教训），vitest 跑通后再删。
