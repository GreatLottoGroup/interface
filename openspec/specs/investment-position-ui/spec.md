# investment-position-ui Specification

## Purpose
TBD - created by archiving change frontend-contract-sync-2026q2. Update Purpose after archive.
## Requirements
### Requirement: 创建投资仓位

前端 SHALL 提供创建仓位入口（PC only），用户选币种（GLC/USDC）+ 输入金额后调 `PrizePool.investmentDeposit(token, amount, deadline)`，铸出一枚仓位 NFT。提交前 SHALL 先 approve 该币种给 PrizePool 地址。新建仓位卡 SHALL NOT 再展示 `getContractPool()` / `getTotalPoolRemaining()` 两个全局池指标（该信息移至彩票 Issue 页的奖池概览，见 lottery-instant-draw-ui）。

#### Scenario: 成功创建仓位
- **WHEN** 用户在 PC 端投资页选定币种、输入正额、确认
- **THEN** 前端先确保 allowance ≥ 金额（不足则 approve），再调 `investmentDeposit`，成功后提示并刷新「我的仓位」

#### Scenario: 新建仓位卡不展示全局池
- **WHEN** 投资新建仓位卡加载
- **THEN** 不显示 Contract Pool / Total Pool Remaining，仅保留币种选择 / 金额输入 / 风险提示

### Requirement: 我的仓位画廊

前端 SHALL 枚举当前账户持有的仓位 NFT 并以卡片画廊展示，每张卡渲染链上 SVG 缩略图与角标（ALIVE/FROZEN、ROI）。枚举 SHALL 用单个分页视图 `InvestmentPosition.getPositionsByOwner(owner, offset, limit)`（limit ≤ 20）一次性取回 `(ids, positions)` 成对结果（`ids[i]` ↔ `positions[i]`），无需二次按序对齐。

#### Scenario: 列出我的仓位
- **WHEN** 已连接钱包的用户进入投资页
- **THEN** 前端调 `getPositionsByOwner` 一次拿到 tokenId + 账本成对列表，逐张解 `tokenURI` 取链上 SVG 渲染缩略图

#### Scenario: 无仓位
- **WHEN** 用户未持有任何仓位
- **THEN** 画廊显示空态文案，不报错

### Requirement: 仓位详情与操作

前端 SHALL 提供仓位详情视图，展示完整账本字段（principal / poolRemaining / accruedBenefit / paidBenefit÷benefitCap 进度 / 持有天数 / ROI / alive）+ 大图链上 SVG，并提供 `claimBenefit` 与 `investmentRedeem` 操作。

#### Scenario: 领取分润
- **WHEN** 用户在仓位详情点击「领分润」且 accruedBenefit > 0
- **THEN** 前端调 `claimBenefit(positionId)`，成功后刷新

#### Scenario: 退出仓位
- **WHEN** 用户在仓位详情点击「退出」
- **THEN** 前端调 `investmentRedeem(positionId, deadline)`，成功后仓位从画廊移除

