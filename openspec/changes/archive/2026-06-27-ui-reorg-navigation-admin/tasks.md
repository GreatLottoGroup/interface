# Tasks

> 说明：本变更为「已实现后回填 OpenSpec」。下列任务均已完成（实现 → Subagent 两段式 review → 全量验证），勾选表示落地状态。

## i18n 基础
- [x] 补 `ScratchCard.mine.tabInflight/tabPayouts`（7 locale，en+zh-CN 实译，其余英文占位）
- [x] 补 `Management.nav.*` + `channelAdmin/lotteryAdmin/scratchcardAdmin` 文案（en + zh-CN）

## 语言切换修复
- [x] `src/app/layout.js`：`NextIntlClientProvider` 加 `key={locale}`；验证切换即时生效 + 刷新持久化 + i18nLocale 测试绿

## 导航
- [x] `template.js`：共享区顺序改 我的 / 渠道 / 金库（Vault 移 Channel 后）
- [x] `lottery/layout.js`：去 Explore（Issue / Mine / Investment）
- [x] `scratchcard/layout.js`：Explore / My Card / My Ticket / Issue / Manage
- [x] `management/layout.js`（新建）：8 子路由子导航 tab 条

## 彩票
- [x] 删 `lottery/explore/`（含 greatCoin/prizePool 组件）；greatCoin 迁 `launch/components/`；landing CTA 改指 issue
- [x] `lottery/issue/page.js`：顶部加总奖池/头奖池概览（复用 `usePrizePool`）
- [x] `lottery/mine/page.js`：精简为票列表（My Ticket），去 My Coins/My Channel
- [x] `lottery/investment/components/deposit.js`：去 Contract Pool / Total Pool Remaining 展示 + 清理 unused

## 刮刮卡
- [x] `scratchcard/explore/page.js`：仅 Active、去状态/币种筛选；`BATCH_SIZE` 32→20
- [x] `scratchcard/issue/page.js`：4 步、删 Card Design、paytoken 移确认步且参考彩票币种（含 GLC）、输入背景统一 `bg-bg-overlay`、删 dead `cardDraft`
- [x] 拆 `scratchcard/mine` → `mycard/page.js`（in-flight 折入）+ `myticket/page.js`（payouts 折入）；删旧 mine 目录；修引用

## 顶级 Mine / Channel
- [x] `myCoinBase.js` 提升 `launch/components/`；`mine/page.js` 加 GLC 余额+兑换、去 Shared pools
- [x] `channel/components/channelList.js` 删除；`channel/page.js` 仅留 MyChannel（去全局指标 + 全渠道列表）

## 管理界面拆分
- [x] `management/page.js` 渲染 benefit-vault 内容（不用 server redirect）
- [x] 8 子路由 page：benefit-vault / nft-svg / entropy / coin（含测试链 mint/burn）/ channel / lottery / scratchcard / partner
- [x] 新建 `channelAdmin.js`（渠道分润明细 + 全局口径，accruedOf/withdrawnOf 按 chnId）
- [x] 新建 `lotteryAdmin.js`（按 owner 查仓位，principal 作 Shares 列）
- [x] 新建 `scratchcardAdmin.js`（按 creator 查暂停/停止卡，batch ≤ 20）
- [x] 三视图加 try/catch 错误态 + busy/disabled

## 验证
- [x] `pnpm build` 静态导出通过（路由齐全）
- [x] `pnpm test:run` 208/208（含 `isOwner` 测试随 setup owner 地址同步）
- [x] dead-reference grep 清零（lottery/explore、scratchcard/mine、Shared pools、issue 页 stableCoinList）
- [x] Subagent 两段式 review（spec + code quality），最终 review 的 Critical（batch>20）+ Important（admin 错误处理）已修
