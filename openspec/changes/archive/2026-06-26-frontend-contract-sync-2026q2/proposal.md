## Why

三仓合约已完成大改并部署（投资机制 ERC4626→仓位 NFT、DAO→ERC4626 金库、销售渠道自提优化、管理员可操作面收敛、刮刮卡 NFT 链上 SVG），ABI/地址已同步到前端，但 interface 仍跑在旧的 ERC4626 投资 + DAO 分红 + 渠道启用/禁用 + 前端手生成卡面的语义上。前端必须同步这批合约语义，否则旧页面对新合约 ABI 静默漂移（历史教训见工作区记忆 `interface-abi-drift-dao-benefit`）。本 change 是工作区两个跨仓主题（`2026Q2-investment-pool-nft` / `2026Q2-sales-vault-replace-dao`）预留的 interface 落地环，**合并为一个 interface change**（用户决策 2026-06-26）。

## What Changes

- **投资仓位管理（PC only）**：旧 ERC4626「投资份额 deposit/redeem」重写为「仓位 NFT」语义——创建仓位、我的仓位卡片画廊（链上 SVG）、仓位详情、`claimBenefit`（领分润）、`investmentRedeem`（退出）。**BREAKING**：删除旧投资 hooks（`InvestmentCoin`/`InvestmentBenefitPool`/`InvestmentCoinBase`）。
- **金库（PC only）**：删除整个 DAO 分红页面，新建 SalesVault（ERC4626）金库页——份额申购（**受 1 亿硬上限：先查剩余份额，无份额禁用申购，输入上限 = 剩余可申购量**）/ 赎回 / 累积分润视图。**BREAKING**：删除 DAO hooks（`DaoCoin`/`DaoBenefitPool`/`BeneficiaryBase`/`BenefitPoolBase`）。
- **销售渠道（PC only）**：去启用/禁用 UI；渠道列表改分页遍历（`getChannelsPaged` ≤20）；渠道方自提收益（`withdraw`/`pendingOf`）；展示全局口径（`totalAccrued`/`totalWithdrawn`）。
- **管理员面板（PC only，owner 可见）**：全面重写为实际存在的 `onlyRole(DEFAULT_ADMIN_ROLE)` 函数分组（分润率 / NFT SVG 升级 ×3 / Entropy 治理 / 金库补铸 / GLC recover / PARTNER 角色接线），并保留测试链 GLC mint/burn（仅测试链显示）。
- **刮刮卡 NFT SVG**：卡面/列表改读链上 `tokenURI`（base64 SVG），弃用前端手生成 `CardArtwork.jsx`/`cardArt.js`。
- **导航重构**：移动端底部导航 5 tab → 3 tab（彩票/刮刮卡/我的）；「我的」页路由 `/launch/mine`（迁 balance 逻辑、去 DAO 引用）；PC Header 加金库/渠道独立入口 + 管理员 owner-only。
- **合约改动（GreatLottoCore，唯一）**：`InvestmentPosition` 加 `ERC721Enumerable` + `listPositionsByOwner`/`getPositionsByOwner` 分页视图（前端仓位画廊枚举所需）。**BREAKING**：改 NFT ABI，须重同步 `InvestmentPosition.json`。

## Capabilities

### New Capabilities
- `investment-position-ui`: 投资仓位 NFT 的创建 / 画廊枚举 / 详情 / 领分润 / 退出（PC only）。
- `sales-vault-ui`: SalesVault（ERC4626）份额申购（受硬上限约束）/ 赎回 / 累积分润视图（PC only）。
- `sales-channel-ui`: 销售渠道分页列表 + 渠道方自提收益 + 全局口径（PC only）。
- `admin-console-ui`: 管理员面板，收敛为实际 DEFAULT_ADMIN_ROLE 函数 + 测试链 GLC mint/burn（PC only，owner 可见）。
- `scratchcard-onchain-svg`: 刮刮卡 NFT 卡面改读链上 tokenURI SVG。
- `app-navigation-restructure`: 移动端 3 tab + PC Header 菜单 + 「我的」路由迁移。

### Modified Capabilities
<!-- 无既有 spec 的 REQUIREMENTS 被修改：现有 specs 仅覆盖 async-draw，与本 change 正交。 -->

## Impact

- **interface（主改）**：删 `launch/dao/`；新建 `launch/vault/`；重写 `launch/lottery/investment/`、`launch/channel/`、`launch/management/`；改 `launch/scratchcard/` 卡面渲染；改导航 `bottomNav.js`/`template.js`；`launch/mine/` 真实页化。hooks：删 DAO/旧投资 7 个，新建 `SalesVault.js`/`InvestmentPosition.js`，改 `SalesChannel.js`/`PrizePool.js`/`ScratchCardNFT.js`。i18n 7 语言补串删 DAO。
- **GreatLottoCore（唯一合约改动）**：`InvestmentPosition.sol` + `IInvestmentPosition.sol` 加 Enumerable + 分页视图；`forge test` 回归 + 重同步 ABI。**合约改动必跑 `/security-review`**（`_update` 钩子涉及转移路径，须确认未破坏「Position 字段转让不重置」安全边界）。
- **依赖**：合约 ABI（`InvestmentPosition.json` / `PrizePool.json` / `SalesVault.json` / `SalesChannel.json`）+ `address.json` 已同步；本 change 唯一前置是 GreatLottoCore Enumerable 改动 + 重同步 ABI。
- **方案/计划**：[doc/contract-sync-renovation-design.md](../../../doc/contract-sync-renovation-design.md) / [doc/contract-sync-renovation-plan.md](../../../doc/contract-sync-renovation-plan.md)。
