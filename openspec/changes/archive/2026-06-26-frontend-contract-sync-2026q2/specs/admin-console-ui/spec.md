## ADDED Requirements

### Requirement: 管理员面板按合约分组

前端 SHALL 全面重写管理员面板（PC only，沿用 `management/template.js` 的 `isOwner` 路由门 + `ownerNav` 注入），只暴露实际存在的 `onlyRole(DEFAULT_ADMIN_ROLE)` 函数，分组为：分润率（两个 PrizePool `setSellBenefitRate`）、NFT SVG 升级（ScratchCardNFT/GreatLottoNFT `changeNFTSVGAddress` + InvestmentPosition `changeSVGAddress`）、Entropy 治理（`setEntropyProvider`/`setCallbackGasLimit`/`setEntropyTimeout`）、金库补铸（SalesVault `adminMint`）、GLC 维护（`recover`）、PARTNER 角色接线（`grantRole`/`revokeRole`）。

#### Scenario: owner 访问面板
- **WHEN** owner 账户进入 `/launch/management`
- **THEN** 渲染上述各分组面板，每组调对应 admin 函数

#### Scenario: 非 owner 拦截
- **WHEN** 非 owner 账户访问 `/launch/management`
- **THEN** 显示 Owner only 拦截（合约 onlyRole 仍是最终权限来源）

#### Scenario: PARTNER 角色须填合约地址
- **WHEN** 在 PARTNER 角色接线分组授权
- **THEN** 表单提示须填合约地址（`grantRole` 被 override 为只授合约非 EOA）

### Requirement: 测试链 GLC mint/burn 保留且限测试链

前端 SHALL 保留测试链 GLC 铸造/销毁（`GreatLottoCoinTest.mintFor`/`burnFrom`），且仅在测试网络 chainId（31337/84532/421614）显示，主网（8453/42161）隐藏。

#### Scenario: 测试链显示 mint/burn
- **WHEN** 当前链为测试网络
- **THEN** 管理员面板显示 GLC mint/burn 入口

#### Scenario: 主网隐藏 mint/burn
- **WHEN** 当前链为主网
- **THEN** mint/burn 面板不渲染

## REMOVED Requirements

### Requirement: DAO/治理币管理面板
**Reason**: DAO 机制删除，相关 admin 面板（daoM/govCoinM）无对应合约函数。
**Migration**: 删除 `management/components/daoM.js`/`govCoinM.js`，改为上述实际 admin 函数分组。
