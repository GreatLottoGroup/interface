## Context

三仓合约已完成大改并部署（投资 ERC4626→仓位 NFT、DAO→SalesVault、渠道自提优化、管理员收敛、刮刮卡链上 SVG），ABI/地址已同步到前端。interface 仍跑旧语义，须同步。本 change 是工作区两个跨仓主题（`2026Q2-investment-pool-nft` / `2026Q2-sales-vault-replace-dao`）预留的 interface 落地环，按用户决策**合并为一个 interface change**，并连带覆盖渠道优化、管理员收敛、刮刮卡 SVG。

完整设计与逐文件落地见 [doc/contract-sync-renovation-design.md](../../../doc/contract-sync-renovation-design.md)（方案）+ [doc/contract-sync-renovation-plan.md](../../../doc/contract-sync-renovation-plan.md)（实现计划）。本 design 只记录关键技术决策与取舍。

约束：Next.js 14 App Router / 纯 JS / pnpm / wagmi2+viem2 / 静态导出（无服务端）；金额一律 bigint；owner UI 守卫用 `isOwner`，真权限由合约 onlyRole 强制。

## Goals / Non-Goals

**Goals:**
- 前端语义全量对齐新合约 ABI，消除旧 DAO/ERC4626 投资 hooks 对新 ABI 的静默漂移。
- 仓位/金库/渠道/管理员入口按设备分层（PC only 项不进移动端）。
- 投资仓位与刮刮卡卡面统一走链上 SVG。

**Non-Goals:**
- 不改合约业务逻辑（唯一合约改动是 InvestmentPosition 加 Enumerable 枚举视图，纯增量、不动资金路径）。
- 不写双 ABI 兼容路径（合约已定稿，直接对齐新 ABI）。
- 「我的」页本次只搬 balance，不收编彩票/刮刮卡/仓位（未来再收敛）。

## Decisions

### D1：仓位枚举用合约 ERC721Enumerable，而非前端事件回扫
- **选择**：给 GreatLottoCore `InvestmentPosition` 加 `ERC721Enumerable` + `listPositionsByOwner`（镜像 `GreatLottoNFT`）。
- **理由**：静态导出站点事件回扫重、转让后归属判定需额外逻辑；合约枚举与现有票 NFT 一致、前端最简、转让后自动正确。
- **代价**：唯一一处合约改动（跨仓）+ 重同步 ABI + 必跑 `/security-review`（`_update` 钩子须保「Position 字段转让不重置」边界）。
- **备选（否决）**：纯前端 `PositionOpened`/`Transfer` 事件回扫——零合约改动但重且脆。

### D2：金库申购受 1 亿硬上限约束（先查 maxMint，无份额禁用，输入 clamp）
- **选择**：申购前查 `maxMint(me)`；为 0 则禁用入口并提示须先 redeem；输入上限 = 剩余可申购量（`maxDeposit`）。
- **理由**：金库部署即铸满 1 亿，`maxDeposit==0` 时 OZ `deposit` 必 revert，不前置守卫会被误判为 bug（设计 D2 的预期行为）。
- **备选（否决）**：不查上限直接提交——交易必 revert、体验差。

### D3：刮刮卡卡面改读链上 tokenURI，弃用前端手生成
- **选择**：复用彩票 `getNftSVG` 解码范式读 `ScratchCardNFT.tokenURI`；删 `CardArtwork.jsx`/`cardArt.js`。
- **理由**：站内与钱包/二级市场一致；合约已有专门 SVG 合约。
- **代价**：列表逐张读 tokenURI 增 RPC → 用 `chunkedAll` 控并发 + 卡面基本不变可缓存。

### D4：管理员面板全面重写为实际 admin 函数，保留测试链 mint/burn
- **选择**：grep 全工作区 `onlyRole(DEFAULT_ADMIN_ROLE)` 后按合约分组重写；测试链 GLC mint/burn 限测试 chainId 显示。
- **理由**：合约 admin 面已收敛（主要 setSellBenefitRate + changeSVGAddress + entropy 治理 + adminMint + recover + grantRole）；旧 DAO/治理币面板无对应函数。

### D5：合并为单一 interface change
- **选择**：6 块揉成一个 change（用户决策 2026-06-26），与已写 design/plan 一一对应。
- **理由**：前端落地高度耦合（共享导航/hook 删除骨架），分多 change 反而割裂。
- **代价**：与协调文档「一主题一 change」略不齐 → 在两个 coordination 文档注明本合并决策、指向同一 interface change，保持可追溯。

## Risks / Trade-offs

- **hook 删除波及面**（`BeneficiaryBase`/`InvestmentCoinBase` 被旧 DAO+旧投资双引用，历史曾静默漂移）→ 删前 grep 全部引用、vitest 跑通。
- **仓位枚举依赖合约前置**（Enumerable 未改则画廊画不出）→ 阶段 A 先行：改合约 + forge test 绿 + 同步 ABI 后前端才联调。
- **金库初始即满 deposit revert 误判**→ D2 前置守卫 + 明示文案。
- **链上 tokenURI RPC 成本**→ `chunkedAll` 控并发 + 缓存。
- **测试链 mint/burn 误现主网**→ chainId 守卫仅测试链显示。

## Migration Plan

1. GreatLottoCore：InvestmentPosition 加 Enumerable + 视图 → `forge test` 绿 → 同步 `InvestmentPosition.json`。
2. interface 导航骨架 → 删旧 DAO/投资机制 → 金库 → 渠道 → 投资仓位 → 管理员 → 刮刮卡 SVG → i18n。
3. 验收：`pnpm build`/`test:run`/`lint` 绿 + GreatLottoCore `forge test` 绿。
4. 三道 review 门：`/flow-review-spec` → `requesting-code-review` → `/security-review`（合约改动必跑）。
- **回滚**：纯前端改动可整体回退；合约 Enumerable 改动是纯增量，回滚即恢复旧 InvestmentPosition（无存量迁移）。

## Open Questions

- 无阻塞性未决项。`listPositionsByOwner` 返回 `uint256[]` 与 `getPositionsByOwner` 返回 `Position[]` 二者前端都用（ids 配 SVG/详情、Position[] 配画廊账本）；实现期若合并为单一返回亦可，前端按 ABI 适配。
