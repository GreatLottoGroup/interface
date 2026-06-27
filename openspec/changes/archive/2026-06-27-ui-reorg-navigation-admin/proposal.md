# Proposal: UI 导航重构 + 管理界面拆分

## Why

发行/运营反馈当前前端导航与页面信息密度不合理：彩票/刮刮卡的浏览页混入暂停/停止内容与冗余筛选；奖池信息埋在单独 tab；钱包兑换、渠道列表、仓位列表散落在公开页；管理界面是单一长页、难以定位。本次为**纯前端重构**（不动任何合约），重组导航与页面归属，并把单一管理长页拆成 8 个 URL 子路由。同时修复一个语言切换 bug（切换后界面不刷新）。

## What Changes

- **语言切换修复**：`NextIntlClientProvider` 加 `key={locale}` 强制按 locale 重挂，切换即时生效（next-intl v3 在 `messages` prop 变化时不刷新 consumer）。
- **主菜单顺序**：PC Header 共享区改为 我的 / 渠道 / 金库（Vault 移到 Channel 之后）。
- **彩票**：去掉 Explore tab（子导航 Issue / Mine / Investment）；原 Explore 的 Prize Pool / GreatCoin 组件随目录删除；Issue 页顶部新增「总奖池 / 头奖池」概览（总奖池 = 合约奖池 + 仓位剩余奖池；头奖 = 总奖池 40%，复用 `usePrizePool`）；Mine 精简为仅票列表（标题 My Ticket，去 My Coins / My Channel）；Investment 新建仓位卡去掉 Contract Pool / Total Pool Remaining 展示。
- **刮刮卡**：Explore 只显示 Active 卡、去状态筛选 + 币种筛选；Issue 改 4 步（删 Card Design 步、paytoken 移到确认步、币种列表参考彩票含 GLC、输入框背景统一 `bg-bg-overlay`）；Mine 拆成 My Card / My Ticket 两个子导航项（in-flight 折入 card 视图、payouts 折入 ticket 视图）。
- **顶级 Mine**：钱包区展示 GLC 余额 + 兑换 USDC（`myCoinBase` 提升为共享组件），去掉 Shared pools 区。
- **Channel**：去掉公开页的全渠道列表与 Total Withdrawn / Global Pending 全局指标，仅保留「我的渠道」。
- **管理界面**：从单一长页拆为 8 个 URL 子路由（benefit-vault / nft-svg / entropy / coin / channel / lottery / scratchcard / partner）+ 子导航 layout，owner 守卫沿用 `management/template.js`；新增 3 个管理专用视图（渠道分润明细、按 owner 查投资仓位、按 creator 查暂停/停止卡）。
- **i18n**：补 `ScratchCard.mine.tabInflight/tabPayouts`、`Management.nav.*` 与 3 个 admin 视图文案（en + zh-CN，其余 locale 回退英文）。

## Impact

- Affected specs: `app-navigation-restructure`、`admin-console-ui`、`lottery-instant-draw-ui`、`investment-position-ui`、`scratchcard-draw-recovery`、`sales-channel-ui`
- Affected code: `interface/src/app/launch/**`（template / 各 layout / 彩票·刮刮卡·mine·channel·management 页与组件）、`src/app/layout.js`、`messages/*.json`
- 合约：无变更（纯前端）。已知约束：投资仓位无全局枚举接口 → 管理 lottery 视图为「按 owner 查询」；刮刮卡 Card 无 per-card payToken（单一 GLC），price 为整数枚。

## Non-goals

- 不改任何合约、不加合约接口。
- 不做 i18n 全量补译（仅补本次新增/缺失 key）。
- Vault 页内部逻辑不变（仅主菜单顺序调整）。
- 不做无关重构。
