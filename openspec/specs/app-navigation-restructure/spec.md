# app-navigation-restructure Specification

## Purpose
TBD - created by archiving change frontend-contract-sync-2026q2. Update Purpose after archive.
## Requirements
### Requirement: 移动端底部导航 3 tab

前端 SHALL 把移动端底部导航从 5 tab 收敛为 3 tab：彩票 / 刮刮卡 / 我的（`/launch/mine`）。SHALL 删除 DAO、渠道两个 tab。

#### Scenario: 移动端导航
- **WHEN** 移动端用户查看底部导航
- **THEN** 只显示彩票、刮刮卡、我的 3 个入口，第三个指向 `/launch/mine`

### Requirement: 「我的」页路由迁移

前端 SHALL 把「我的」页落在 `/launch/mine`，由现 redirect stub 替换为真实页，迁入 balance 的余额/资产逻辑并去除 `DaoBenefitPool` 引用。旧 `/launch/balance` SHALL 改为 redirect 到 `/launch/mine`。

#### Scenario: 我的页展示资产
- **WHEN** 用户访问 `/launch/mine`
- **THEN** 展示钱包 GLC/USDC 余额，无 DAO 池余额引用

#### Scenario: 旧 balance 路由重定向
- **WHEN** 用户访问 `/launch/balance`
- **THEN** 重定向到 `/launch/mine`

### Requirement: PC Header 菜单

PC 端 Header SHALL 包含：彩票 / 刮刮卡 / 我的 / 渠道 / 金库（所有连接用户可见）+ 管理员（仅 owner 可见，沿用 `ownerNav` 注入）。共享区顺序为 我的 → 渠道 → 金库（金库 Vault 排在渠道 Channel 之后）。投资仓位入口在彩票域下 `/launch/lottery/open-position`（PC only），移动端隐藏。所有菜单标题经 i18n（`Nav` 命名空间）渲染，随语言切换。

#### Scenario: 普通用户菜单
- **WHEN** 非 owner 已连接用户查看 PC Header
- **THEN** 按 彩票 / 刮刮卡 / 我的 / 渠道 / 金库 顺序显示，不显示管理员

#### Scenario: owner 菜单
- **WHEN** owner 已连接用户查看 PC Header
- **THEN** 在上述基础上额外显示管理员入口

### Requirement: 彩票子导航去 Explore + 路由改名

彩票域子导航 SHALL 为 Buy Ticket / My Tickets / Open Position 三项，SHALL NOT 含 Explore。路由 segment 同步改名：`issue`→`buy-ticket`、`mine`→`my-tickets`、`investment`→`open-position`。原 `/launch/lottery/explore` 路由与其 Prize Pool / GreatCoin 组件 SHALL 删除；landing 页指向旧路由的链接 SHALL 改指 `/launch/lottery/buy-ticket`。旧入口 `/launch/issue`、`/launch/investment` 的 RedirectStub SHALL 改指新 segment。`Open Position` 子导航项 SHALL 在移动端隐藏（`hidden md:inline-flex`）。

#### Scenario: 彩票子导航
- **WHEN** 用户进入彩票域
- **THEN** 子导航显示 Buy Ticket / My Tickets / Open Position（Open Position 移动端隐藏）

#### Scenario: 旧 explore 链接重定向
- **WHEN** landing 页的彩票 CTA 被点击
- **THEN** 指向 `/launch/lottery/buy-ticket`，无 `lottery/explore` 死链

### Requirement: 刮刮卡子导航拆分 Mine + 路由改名

刮刮卡域子导航 SHALL 为 Buy Card / My Cards / Mint Card / Manage Cards 四项（**移除 My Tickets tab**，其职责并入 My Cards 的 Drawn filter）。`/launch/scratchcard/my-tickets` SHALL 保留为**客户端重定向 stub**（`router.replace('/launch/scratchcard/my-cards?tab=drawn')`），不再作为子导航入口；in-flight draws 与 pending payouts 均折入 My Cards（分别为 Drawing filter 与顶部待领取区），不再作为独立 tab。其余路由 segment 命名不变（`buy-card` / `mint-card` / `manage-cards`，`manage-cards/detail` 随父目录）。`Mint Card` 与 `Manage Cards` 子导航项 SHALL 在移动端隐藏。

