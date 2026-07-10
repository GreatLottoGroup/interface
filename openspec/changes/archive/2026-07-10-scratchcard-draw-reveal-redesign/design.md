## Context

刮刮卡前端现状（`interface/src/app/launch/scratchcard/`）：card 详情购买页同时承载买 / 买并开 / 开已持有卡 / 在途恢复；my-cards 与 my-tickets 是两个割裂 tab，开奖是「一键开 min(balance,10)」无张数选择；奖票用 `ScratchOverlay` 刮层盖住其实早已链上确定的金额。

彩票（`lottery/my-tickets`）已完成三态列表重设计（`waiting/Drawing/Drawn`，NFT 展示 + watcher 自动刷新），是本次的直接先例——但刮刮卡是 **ERC6909 三实体模型**（Card / 在途开奖 seq / Ticket），与彩票「单 NFT + drawState 状态机」不同，三态映射方式必须不同。

完整设计与代码事实核对见 `interface/doc/scratchcard-draw-reveal-redesign.md`（已过一轮对抗式方案 review，14 项确认问题已回填本设计）。

## Goals / Non-Goals

**Goals:**
- 购买页只买（含买并开，不加刮开手势）；开奖流程整体收敛到 my-cards。
- my-cards + my-tickets 合并为单一 hub，filter = waiting / Drawing / Drawn（无 ALL）。
- 开奖前置刮开手势（选张数 → 单个刮层手势 → 触发整批 draw），仪式感对齐物理刮刮卡。
- Drawn 展示链上 Ticket NFT（可放大），去刮层。
- 动作驱动自动切 tab；所有 NFT 可点开放大。

**Non-Goals:**
- 不改任何 Solidity 合约 / ABI / 跨仓。
- 不改发行侧（mint-card / manage-cards）与 Explore 目录（buy-card）列表逻辑。
- 不重写 `useDrawWatcher` / `useDrawActions` / `useEntropyFee` / `rpcChunk` / `ScratchOverlay` 组件（仅迁移调用点）。

## Decisions

### D-三实体分桶（非单列表推导）
彩票一条列表按 `drawState + watcher` 推导三态；刮刮卡三态是**三个互不相交的数据源**：waiting=持有 Card（`balanceOfCards`）、Drawing=`watcher.watched.filter(!drawn)`、Drawn=Ticket（`balanceOfTickets`/`getTicket`）。draw 请求阶段即 `burnCardForDraw` 销 Card，故一张卡被开即离开 waiting → 进 Drawing → 回调铸 Ticket 进 Drawn，天然分离。filter 直接切数据源，不做单列表推导。**备选**（照搬彩票单列表推导）不适用——无单一 NFT 承载状态。

### D1 buyAndDraw 不加刮开手势（已锁）
买并开是一笔交易的快车道，无法在单笔交易中插手势；刮开仪式集中在 my-cards 开已持有卡。

### D2 单个刮层手势触发整批（已锁）
一次开 N 张用单个 `ScratchOverlay` 触发 `draw(tokenId, N)`，对齐合约单笔多张，文案「刮开开奖 × N」。**备选**（N 个逐张刮层）交互冗长、无逐张语义。

### D-ScratchOverlay 作纯手势探测器（review F2）
`ScratchOverlay` 无 reset API、`onReveal` 在「揭示 children」之后触发且只触发一次（仅 unmount 清）。故：children 仅放静态卡面（不放「开奖中」，否则刮开瞬间 tx 未 resolve 就显示）；「开奖中」由 DrawGate 自管；失败经 bump `key` 重挂载再刮（唯一不改组件 API 的复位方式）。**备选**（给 ScratchOverlay 加 reset prop）违反「组件不改」Non-goal，且 key-remount 已足够。

### D-幂等守卫（review F7）
`ScratchOverlay` 在 `setRevealed` updater 内触发副作用（非纯），StrictMode 下可能双触发。DrawGate 用 `submittedRef` 幂等守卫，`onReveal` 视为 at-least-once，避免重复付 entropy fee + 重复 burn。

