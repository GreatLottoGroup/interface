## MODIFIED Requirements

### Requirement: 创建投资仓位

前端 SHALL 提供创建仓位入口（PC only），用户选币种（GLC/USDC）+ 输入金额后调 `PrizePool.investmentDeposit(token, amount, deadline)`，铸出一枚仓位 NFT。提交前 SHALL 先 approve 该币种给 PrizePool 地址。新建仓位卡 SHALL NOT 再展示 `getContractPool()` / `getTotalPoolRemaining()` 两个全局池指标（该信息移至彩票 Issue 页的奖池概览，见 lottery-instant-draw-ui）。

#### Scenario: 成功创建仓位
- **WHEN** 用户在 PC 端投资页选定币种、输入正额、确认
- **THEN** 前端先确保 allowance ≥ 金额（不足则 approve），再调 `investmentDeposit`，成功后提示并刷新「我的仓位」

#### Scenario: 新建仓位卡不展示全局池
- **WHEN** 投资新建仓位卡加载
- **THEN** 不显示 Contract Pool / Total Pool Remaining，仅保留币种选择 / 金额输入 / 风险提示