#### Scenario: 刮刮卡子导航
- **WHEN** 用户进入刮刮卡域
- **THEN** 子导航显示 Buy Card / My Cards / Mint Card / Manage Cards（后两者移动端隐藏），不显示 My Tickets

#### Scenario: 旧 my-tickets 路由为重定向 stub
- **WHEN** 用户访问 `/launch/scratchcard/my-tickets`
- **THEN** 客户端重定向到 `/launch/scratchcard/my-cards?tab=drawn`；构建产物仍存在 `scratchcard/my-cards`，不存在 `scratchcard/mine`/`explore`/`issue`/`manage`

### Requirement: 语言切换即时生效

前端 SHALL 使语言切换无需刷新即可更新全部 `useTranslations` consumer，并 SHALL 保留 localStorage（`global-locale`）持久化与 locale 校验。

实现要点（修复真实根因）：`useI18nLocale` 的 `mountedRef` MUST 在 effect 挂载时置 `true`、cleanup 时置 `false`——不可仅在 cleanup 置 `false`。否则 React 18 StrictMode（dev）的 mount→unmount→remount 双调用会令该 ref 永久为 `false`，使动态 `import()` 解析出的正确 messages 被 `!mountedRef` 守卫挡掉、`setMessages` 永不执行（表现为 `<html lang>` 已变但界面文案仍为英文）。`NextIntlClientProvider` 亦带 `key={locale}` 以按 locale 重挂子树。

#### Scenario: 切换语言即时刷新
- **WHEN** 用户在语言切换器选择另一语言
- **THEN** 经 `t()` 渲染的界面文案立即更新，无需刷新页面

#### Scenario: 连续多次切换
- **WHEN** 用户选定一种语言后再切到第三种语言
- **THEN** 每次切换都即时生效（mountedRef 不被 StrictMode 双调用永久置 false）

#### Scenario: 刷新后保留选择
- **WHEN** 用户切换语言后刷新页面
- **THEN** 仍为上次选择的语言（localStorage 持久化）

### Requirement: 全局 UI chrome 国际化

前端 SHALL 把常驻可见的硬编码英文 UI chrome 接入 i18n（否则切语言时最显眼部分无变化，体感为「不生效」）：PC 顶部菜单、移动端底部导航、彩票/刮刮卡子导航标题、页脚（首页/功能/价格/常见问题/关于 + 版权）、连接钱包按钮。文案落 `Nav` / `Footer` / `Common` 命名空间，7 语言补译（en + zh-CN 实译、其余按需，缺失回退英文）。品牌名（Great Lotto）与社交图标（Twitter/Instagram/Facebook）不翻译。

#### Scenario: 切语言后 chrome 变化
- **WHEN** 未连钱包用户在某产品页切换到非英文 locale
- **THEN** 顶部菜单、子导航、页脚、连接钱包按钮文案均切换为该语言

### Requirement: 顶级我的页 GLC 兑换 + 去 Shared pools

`/launch/mine` 钱包区 SHALL 展示 GLC 余额并提供兑换为基础币（USDC）的功能（`myCoinBase` 提升为共享组件 `launch/components/myCoinBase.js` 复用）。SHALL NOT 再展示 Shared pools (informational) 区（指向各产品 Mine 的链接组）。GLC 兑换逻辑统一只在顶级 Mine，不散落到彩票/刮刮卡 Mine。

#### Scenario: 顶级我的页钱包兑换
- **WHEN** 用户打开 `/launch/mine`
- **THEN** 展示钱包余额 + GLC 余额与兑换 USDC 入口，无 Shared pools 区

### Requirement: 共享表单控件样式

前端 SHALL 抽取统一的表单控件样式到 `launch/components/inputStyles.js`，避免各处复制粘贴漂移：`inputBase`/`inputField`（文本输入）、`selectBase`/`selectField`（下拉）、`checkboxBase`（复选框，`appearance-none` + 自绘 ✓，配套 `globals.css` 的 `.checkbox-base:checked`）。各处用 base + 局部尺寸覆盖。

#### Scenario: 输入/下拉/复选框统一
- **WHEN** 任意表单输入框 / select / checkbox 渲染
- **THEN** 视觉（边框/背景/圆角/focus ring）来自共享常量，单处可维护

