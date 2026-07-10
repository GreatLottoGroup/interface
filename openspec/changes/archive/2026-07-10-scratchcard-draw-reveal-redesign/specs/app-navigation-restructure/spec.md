## MODIFIED Requirements

### Requirement: 刮刮卡子导航拆分 Mine + 路由改名

刮刮卡域子导航 SHALL 为 Buy Card / My Cards / Mint Card / Manage Cards 四项（**移除 My Tickets tab**，其职责并入 My Cards 的 Drawn filter）。`/launch/scratchcard/my-tickets` SHALL 保留为**客户端重定向 stub**（`router.replace('/launch/scratchcard/my-cards?tab=drawn')`），不再作为子导航入口；in-flight draws 与 pending payouts 均折入 My Cards（分别为 Drawing filter 与顶部待领取区），不再作为独立 tab。其余路由 segment 命名不变（`buy-card` / `mint-card` / `manage-cards`，`manage-cards/detail` 随父目录）。`Mint Card` 与 `Manage Cards` 子导航项 SHALL 在移动端隐藏。

#### Scenario: 刮刮卡子导航
- **WHEN** 用户进入刮刮卡域
- **THEN** 子导航显示 Buy Card / My Cards / Mint Card / Manage Cards（后两者移动端隐藏），不显示 My Tickets

#### Scenario: 旧 my-tickets 路由为重定向 stub
- **WHEN** 用户访问 `/launch/scratchcard/my-tickets`
- **THEN** 客户端重定向到 `/launch/scratchcard/my-cards?tab=drawn`；构建产物仍存在 `scratchcard/my-cards`，不存在 `scratchcard/mine`/`explore`/`issue`/`manage`
