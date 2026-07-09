## Why

销售渠道靠 `?chn=<id>` 归因，但该参数**只活在 URL 里**：站内导航全走 `next/link <Link>`，App Router 的 `<Link>` 默认不保留 query，用户从带 `?chn=1` 的落地页点任意一跳参数即丢，购买时 `channelId` 回落 `0`，**归因断链**。两条购买流（彩票 [channel.js:17](../../../src/app/launch/lottery/buy-ticket/components/channel.js#L17)、刮刮卡 [card/page.js:71](../../../src/app/launch/scratchcard/card/page.js#L71)）还各自 inline 解析、类型分叉（`Number 0` vs `BigInt 0n`）。同时渠道方注册后**没有可复制的推广链接**。

完整设计（含独立对抗性 review，verdict = PROCEED WITH CHANGES，3 个 MAJOR 已折入）：[doc/channel-attribution-design.md](../../../doc/channel-attribution-design.md)。

## What Changes

- **归因持久化层**：站点级 `<ChannelCapture/>`（root layout，无 wagmi，只把合法 `?chn` 写 localStorage）+ `/launch` 的 `ChannelAttributionProvider`（有 wagmi，做链上校验 + TTL + 类型统一）。Provider **自给自足**：自己反应式读当前 URL 的 `?chn`（URL 优先，storage 兜底），根除「capture 写 / provider 读」的首帧竞态。
- **归因策略**：last-touch（有效 `chn` 覆盖已存）+ 30 天滑动 TTL + 无参保持存储；导航/刷新/关标签重开/跨产品都不丢。
- **校验是防 revert 硬需求**：未注册的非零 `channelId` 打进合约会 `SalesChannelInvalid` revert（`PrizePoolBase`）；读路径 MUST 把未知 id gate 成 `0n` 再进 `buyParam`/`issueParam`。
- **推广链接展示 + 一键复制**（我的渠道页）：3 条带参链接（首页 `${origin}?chn=<id>` / 彩票购买 / 刮刮卡购买），`navigator.clipboard` + toast，带降级。
- **购买页弱化展示**：无背景极简 `channelTag`（喇叭 + 截断名称 + `#id`，`text-fg-muted`），仅 `channelId>0n` 渲染，两条流共用；且**展示 ↔ 实际归因一致**（所见即所归）。
- **两条购买流统一**：改吃 `useChannelAttribution()`，删 inline 解析，`channelId` 统一 `BigInt`。
- **无合约 / ABI / 跨仓改动**（纯前端）。

## Capabilities

### Modified Capabilities
- `sales-channel-ui`:
  - MODIFY 「我的渠道（注册 / 改名 / 自提收益）」— 已注册区新增**推广链接展示 + 一键复制**。
  - ADD 「渠道归因跨导航持久化」— capture + provider、last-touch、30d TTL、校验防 revert、类型统一。
  - ADD 「购买页渠道弱化展示与展示↔归因一致」— 共用 `channelTag`，仅有渠道时渲染，显示的渠道即会归因的渠道。

## Impact

- **新增**：`src/app/lib/channelAttribution.js`（存取纯函数 + TTL）、`src/app/components/channelCapture.js`（站点级捕获）、`src/app/launch/hooks/channelAttribution.js`（Provider + `useChannelAttribution()`）、`src/app/launch/components/channelTag.jsx`（弱化 tag，`data-testid="channel-tag"`）。
- **修改**：`src/app/layout.js`（挂 `<Suspense><ChannelCapture/></Suspense>`）、`src/app/launch/layout.js`（挂 Provider，`useSearchParams` 部分包 Suspense）、`lottery/buy-ticket/{components/channel.js,components/issue.js,page.js}`、`scratchcard/card/page.js`（改吃 hook + 换 tag）、`channel/components/myChannel.js`（推广链接）、`messages/*.json`（7 语言新 key）。
- **测试**：Vitest 单测（`channelAttribution` lib / `useChannelAttribution` / `ChannelTag`）；新 e2e 覆盖导航不丢参、展示↔链上一致、自然流量无 tag、导航后仍显示；e2e helper 已有 `channelIdOf`/`#${chnId}` readback 可复用。
- **无合约、ABI、跨仓影响。** 现有 `GreatLotto.test.jsx` 直传 `channelId: 0` 绕过 hook，不受 BigInt 统一影响。
