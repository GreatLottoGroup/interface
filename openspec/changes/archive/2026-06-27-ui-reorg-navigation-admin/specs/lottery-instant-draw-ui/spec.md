## REMOVED Requirement: 浏览页池子与近期开奖（仅链上）

**Reason**: 彩票 Explore 页删除；池子读数移至 Issue 页（见下方新增的「Issue 页奖池概览」），Recent Draws 列表本次随 Explore 一并下线。
**Migration**: 用户改在 `/launch/lottery/buy-ticket` 顶部查看奖池概览（总奖池 / 头奖池）。原 Normal/Rolling/Debt 明细不再单独展示。

## ADDED Requirements

### Requirement: Issue 页奖池概览

`/launch/lottery/buy-ticket` 顶部 SHALL 展示奖池概览卡：总奖池 = `getContractPool()` + `getTotalPoolRemaining()`（复用 `usePrizePool`，与投资页同一取数）；头奖池 = 总奖池 × 40%（前端计算，纯展示）。取数失败为 best-effort（不阻塞发行流程）。

#### Scenario: Issue 页奖池读数
- **WHEN** 用户打开彩票 Issue 页
- **THEN** 顶部展示总奖池（合约奖池 + 仓位剩余奖池）与头奖池（总奖池 40%）

### Requirement: 我的页精简为票列表

`/launch/lottery/my-tickets` SHALL 仅展示用户彩票列表（标题 My Ticket），SHALL NOT 再含 My Coins（GLC 余额/兑换）与 My Channel 两个 tab。GLC 余额与兑换统一落在顶级 `/launch/mine`。

#### Scenario: 彩票我的页
- **WHEN** 用户打开 `/launch/lottery/my-tickets`
- **THEN** 只展示票列表，无 GLC 兑换与渠道 tab

### Requirement: 投资新建仓位卡去池子展示

`/launch/lottery/open-position` 新建仓位卡 SHALL NOT 展示 Contract Pool / Total Pool Remaining 两个指标（该信息已在 Issue 页奖池概览体现）。

#### Scenario: 新建仓位卡
- **WHEN** 用户查看投资新建仓位卡
- **THEN** 不显示 Contract Pool / Total Pool Remaining
