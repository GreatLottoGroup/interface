## 1. 归因存取纯函数（test-first）

- [x] 1.1 写 `src/app/lib/__tests__/channelAttribution.test.js`：`writeChannelAttribution` last-touch 覆盖 + 刷新 ts；`readChannelAttribution` 命中 / 非正整数忽略返回 null / 30d 过期 removeItem 返回 null；`clearChannelAttribution`；localStorage 抛错静默降级（try/catch）；`typeof window` SSR 守卫。
- [x] 1.2 实现 `src/app/lib/channelAttribution.js`：`KEY='channel-attribution'`、`TTL_MS=30d`、`read/write/clear`，复用 `lib/pendingDraws.js` 的 window 守卫 + try/catch house style；用 `Date.now()`（前端运行时正常）。使 1.1 通过。

## 2. 站点级捕获

- [x] 2.1 新增 `src/app/components/channelCapture.js`（`'use client'`，返回 null）：`useSearchParams().get('chn')`，合法正整数 → `writeChannelAttribution(n)`；`useEffect` 依赖 `[sp]`。
- [x] 2.2 `src/app/layout.js` 在 `<body>` 挂 `<Suspense fallback={null}><ChannelCapture/></Suspense>`（静态导出下 `useSearchParams` 消费方必须在 Suspense 边界）。

## 3. 归因 Provider + hook（test-first）

- [x] 3.1 写 `src/app/launch/hooks/__tests__/channelAttribution.test.jsx`：storage/URL 命中 → 校验有效 → 返回 `BigInt` id + `channelData{id,addr,name}`；零地址 → `0n` + null + `clearChannelAttribution`；`getChannelById` read 抛错 → `0n` 且**不清**存储；URL 优先于 storage；context value 引用在同解析结果下稳定（防循环）。
- [x] 3.2 实现 `src/app/launch/hooks/channelAttribution.js`：`ChannelAttributionProvider` + `useChannelAttribution()`。原始 id = URL(`useSearchParams`) 优先、`readChannelAttribution()` 兜底；URL 合法则 `writeChannelAttribution` 刷新 last-touch（幂等）；`getChannelById(rawId)` 校验（依赖 react-query 缓存，不自建）；结果映射按 D4；**`useMemo` 包 value + 仅变化时 `setChannelData`**（D5）。
- [x] 3.3 `src/app/launch/layout.js` 挂 `<ChannelAttributionProvider>`（在 wagmi/RainbowKit provider 内）；Provider 内 `useSearchParams` 部分置于 `<Suspense>` 下。

## 4. 购买页弱化展示（共用组件）

- [x] 4.1 新增 `src/app/launch/components/channelTag.jsx`：入参 `channelId`(bigint) + `channelData`；`channelId>0n && channelData` 才渲染；无背景 `inline-flex text-xs text-fg-muted`，lucide `Megaphone` size12 + 截断名称(`max-w-[8rem]`) + `#id`；`title` 全名；`data-testid="channel-tag"`。
- [x] 4.2 写 `src/app/launch/components/__tests__/channelTag.test.jsx`：`0n` 不渲染；`>0n` 渲染名称/`#id` 且 `title` 含全名。
- [x] 4.3 刮刮卡 `scratchcard/card/page.js`：删 inline `useSearchParams('chn')` 解析（L71/136-157）与旧横幅（L507-514），改吃 `useChannelAttribution()`，`buyParam.channelId` 取自 hook；标题行右上角放 `<ChannelTag/>`。
- [x] 4.4 彩票 `lottery/buy-ticket/`：`components/channel.js` 删 inline 解析改为 `<ChannelTag/>`（或整合进页面），`page.js` 的 `channel` state 改由 `useChannelAttribution()` 供给，`components/issue.js` 的 `issueParam.channelId` 取 hook 值（`Number(channelId)`）。删除只在 mount 读一次的 `useEffect([])`。

## 5. 我的渠道推广链接 + 复制

- [x] 5.1 `channel/components/myChannel.js`：`isRegistered` 区（withdraw 按钮后）新增「推广链接」块，3 条 `${origin}?chn=<id>` / `${origin}/launch/lottery/buy-ticket?chn=<id>` / `${origin}/launch/scratchcard/buy-card?chn=<id>`（`origin` 用 `window.location.origin`，`typeof window` 守卫）。
- [x] 5.2 每行只读文本 + 复制按钮（lucide `Copy`/`Check`）：`navigator.clipboard.writeText` 成功 → `setGlobalToast({status:'success',subTitle,message:toastCopied})`，失败或无 clipboard → textarea+`execCommand('copy')` 降级，再失败 → error toast。

## 6. i18n

- [x] 6.1 `messages/en.json` 新增：`Channel.myChannel` 推广链接区块 key（标题 / 3 链接标签 / 复制按钮 / `toastCopied` / `toastCopyFailed`）与 `channelTag` 的 label/复用文案。
- [x] 6.2 镜像到其余 6 语言（en 文案作占位，deep-merge fallback 覆盖缺口）。

## 7. E2E

- [x] 7.1 新增 `e2e/1x-channel-attribution.spec.js`（编号顺延）：
  - 场景A「导航不丢参」：带 `?chn=1` 落地刮刮卡目录 `buy-card` → **点真实的目录→逐卡 `<Link>`**（`buy-card/page.js:213/279` → `card?tokenId=...`，该 Link 不带 chn）跳到 `card` 购买页（禁用 `page.goto` reload —— reload 会保留 localStorage 反而测不出客户端导航掉参的 bug）→ 购买 → `channelIdOf` 断言链上仍 `1`。
  - 场景B「展示↔链上一致」：先断言购买页 `channel-tag` 文本含 `#1` 与渠道名 → 购买 → readback 链上 `channelId===1`。
  - 场景C「自然流量无 tag」：**先清 localStorage** + 不带 `?chn` → 断言 `channel-tag` 不存在 → 购买后链上 `channelId===0`。
  - 场景D「导航后仍显示」：带 `?chn=1` → `<Link>` 跳另一产品页 → 断言该页 `channel-tag` 仍显示 `#1`。
  - 隔离：每个渠道用例独立 browser context 或显式清 storage，防持久归因跨用例串味。
- [x] 7.2 我的渠道页断言推广链接文本含 `?chn=<id>` 且复制按钮存在（参照 `18-scratch-display-values` 的渲染文本断言）。

## 8. 收尾验证

- [x] 8.1 `pnpm test:run` 全绿（新单测 + 未回归）。
- [x] 8.2 `pnpm build` 通过（静态导出，确认 `useSearchParams` 的 Suspense 边界无 prerender 报错）。
- [x] 8.3 `pnpm e2e` 通过（42 tests，exit 0，含 spec 19 的 3 个渠道归因用例；anvil 走 `~/.foundry/bin`，fork Arbitrum via Alchemy）。⚠️ e2e 的 `next dev` 会污染 `.next`，之后 `pnpm build` 报 `/_document PageNotFoundError` → 先 `rm -rf .next` 再 build。
- [x] 8.4 `openspec validate 2026-07-09-channel-attribution-persistence --strict` 通过。