### D-buyAndDraw 无 watcher 落库（review §5 + F12）
`addPending(prefix, chainId, address, entry)` 是纯导出函数，购买页经绑定闭包直写 localStorage（同步，先于 `router.push`），my-cards 挂载 `readPending` 读同桶——无需在购买页挂 `useDrawWatcher`，购买页零开奖进度 UI。persist 返回 null（回执解码失败）时软提示并跳 `?tab=drawn`。

### D-状态门禁（review F9）
WaitingCardCard 依 `getCardStatus` 门禁开奖入口；paused/stopped 禁用并给理由，否则 `burnCardForDraw` 必 revert。同时修复现 my-cards 同源缺陷。

### D-自动切 tab 有条件（review F6/F10）
回调完成切 drawn 用 `filterRef`（不从 effect 闭包读 filter，避免陈旧值）+ last-in-flight 门（多张并发时首张完成不抢焦点）。deps 保持 `[drawnKey]`。这是净新增行为（彩票 drawnKey effect 不 setFilter）。

### D-forget 晚于票确认（review F11）
`drawnKey` effect 顺序：invalidate → 重拉 drawn → 确认票在列表 → 才 `forget(seq)`；重拉失败保留 seq、不清空 drawn 列表。scratchcard 无 ALL filter 兜底，已结算 seq 不能掉进无桶空隙。不照搬彩票 `drawState===NONE` 自动 GC（在途窗口无独立 per-seq 见证），依赖已有手动 forget（review F13）。

### D-共享 QuantityStepper（review F3）
从 `card/page.js:648` 内联抽到 `scratchcard/components/QuantityStepper.jsx`，card 页与 DrawGate 复用；不从 page.js export（App Router page 不宜导出共享 UI）。

## Risks / Trade-offs

- [onReveal at-least-once / StrictMode 双发] → DrawGate `submittedRef` 幂等；单测在 StrictMode wrapper 下断言只发一次。
- [paused/stopped 卡引导刮开后必 revert] → 入口状态门禁 + 理由文案。
- [缓存滞后：开卡后仍在 waiting / 回调完 Drawn 不出票] → 开奖成功 `invalidateContractReads` + waiting 乐观扣减；drawnKey effect 强制刷新。
- [已结算 seq 掉进无桶空隙] → forget 晚于票确认 + 重拉失败保留 seq、不清空列表。
- [多张并发开奖首张完成抢焦点] → last-in-flight 门 + filterRef。
- [死循环回归] → 新子组件从 props 取 hook 实例，不重复 `useScratchCard*`（`useStableApi` 约定）。
- [静态导出无服务端 redirect] → 旧 my-tickets 用客户端 `router.replace` stub。
- [drawn bonus 整枚 vs wei 尘埃] → `bonus × 10**dec` 再 `formatAmount`，`drawn-ticket-award` 测点防回归。

## Migration Plan

分阶段（可逐段验证）：P0 导航 + my-cards 薄壳 + CardHub 三源 + filter（drawing/drawn 搬现有逻辑）+ 旧 my-tickets stub；P1 购买页收敛 + 抽 QuantityStepper + buyAndDraw 直写落库 + 自动切 tab；P2 DrawGate（张数 + 纯手势 + 幂等 + key 重挂载）+ 状态门禁 + 乐观扣减；P3 DrawnTicketCard（NftSvgImage，去刮层）+ testid 埋点；P4 drawnKey 正确性（filterRef / forget-after-confirm / last-in-flight）+ null 兜底；P5 i18n 7 语言 + 单测 + e2e 至绿。

回滚：纯前端，git revert 分支即可；无链上 / 数据迁移。

## Open Questions

- **需求 9 的「回调完成自动切 drawn」采用了有条件护栏**（仅当用户仍在 drawing 且无其他在途 seq），而非字面无条件切换——这是 review F6 的建议，属更稳妥的 UX。如需字面无条件切换（任何 tab 都切、仅在 DrawGate 手势进行中抑制），实现为小改动，待确认。
- Drawn filter 内是否保留「仅中奖」二级筛选：默认保留（复用现 my-tickets all/winning 低成本），非硬需求。
