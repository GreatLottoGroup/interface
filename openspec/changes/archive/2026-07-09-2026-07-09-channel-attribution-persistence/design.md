# Design — 渠道归因跨导航持久化

> 完整方案（含现状诊断、架构图、代码骨架、边界取舍、文件清单、测试要点）：[doc/channel-attribution-design.md](../../../doc/channel-attribution-design.md)。本文件只提炼关键决策与 review 结论，避免与 doc 重复。

## 关键决策

- **D1 分两层（写/读分离）**：营销首页 `${origin}?chn=<id>` 落地在 root layout（**无 wagmi**），故「捕获写入」（站点级、不校验）与「校验读取」（仅 /launch、有 wagmi）必须拆开。localStorage 同源共享打通两层。
- **D2 Provider 自给自足**：Provider 自己反应式读当前 URL 的 `?chn`（URL 优先，storage 兜底），**不依赖** `ChannelCapture` 的 effect 先跑 —— 根除直接深链 `/launch/...?chn=N` 时「setItem 不触发重渲染 → provider 读到空卡在 0n」的首帧竞态。`ChannelCapture` 退化为「只服务首页无-wagmi 落地」。
- **D3 归因策略**：last-touch（有效 `chn` 覆盖已存 + 刷新 `ts`）/ 无参保持 / 非正整数忽略 / 30 天滑动 TTL 过期清除。归因**不按 account/chain 分片**（渠道归因是「谁带我进来」，与钱包无关）。
  - **存储介质选型**：用 **localStorage + 自管 TTL**，否决 cookie（纯静态导出无服务端读取需求，cookie 徒增每请求头部体积且需 SameSite 配置）与 sessionStorage（关标签即失效，不满足「30 天记住」目标）。localStorage 与仓内既有持久化（`pendingDraws.js` / `transactions.js` / `i18nLocale.js`）同介质、同 SSR 守卫风格。
- **D4 校验防 revert（硬需求，非展示）**：`PrizePoolBase._distributeChannelAndSalesBenefits` 对 `channelId>0` 调 `_channelBenefitTransfer`，未注册 id（零地址）**直接 revert `SalesChannelInvalid`**。故读路径 MUST 把未知 id gate 成 `0n` 再进 `buyParam`/`issueParam`；铁律：任何消费方不得把未校验的原始 id 直接落链。RPC 抛错（无法判定）→ 暂 `0n` 保留存储下次重试（`0n` 不 revert，安全）。
- **D5 context value memo 化**：Provider 的 `value` 用 `useMemo`、`channelData` 仅在真变化时 `setState`（保持引用稳定），避免全仓 `useStableApi` 同源的 "Maximum update depth exceeded" 循环。`useStableApi` 是函数委托形状、不适用纯值 Provider。
- **D6 类型统一**：对外 `channelId: BigInt`（`0n`=无渠道），彩票流按需 `Number()`；viem 对 `uint256` 接受 JS Number（现状已证），统一属清理非修 bug。
- **D7 弱化展示 + 展示↔归因一致**：无背景极简 `channelTag`（喇叭 + 截断名称 + `#id`，`text-fg-muted`），仅 `channelId>0n` 渲染；两条流共用同一组件，保证「页面显示的渠道 == 购买实际归因的渠道」。
- **D8 校验缓存交给 react-query**：`getChannelById` 已按 `(chainId,addr,fn,args)` + 60s staleTime 缓存，不自建二级缓存。

## 独立 review 结论

verdict = **PROCEED WITH CHANGES**。3 个 MAJOR 已折入设计：① 首帧竞态 → D2 自给自足；② 校验防 revert（原文表述为纯展示）→ D4；③ context value memo 化 → D5。MINOR（去冗余缓存 D8、`/launch/layout.js` 也需 Suspense、删误导性 `Date.now()` 注释、跨链 id 非全局唯一残留边缘、E2E 必须点真实 `<Link>` + 自然流量用例清 storage）均已入 doc §9/§11。

## Non-goals

- 二维码推广（线下增强，后续可选）。
- 归因来源上报 / 埋点分析。
- 首页额外渠道提示条（保持首页干净）。
- 跨链渠道 id 归一（id 非全局唯一，重新校验保证不 revert，属已知残留边缘）。
