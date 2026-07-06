## MODIFIED Requirements

### Requirement: 管理员面板按合约分组

前端 SHALL 把管理员面板（PC only，沿用 `management/template.js` 的 `isOwner` 路由门 + `ownerNav` 注入）从单一长页拆为 **8 个 URL 子路由**，由 `management/layout.js` 渲染子导航 tab 条，owner 守卫由 `management/template.js` 自动覆盖全部嵌套子路由。子路由及内容：
- `benefit-vault` — 分润率（两个 PrizePool `setSellBenefitRate`）+ 金库补铸（SalesVault `adminMint`）
- `nft-svg` — NFT SVG 升级（ScratchCardNFT/GreatLottoNFT `changeNFTSVGAddress` + InvestmentPosition `changeSVGAddress`）
- `entropy` — Entropy 治理（`setEntropyProvider`/`setCallbackGasLimit`/`setEntropyTimeout`）
- `coin` — GLC 维护（`recover`）+（测试链）GLC mint/burn
- `channel` — 渠道分润/提取明细管理视图
- `lottery` — 投资仓位列表（按 owner 查询）
- `scratchcard` — 暂停/停止卡列表（**全局按状态查询**）
- `partner` — PARTNER 角色接线（`grantRole`/`revokeRole`）

`/launch/management` 索引路由 SHALL 渲染 benefit-vault 内容（静态导出下不用 server `redirect()`）。

#### Scenario: owner 访问面板
- **WHEN** owner 账户进入 `/launch/management` 或任一子路由
- **THEN** 渲染子导航 tab 条与对应分组面板，每组调对应 admin 函数

#### Scenario: 子路由可深链接
- **WHEN** owner 直接访问 `/launch/management/entropy` 等子路由
- **THEN** 该子页独立渲染，owner 守卫生效

#### Scenario: 非 owner 拦截
- **WHEN** 非 owner 账户访问任一管理子路由
- **THEN** 显示 Owner only 拦截（合约 onlyRole 仍是最终权限来源）

## ADDED Requirements

### Requirement: 管理暂停/停止卡视图（全局按状态）

管理 `scratchcard` 子路由 SHALL **全局**列出全平台已 create 的暂停/停止卡，经 `ScratchCard.getCardOverviewsByStatus(Paused, …)` 与 `getCardOverviewsByStatus(Stopped, …)` 两趟服务端分页（各翻页至 `nextCursor >= totalCards()` 耗尽）拼接结果，列出 Card / Name / Status / Remaining / Supply / Price（GLC 整数枚按 decimals 格式化）。SHALL NOT 要求输入 creator 地址、SHALL NOT 依赖 `balanceOfCardsByCreator` + `tokenOfCreatorByIndex` 的 by-creator 枚举（该路径只能看单一发行人、看不到全平台）。翻页终止 SHALL 仅依据 `nextCursor`（返回条数 < limit 不代表结束）。RPC 失败 SHALL 展示错误提示。

#### Scenario: 全局查停售卡
- **WHEN** owner 打开管理 scratchcard 子页并加载
- **THEN** 列出全平台所有暂停/停止卡（不限单一 creator），active 卡排除（在公开 Explore 展示）

#### Scenario: Paused 与 Stopped 两趟互斥拼接
- **WHEN** 前端分别拉 `Paused`（`paused && !stopped`）与 `Stopped`（`stopped`）两档
- **THEN** 两档结果互斥无重复，拼接即「非 active 全集」，无需客户端去重

## REMOVED Requirements

### Requirement: 管理暂停/停止卡视图（按 creator）
**Reason**: 管理面板诉求是「运营看**全平台**需关注的下架/停售卡」，by-creator 枚举（`balanceOfCardsByCreator` + `tokenOfCreatorByIndex`）结构上只能看单一发行人，做不到全局。合约 change `card-status-paged-query` 新增的全局按状态分页查询使全局视图成为可能，故此 by-creator 要求由上方「管理暂停/停止卡视图（全局按状态）」取代。
**Migration**: `scratchcardAdmin` 组件从「输 creator 地址 → by-creator 枚举 → 客户端筛 paused/stopped」改为 `listCardOverviewsByStatus(Paused)` + `listCardOverviewsByStatus(Stopped)` 两趟全局分页拼接，去掉 creator 地址输入（详见本 change tasks §5）。列表列（Card/Name/Status/Remaining/Supply/Price）不变。
