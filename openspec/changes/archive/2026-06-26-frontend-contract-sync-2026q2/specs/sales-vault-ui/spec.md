## ADDED Requirements

### Requirement: 金库总览

前端 SHALL 提供 SalesVault 金库页（PC only，Header「金库」入口，所有连接用户可见），展示 `totalAssets`（累积销售分润）、`totalSupply`、单份额价值、我的份额 `balanceOf(me)` 与折算 `convertToAssets`。

#### Scenario: 展示金库与我的份额
- **WHEN** 已连接用户进入金库页
- **THEN** 前端读取并展示金库总资产、总份额、我的份额及其 GLC 折算值

### Requirement: 份额申购（受 1 亿硬上限约束）

前端 SHALL 在申购前查询 `maxMint(me)`（剩余可铸份额）。剩余为 0 时 SHALL 禁用申购入口并提示须先有人赎回。申购输入上限 SHALL 等于剩余可申购量（按资产则 ≤ `maxDeposit`），超出 SHALL 禁止提交。申购前 SHALL approve GLC 给金库。

#### Scenario: 份额已满禁用申购
- **WHEN** `maxMint(me)` 返回 0
- **THEN** 申购按钮置灰，提示「金库份额已满，须先有人赎回腾出额度」

#### Scenario: 输入超剩余额度
- **WHEN** 用户输入的 GLC 数量 > `maxDeposit(me)`
- **THEN** 前端标红提示并禁止提交

#### Scenario: 正常申购
- **WHEN** 有剩余份额且输入 ≤ maxDeposit
- **THEN** 前端确保 allowance 足够后调 `deposit(assets, me)`，成功后刷新剩余额度

### Requirement: 份额赎回

前端 SHALL 提供赎回入口，输入份额（≤ `balanceOf(me)`），用 `previewRedeem` 预览所得 GLC，调 `redeem(shares, me, me)`。

#### Scenario: 赎回预览与执行
- **WHEN** 用户输入欲赎回份额
- **THEN** 前端用 `previewRedeem` 展示预计所得 GLC；确认后调 `redeem`，成功后刷新份额

## REMOVED Requirements

### Requirement: DAO 分红页面与 executeBenefit
**Reason**: DAO 分红机制（GLDC 治理币 + DaoBenefitPool 主动分发 + 受益人列表）整体删除，改为 ERC4626 金库转入即增值。
**Migration**: 删除 `launch/dao/` 页面与 `DaoCoin`/`DaoBenefitPool`/`BeneficiaryBase`/`BenefitPoolBase` hooks；份额持有人改用金库 `redeem`/`withdraw` 按比例提走 GLC，无需 executeBenefit。
