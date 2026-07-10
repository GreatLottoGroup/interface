## Why

刮刮卡开奖体验分散且职责错位：购买页（card 详情）同时承载「买 / 买并开 / 开已持有卡 / 在途恢复」，而 my-cards（持卡）与 my-tickets（奖票）割裂成两个 tab，开奖只是「一键开 min(balance,10)」无张数选择、无仪式感；奖票用刮层盖住已开出的金额（结果其实早已链上确定）。本次把开奖流程收敛到 my-cards、参考彩票三态列表重做，并把刮开手势前移为「发起开奖的仪式」。纯前端改造，不动合约 / ABI / 跨仓。

设计与取舍详见 `interface/doc/scratchcard-draw-reveal-redesign.md`（已过一轮对代码的对抗式方案 review，14 项确认问题已回填）。

## What Changes

- **购买页收敛**：card 详情页只保留「购买」与「购买后立即开奖（buyAndDraw，不加刮开手势）」；**移除**「开已持有卡」按钮与在途进度 / 手动揭示 / 重试恢复 UI。buyAndDraw 的在途记录改用共享 `addPending` 直写 localStorage 桶，交接给 my-cards（购买页不再挂 `useDrawWatcher`）。
- **合并 my-cards + my-tickets → 单一 my-cards hub**，filter = **waiting / Drawing / Drawn**（无 ALL）。三态映射到三个互不相交的数据源：waiting=持有的 Card（balance>0）、Drawing=在途开奖 seq（watcher）、Drawn=已铸出的 Ticket NFT。
- **开奖手势（DrawGate）**：在 waiting 对某张卡选张数（全开 / 手输，上限 10）→ 单个 `ScratchOverlay` 手势（`ScratchOverlay` 作纯手势探测器，children 仅静态卡面）→ 刮开触发整批 `draw(tokenId, N)`；`submittedRef` 幂等守卫（onReveal 视为 at-least-once），失败经 bump `key` 重挂载再刮。
- **状态门禁**：paused / stopped 卡禁用开奖入口并给出理由（否则 `burnCardForDraw` 必 revert）。
- **自动切 tab**：买→waiting、买并开→drawing、waiting 刮开发起→drawing、回调完成→drawn（**有条件**：仅当用户仍停留在 drawing tab 且无其他在途 seq）。
- **Drawn 展示 NFT**：Drawn 态用 `NftSvgImage` 渲染 Ticket 的链上 NFT（点击放大），**不再用刮层盖奖金**。
- **所有 NFT 可点开放大**：waiting / DrawGate / Drawn 三处统一走带灯箱的 `NftSvgImage`。
- **导航**：刮刮卡子导航去掉 `my-tickets` tab；旧 `/scratchcard/my-tickets` 保留客户端重定向 stub → `my-cards?tab=drawn`。
- **抽取共享 `QuantityStepper`**（从 card 页内联抽出，card 页与 DrawGate 复用）。
- **测试**：新增 DrawGate / WaitingCardCard / cardHubStatus / DrawnTicketCard 单测；更新 e2e（08/09/16/17 + 自动切 tab / NFT 放大），埋定 testid 契约。

## Capabilities

### New Capabilities
<!-- 无新增能力：本次是既有 draw-recovery / navigation 能力的重排与增强 -->

### Modified Capabilities
- `scratchcard-draw-recovery`: 开奖 / 恢复 / My Card / My Ticket 相关需求整体重排——购买页去开奖流程、my-cards 与 my-tickets 合并为三态（waiting/Drawing/Drawn）hub、新增 DrawGate 刮开手势与张数选择、状态门禁、动作驱动自动切 tab、Drawn 改 NFT 展示（去刮层）、drawnKey 自动刷新的正确性约束（forget-after-confirm、filterRef、last-in-flight 门）。
- `app-navigation-restructure`: 刮刮卡子导航移除 `my-tickets` tab；`/scratchcard/my-tickets` 变客户端重定向 stub（构建产物路由随之调整）。

## Impact

- **改**：`scratchcard/layout.js`（去 my-tickets nav）、`scratchcard/card/page.js`（收敛 + 抽 QuantityStepper + buyAndDraw 直写落库 + 自动切 tab）、`scratchcard/my-cards/page.js`（改薄壳 → CardHub，`git mv .js→.jsx`）。
- **新增**：`my-cards/components/{CardHub,WaitingCardCard,DrawGate,DrawnTicketCard}.jsx`、`my-cards/lib/cardHubStatus.js`、`scratchcard/components/QuantityStepper.jsx` + 对应 `__tests__`。
- **迁移 / 删除**：`scratchcard/my-tickets/page.js` → 重定向 stub；`PendingPayouts` 迁入 CardHub；`MyTickets` 逻辑并入 drawn 分支；`ScratchOverlay` 在 my-tickets 的用法删除（组件本身不动）。
- **i18n**：7 语言 `messages/*.json` 补 `ScratchCard.mine.filter*` / `mine.drawGate.*` / 空态键；`Nav.myCards` 文案调整、删 `Nav.myTickets`。
- **测试**：单测 4 个新文件 + e2e 更新（08/09/16/17 + 新增自动切 tab / NFT 放大断言；13/18 经核对基本不受影响）。
- **不动**：合约 / ABI、`useDrawWatcher` / `useDrawActions` / `useEntropyFee` / `rpcChunk` / `ScratchOverlay` 组件、`buy-card`(Explore) / `mint-card` / `manage-cards`。
- **无跨仓、无链上、无 breaking**（对外只是前端路由与页面结构变化 + 一个客户端重定向 stub）。
