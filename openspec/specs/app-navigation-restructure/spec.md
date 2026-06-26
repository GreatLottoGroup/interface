# app-navigation-restructure Specification

## Purpose
TBD - created by archiving change frontend-contract-sync-2026q2. Update Purpose after archive.
## Requirements
### Requirement: 移动端底部导航 3 tab

前端 SHALL 把移动端底部导航从 5 tab 收敛为 3 tab：彩票 / 刮刮卡 / 我的（`/launch/mine`）。SHALL 删除 DAO、渠道两个 tab。

#### Scenario: 移动端导航
- **WHEN** 移动端用户查看底部导航
- **THEN** 只显示彩票、刮刮卡、我的 3 个入口，第三个指向 `/launch/mine`

### Requirement: 「我的」页路由迁移

前端 SHALL 把「我的」页落在 `/launch/mine`，由现 redirect stub 替换为真实页，迁入 balance 的余额/资产逻辑并去除 `DaoBenefitPool` 引用。旧 `/launch/balance` SHALL 改为 redirect 到 `/launch/mine`。

#### Scenario: 我的页展示资产
- **WHEN** 用户访问 `/launch/mine`
- **THEN** 展示钱包 GLC/USDC 余额，无 DAO 池余额引用

#### Scenario: 旧 balance 路由重定向
- **WHEN** 用户访问 `/launch/balance`
- **THEN** 重定向到 `/launch/mine`

### Requirement: PC Header 菜单

PC 端 Header SHALL 包含：彩票 / 刮刮卡 / 我的 / 金库 / 渠道（所有连接用户可见）+ 管理员（仅 owner 可见，沿用 `ownerNav` 注入）。投资仓位入口在彩票域下 `/launch/lottery/investment`（PC only），移动端无入口。

#### Scenario: 普通用户菜单
- **WHEN** 非 owner 已连接用户查看 PC Header
- **THEN** 显示彩票/刮刮卡/我的/金库/渠道，不显示管理员

#### Scenario: owner 菜单
- **WHEN** owner 已连接用户查看 PC Header
- **THEN** 在上述基础上额外显示管理员入口

