# sales-channel-ui Specification

## Purpose
TBD - created by archiving change frontend-contract-sync-2026q2. Update Purpose after archive.
## Requirements
### Requirement: 我的渠道（注册 / 改名 / 自提收益）

前端 SHALL 提供「我的渠道」（PC only）：`getChannelByAddr(me)` 判定是否已注册；已注册展示 id/name + 待提 `pendingOf(id)` + 累计 `accruedOf`/`withdrawnOf`，并提供 `withdraw()` 自提（待提为 0 时禁用）与 `changeChannelName` 改名；未注册提供 `registerChannel`。已注册区 SHALL 额外展示**可一键复制的推广链接**，至少含：首页 `${origin}?chn=<id>`、彩票购买 `${origin}/launch/lottery/buy-ticket?chn=<id>`、刮刮卡购买 `${origin}/launch/scratchcard/buy-card?chn=<id>`；复制经 `navigator.clipboard`，失败 SHALL 降级（临时 textarea + `execCommand`），复制结果 SHALL 以 toast 反馈。

#### Scenario: 渠道方自提收益
- **WHEN** 已注册渠道方在我的渠道点击「提取」且 `pendingOf(id)` > 0
- **THEN** 前端调 `withdraw()`，全额提到调用方自己，成功后刷新待提为 0

#### Scenario: 未注册则可注册
- **WHEN** `getChannelByAddr(me)` 返回 id == 0
- **THEN** 显示注册表单，提交调 `registerChannel(name, deadline)`

#### Scenario: 展示并复制推广链接
- **WHEN** 已注册渠道方（id = N）在我的渠道点击某条推广链接的复制按钮
- **THEN** 对应链接（含 `?chn=N`）写入剪贴板并 toast 成功；剪贴板不可用时经降级路径复制，仍不可用则 toast 失败

### Requirement: 渠道分页列表 + 全局口径

公开渠道页 `/launch/channel` SHALL 仅保留「我的渠道」（注册/改名/自提收益），SHALL NOT 展示全渠道分页列表，SHALL NOT 展示 Total Withdrawn / Global Pending 全局指标。全渠道列表 + 每渠道分润/提取明细 + 全局口径 SHALL 迁至管理界面 `/launch/management/channel`（owner-only，见 admin-console-ui）。原公开 `channelList.js` 组件 SHALL 删除。

#### Scenario: 公开渠道页只显示我的渠道
- **WHEN** 用户打开 `/launch/channel`
- **THEN** 只展示「我的渠道」，无全渠道列表、无 Total Withdrawn / Global Pending

#### Scenario: 全渠道列表在管理界面
- **WHEN** owner 打开 `/launch/management/channel`
- **THEN** 展示全渠道分页列表 + 全局口径 + 每渠道明细

### Requirement: 渠道归因跨导航持久化

前端 SHALL 把 `?chn=<id>` 渠道归因从「URL 一次性信号」升级为**持久化归因层**，使归因在站内 `<Link>` 导航、刷新、关标签重开（30 天内）、跨产品（彩票↔刮刮卡）后均不丢失，无需为每个 `<Link>` 追加 `chn`。

实现约束：
- 站点级捕获 SHALL 在 root layout（无 wagmi）读合法 `?chn`（正整数）并写 localStorage；营销首页 `${origin}?chn=<id>` MUST 被覆盖。`useSearchParams` 消费方 MUST 置于 `<Suspense>` 下（静态导出）。
- `/launch` 的归因 Provider（有 wagmi）SHALL **自给自足**：自身反应式读当前 URL 的 `?chn`（URL 优先），URL 无参才回落 localStorage —— MUST NOT 依赖捕获组件的 effect 先执行（防直接深链首帧竞态）。
- 归因策略：last-touch（合法 `chn` 覆盖已存并刷新时间戳）/ 无参保持存储 / 非正整数忽略 / 30 天滑动 TTL 过期即清除。归因 MUST NOT 按 account 或 chain 分片。
- Provider SHALL 经 `getChannelById(id)` 链上校验后再对外给出 `channelId`；未注册（零地址）MUST gate 成 `0n`（并清除存储），校验 RPC 失败 MUST 暂返 `0n` 且**保留**存储待重试。**任何消费方 MUST NOT 把未经校验的原始 id 直接落入 `buyParam`/`issueParam`**（未注册非零 id 会触发合约 `SalesChannelInvalid` revert）。
- 对外 `channelId` 类型 SHALL 统一为 `BigInt`（`0n` = 无渠道）；两条购买流 SHALL 共用该 Provider，消除各自 inline 解析与类型分叉。
- Provider 对外 context value SHALL 引用稳定（`useMemo` + 仅在解析结果变化时更新），避免消费方无限重渲染循环。

#### Scenario: 导航不丢参
- **WHEN** 用户带 `?chn=1` 进站后经站内 `<Link>` 跳到另一产品页（新 URL 不含 `chn`）
- **THEN** 该页购买时 `channelId` 仍解析为 1，链上归因到渠道 1

#### Scenario: 直接深链首帧不卡 0
- **WHEN** 用户直接打开 `/launch/scratchcard/card?tokenId=T&chn=1`（未经首页）
- **THEN** Provider 首帧即从 URL 解析出 1（不依赖捕获组件写入顺序），校验通过后给出 `channelId=1n`

#### Scenario: 未知渠道 gate 成 0 不 revert
- **WHEN** 归因 id 经 `getChannelById` 校验为零地址（未注册）
- **THEN** 对外 `channelId=0n`、清除存储，购买按无渠道成交、不触发 `SalesChannelInvalid`

#### Scenario: 30 天过期
- **WHEN** 存储的归因时间戳距今超过 30 天
- **THEN** 读取时清除存储并回落 `0n`

#### Scenario: 校验 RPC 失败保留归因
- **WHEN** `getChannelById` 校验因 RPC 失败抛错（无法判定该 id 是否为渠道）
- **THEN** 对外暂返 `0n`（本次不带渠道、不 revert），但 MUST **保留** localStorage 归因，下次解析重试

### Requirement: 购买页渠道弱化展示与展示↔归因一致

购买页 SHALL 以**弱化**方式展示当前归因渠道：彩票 `buy-ticket` 与刮刮卡逐卡购买页 `card`（`buy-card` 是浏览目录页、无购买流不消费 `channelId`，故不挂 tag）。共用组件（`data-testid="channel-tag"`），无背景、`text-fg-muted` 小字，含喇叭图标 + 截断渠道名（`title` 悬停显示全名）+ `#id`。该 tag SHALL 仅在 `channelId > 0n` 时渲染；自然流量（`channelId === 0n`）MUST NOT 渲染。tag 显示的渠道 MUST 与该页购买实际落链的 `channelId` 为同一渠道（所见即所归）。

#### Scenario: 有渠道时弱化展示且与归因一致
- **WHEN** 归因渠道为 1 且校验通过，用户打开任一购买页
- **THEN** 显示渠道 tag（文本含渠道名与 `#1`），且该页购买落链 `channelId === 1`

#### Scenario: 自然流量不展示
- **WHEN** 无归因（`channelId === 0n`）
- **THEN** 购买页不渲染渠道 tag，购买落链 `channelId === 0`

#### Scenario: 导航后展示随归因持久
- **WHEN** 用户带 `?chn=1` 进站后经 `<Link>` 跳到另一产品页（URL 掉 `chn`）
- **THEN** 该页仍显示 `#1` 的渠道 tag（展示随持久化归因，非随 URL）

