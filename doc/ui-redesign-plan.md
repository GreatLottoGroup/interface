# UI 整体改造方案（深色科技风 · 移动优先）

> ⚠️ **构建链部分已被 superseded（2026-06-27）**：本文档记录 2026-05 从 Bootstrap+MUI 迁到 **Tailwind v3** 的历史实施计划，其中的 `tailwind.config.ts` / `@tailwind base/components/utilities` / `autoprefixer` 均为 v3 时期写法。仓库已升级到 **Tailwind v4**（CSS-first，无 `tailwind.config.ts`，`@import "tailwindcss"` + `@theme` 桥接，`@tailwindcss/postcss` 无 autoprefixer，`tw-animate-css` 替代 `tailwindcss-animate`）。**设计语言 / 配色 / token 值 / 组件结构等正文仍然有效**；构建链当前事实见 [CLAUDE.md](../CLAUDE.md) 的 UI 体系段与 `openspec/changes/upgrade-tailwind-v4/`（已实现）。
>
> 目标：把现有以 Bootstrap 5 + MUI 为主的 UI 彻底重做成一套**深色科技风**的设计语言，移动优先、兼容 PC，仅保留单一深色主题。
>
> 适用范围：`src/app/launch/**` 全部页面、根 `src/app/**` 的 shell 与营销页。
>
> 现状基线（2026-05）：Next.js 14 App Router、`output: 'export'`、Bootstrap 5 + react-bootstrap、MUI 6、Sass、ConnectKit + wagmi、next-intl、serwist (PWA)、`DarkContext` 双主题、`IsMobile/IsTablet/IsDesktop` Context、`globals.css` 字号 12px。

---

## 一、设计语言定位

**关键词**：深空底色 · 霓虹荧光点缀 · 玻璃拟态 · 数据感网格 · 单一深色主题。

### 配色系统

| 角色 | 值 | 用途 |
|---|---|---|
| `--bg-base` | `#0A0E1A` | 页面底色（深空蓝黑） |
| `--bg-elevated` | `#101529` | 卡片、弹层底 |
| `--bg-overlay` | `rgba(255,255,255,.04)` | hover、selected 等浅叠加 |
| `--border-subtle` | `rgba(255,255,255,.08)` | 卡片描边 |
| `--border-strong` | `rgba(255,255,255,.16)` | 重点描边、聚焦态 |
| `--text-primary` | `#E6EDF3` | 主文字 |
| `--text-secondary` | `#8B949E` | 次级文字 |
| `--text-muted` | `#6B7280` | 占位、说明文字 |
| `--accent-cyan` | `#00E5FF` | 主强调、按钮、链上数字、聚焦色 |
| `--accent-violet` | `#A855F7` | 次强调、渐变、DAO/Investment 氛围 |
| `--accent-pink` | `#F472B6` | 装饰、徽标点缀 |
| `--success` | `#34D399` | 成功态 |
| `--warning` | `#FBBF24` | 警告态 |
| `--danger` | `#F87171` | 错误、撤销态 |
| `--ball-red` | `linear-gradient(135deg,#FF4D6D,#C9184A)` | 红球 |
| `--ball-blue` | `linear-gradient(135deg,#4CC9F0,#3A86FF)` | 蓝球 |
| `--shadow-glow-cyan` | `0 0 24px rgba(0,229,255,.25)` | 荧光辉光（hover/active） |
| `--shadow-glow-violet` | `0 0 24px rgba(168,85,247,.25)` | 紫色辉光 |

### 字体

- 正文：`next/font` 加载 `Geist` 或系统 sans-serif fallback。
- 数字 / 链上地址 / 金额：等宽，`JetBrains Mono` 或 `Geist Mono`，强化"链上数据"观感。
- 字号策略：`html { font-size: clamp(13px, 0.9vw + 11px, 16px); }`，全站 `rem`。

### 圆角与阴影

- 圆角：`--radius-sm: 8px`、`--radius-md: 12px`、`--radius-lg: 16px`、`--radius-xl: 24px`。
- 阴影：除常规阴影外，强调态用辉光（`box-shadow: var(--shadow-glow-cyan)`）。

### 视觉骨架

| 区域 | 现状 | 改造方向 |
|---|---|---|
| 全局背景 | 纯色 | `radial-gradient` + 极淡网格 SVG，`fixed` 定位不重渲染 |
| 卡片 | Bootstrap 默认 | 玻璃拟态：`background: var(--bg-elevated)` + `backdrop-filter: blur(12px)` + 1px 渐变描边 |
| 数字/金额 | 普通字体 | mono 字体 + 颜色强调；交易完成时数字滚动动画 |
| 球号 | 红蓝实心球 | 渐变 + 内发光 + 中奖时脉冲动画 |
| 按钮 | Bootstrap btn | 渐变填充 + hover 荧光描边；交易中扫光动效 |
| Header | 普通导航 | 半透明 + 滚动时 backdrop-blur |
| BottomNav | 已存在 | 玻璃面板 + 选中态荧光指示条；安全区适配 |
| TransactionBar | 列表 | 进行中扫描线 / 进度动效 |

---

## 二、技术选型（彻底换栈）

### 推荐栈

| 层 | 选型 | 理由 |
|---|---|---|
| 样式引擎 | **Tailwind CSS v3** | 编译期 CSS、零运行时；mobile-first 默认；与 `output: 'export'` 完美匹配 |
| 组件库 | **shadcn/ui** | 复制源码进项目，组件归你，定制无锁定；与科技风高度契合 |
| 可访问性基座 | **Radix UI Primitives** | shadcn 的底层；焦点管理、键盘、ARIA 免费 |
| 图标 | **lucide-react** | 与 shadcn 配套，tree-shake 友好，比 bootstrap-icons 现代 |
| 动效 | **framer-motion** | 已被 ConnectKit 内置依赖，免费用 |
| 字体 | **next/font** + Geist / JetBrains Mono | 零 CLS |
| 类合并 | **clsx + tailwind-merge** | shadcn 标配 |
| 钱包 | **ConnectKit + wagmi**（保留） | 事实标准，无替代 |

### 要删掉的依赖

- `bootstrap`
- `react-bootstrap`
- `bootstrap-icons`
- `@mui/material`
- `@mui/icons-material`
- `@mui/material-nextjs`
- `sass`（`*.scss` 改为 Tailwind + 必要时 `@layer components`）

### 保留的依赖

- `@emotion/cache`、`@emotion/react`、`@emotion/styled`：ConnectKit peer dep，必须留。

### 不推荐的备选（与决策记录）

| 备选 | 不选原因 |
|---|---|
| Mantine v7 | 风格偏"产品后台"，不易做出科技感 |
| Chakra UI v3 | 仍依赖 emotion 运行时，包体无优势 |
| Park UI + Panda CSS | 生态不成熟，dApp 风险偏高 |
| HeroUI / NextUI | 风格偏甜，定制空间小于 shadcn |
| Bootstrap 仅换主题 | 类体系本身限制设计自由度 |

---

## 三、单一深色主题（移除主题切换）

### 删/简化清单

| 现有 | 处理 |
|---|---|
| `src/app/hooks/dark.js` + `DarkContext` | 删 |
| `src/app/layout.js` 中 `DarkContext.Provider` | 删，`<html>` 直接固定深色 |
| `data-bs-theme` 切换逻辑 | 随 Bootstrap 一起删 |
| ConnectKit `mode` 切换 | 写死 `mode="dark"` 或固定 `customTheme` |
| Setting 面板里的"暗色/亮色"开关 | 移除该项；保留语言切换等其它项 |
| `prefers-color-scheme` 媒体查询 | 不写 |
| Tailwind `dark:` 前缀变体 | 不用，颜色直接走 token |

### 决策记录

1. **进入页面强制深色**，用户系统为浅色也不跟随。
2. **首屏防闪烁**：单主题不会闪，无需 `next-themes` 的内联脚本注入。
3. **原生控件**：在 `:root` 设 `color-scheme: dark`，浏览器默认滚动条、autofill、表单元素自动深色，无需手工覆盖。
4. **图片/插画素材**：原为浅色背景设计的（如 logo 浅色版、空态插画）需要替换为深色适配版；后续单列清单。

### 单一 token 文件示意

```css
/* src/app/styles/tokens.css */
:root {
  color-scheme: dark;

  --bg-base:        #0A0E1A;
  --bg-elevated:    #101529;
  --bg-overlay:     rgba(255,255,255,.04);
  --border-subtle:  rgba(255,255,255,.08);
  --border-strong:  rgba(255,255,255,.16);

  --text-primary:   #E6EDF3;
  --text-secondary: #8B949E;
  --text-muted:     #6B7280;

  --accent-cyan:    #00E5FF;
  --accent-violet:  #A855F7;
  --accent-pink:    #F472B6;
  --success:        #34D399;
  --warning:        #FBBF24;
  --danger:         #F87171;

  --ball-red:       linear-gradient(135deg,#FF4D6D,#C9184A);
  --ball-blue:      linear-gradient(135deg,#4CC9F0,#3A86FF);

  --shadow-glow-cyan:   0 0 24px rgba(0,229,255,.25);
  --shadow-glow-violet: 0 0 24px rgba(168,85,247,.25);

  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 24px;
}

html, body {
  background: var(--bg-base);
  color: var(--text-primary);
}
```

---

## 四、移动优先策略

### 原则

1. **Tailwind 默认 mobile-first**：先写小屏类，`md:` / `lg:` 渐进增强。
2. **抛弃"用 JS 判断屏宽决定渲不渲染"**：现有 `IsMobile/IsTablet/IsDesktop` Context 的这种用法易引发 hydration mismatch 与首屏闪烁；改用响应式类：

   ```jsx
   <Header className="hidden md:flex" />
   <BottomNav className="md:hidden" />
   ```

   `IsMobileContext` 仅保留给少数确实需要 JS 分支的逻辑（例如调用不同 hook、不同布局的图表）。

3. **触控目标 ≥ 44px**：在 `tailwind.config.ts` 加工具类或 `min-h-[44px] min-w-[44px]` 强制可点击元素。
4. **安全区适配**：BottomNav `padding-bottom: env(safe-area-inset-bottom)`，避免被 iPhone 横条吃掉。
5. **页面布局**：信息密集页（`issue / mine / explore`）移动端单列卡片堆叠；桌面端用 CSS Grid 2–3 列，不再嵌套 Bootstrap row/col。

### 断点（沿用 Tailwind 默认）

- `sm` 640 / `md` 768 / `lg` 1024 / `xl` 1280 / `2xl` 1536
- 移动端目标主要在 360–430px 宽度区间打磨。

---

## 五、目录结构（迁移后）

```
src/app/
  globals.css                  # @tailwind base/components/utilities + 自定义层
  styles/
    tokens.css                 # CSS 变量（颜色/阴影/圆角等）
    fonts.ts                   # next/font 配置
  components/
    ui/                        # shadcn 生成的原子组件 (button, card, dialog, sheet, ...)
    shell/                     # Header, BottomNav, Footer, GlobalBackground
    web3/                      # 业务组件: Balls, CoinShow, BlockStatus, TransactionBar, WriteBtn
  hooks/
    mediaQueryContext.tsx      # 保留，但仅供 JS 分支用
    # dark.js / DarkContext    # 删
  layout.js
  launch/
    layout.js                  # ConnectKit 固定 dark + 单一 customTheme
    template.js                # 删 template.css；用响应式类
    issue/ explore/ mine/ ...  # 各页面迁移
tailwind.config.ts
postcss.config.js
```

`tokens.css` 是 **唯一真相源**：Tailwind `theme.extend` 引用它、ConnectKit `customTheme` 引用它、framer-motion spring 预设也对齐它。

---

## 六、ConnectKit 主题接入

```jsx
// src/app/launch/layout.js
<ConnectKitProvider
  mode="dark"
  customTheme={{
    '--ck-body-background':         'var(--bg-elevated)',
    '--ck-body-background-secondary':'var(--bg-base)',
    '--ck-body-color':              'var(--text-primary)',
    '--ck-body-color-muted':        'var(--text-secondary)',
    '--ck-primary-button-background':'var(--accent-cyan)',
    '--ck-primary-button-color':    '#0A0E1A',
    '--ck-focus-color':             'var(--accent-cyan)',
    '--ck-border-radius':           'var(--radius-md)',
  }}
>
  {children}
</ConnectKitProvider>
```

固定一套，不再依赖 `DarkContext`。

---

## 七、迁移路线（big bang · 单分支重构）

**决策**：不做两栈共存。在独立分支 `feat/ui-redesign` 上一次性切换栈，期间 `main` 分支正常发布老版本；新栈完整收尾后一次合并、一次发布。理由：

- 共存方案需要 Tailwind `prefix: 'tw-'` + Bootstrap import 下沉等"过渡架构"，迁移完还要 codemod 收尾，**额外工作量大、容易留尾巴**
- 大爆炸方式新页面更纯粹，不会带任何老栈残留
- 风险靠"分支隔离 + 任务拆分 + 每日可运行"控制，而非"线上灰度"

### 实施纪律（用来控制大爆炸的风险）

1. **新分支起点**：从 `main` 拉 `feat/ui-redesign`，迁移期间禁止把 Bootstrap/MUI 风格 PR 合进该分支。
2. **每日可启动**：分支必须每天能 `next dev` 正常起来，至少 demo 页 + 已迁页面可访问；未迁页面允许临时占位（"This page is being redesigned"）但不能崩。
3. **顺序锁**：Stage 1 → 2 → 3 → 4 → 5 串行，前一阶段完成才进下一阶段；每个 Stage 一个 commit 系列，方便 review。
4. **冻结 main 上的 UI 改动**：迁移期间 `main` 上只允许合约逻辑、bug fix，不允许新 UI 功能（避免分支重做）。
5. **回滚预案**：分支随时可弃。`main` 上线版本不受任何影响。

### Stages（在 `feat/ui-redesign` 分支内串行）

#### Stage 1 · 基础设施
- 安装 Tailwind + PostCSS + `autoprefixer` + `clsx` + `tailwind-merge` + `class-variance-authority` + `@radix-ui/react-slot` + `lucide-react` + `framer-motion`
- 删除 [src/app/layout.js](src/app/layout.js) 顶部 `bootstrap` / `bootstrap-icons` 的 import；删除 `AppRouterCacheProvider` 包装
- 新建 `src/app/styles/tokens.css`、`src/app/styles/fonts.ts`；`globals.css` 改为 `@tailwind base/components/utilities` + 引入 token
- 把 `useDark` 锁死返回 `{ isDark: true, toggleDarkMode: noop }`（保留文件给现有消费者，待 Stage 2 改写后删除）；`<html>` 固定 `className="dark"`
- ConnectKit `mode="dark"` 写死、`customTheme` 接入 token
- `tailwind.config.ts` + `postcss.config.js`；shadcn 风格 `Button` 作为 Stage 1 seed（其余在 Stage 2 按需 `pnpm dlx shadcn@latest add ...`）
- **保留**老依赖（`bootstrap` / `react-bootstrap` / `@mui/*` / `bootstrap-icons` / `sass`）以便未迁页面继续编译；统一在 Stage 5 收尾时卸载
- **退出条件**：`next dev` 起得来；`/demo` 与 `/demo-landing` 渲染正常；老 launch 页面允许"无样式可用"，但不能崩

#### Stage 2 · 壳层
- 重做 [src/app/components/header.js](src/app/components/header.js) / [src/app/launch/components/footer.js](src/app/launch/components/footer.js) / [src/app/launch/components/bottomNav.js](src/app/launch/components/bottomNav.js) / [src/app/launch/components/transactionBar.js](src/app/launch/components/transactionBar.js) / [src/app/launch/components/connectKitButtonCustom.js](src/app/launch/components/connectKitButtonCustom.js)
- 新建 `src/app/components/shell/GlobalBackground.tsx`（径向渐变 + 网格）
- [src/app/launch/template.js](src/app/launch/template.js) 改为 Tailwind 响应式类：`<Header className="hidden md:flex" />` / `<BottomNav className="md:hidden" />`
- 删除 `template.css`、`bottomNav.css`、`transactionBar.css`、`coinShow.css`
- Setting 面板移除主题开关，仅保留语言切换
- **退出条件**：登录态切换、钱包连接弹窗、TransactionBar 三态全部可用且视觉对齐

#### Stage 3 · 原子组件
- 迁移 `card.js / lightBtn.js / writeBtn.js / balls(.scss) / coinShow / blockStatus / tooltips / list`
- 球号、按钮、加载态用 framer-motion 加微动效
- 写按钮的 `simulate → write → wait` 三阶段视觉态固化（成为 `<WriteBtn />` 内部状态）
- 删除全部 `*.scss`
- **退出条件**：`/demo` 页所有原子级组件可独立 showcase；测试 (`renderWithProviders`) 全绿

#### Stage 4 · 业务页面
- 顺序：`issue → mine → explore → draw → investment → dao → channel → management → src/app/page.js`（营销页）
- 每页迁移立即删除该页依赖的 Bootstrap class
- 顺手补统一空状态 / 加载态 / 错误态（用 shadcn `Skeleton` / `Empty` / `Alert`）
- **退出条件**：每页人工过一遍移动+桌面，`pnpm test:run` 全绿

#### Stage 5 · 收尾
- 全局搜 `import 'bootstrap'` / `import '@mui'` / `from 'react-bootstrap'` / `.scss` 残留并清掉
- 卸载 `bootstrap` / `react-bootstrap` / `bootstrap-icons` / `@mui/material` / `@mui/icons-material` / `@mui/material-nextjs` / `sass`
- 删除 `src/app/hooks/dark.js`、`darkContext.js` 与所有相关 import
- `pnpm dedupe`；`next build` 检查 bundle 大小（预期 -300KB+ gzipped）
- 更新 [CLAUDE.md](CLAUDE.md) 的"整体架构"、"重要约定"小节，把 Bootstrap/MUI 提及改为 Tailwind/shadcn
- 合并到 `main`，打 tag

---

## 八、风险与对冲

| 风险 | 对冲 |
|---|---|
| 静态导出与 Tailwind/shadcn 兼容性 | 都是编译期 CSS / 普通 React 组件，零风险 |
| ConnectKit 与 Tailwind 样式冲突 | ConnectKit 用 emotion 写在 Shadow DOM 之外但有自己 className；通过 `customTheme` 控制即可，不冲突 |
| 现有 `.scss` 中复杂动画（如 `balls.scss`） | 复杂动画转 framer-motion；纯 CSS 动画用 `@layer components` 保留 |
| 测试受影响 | 第 1、2 层测试只看 DOM 结构与 hook 行为，与 UI 框架无关；快照测试若有需要重生成 |
| `IsMobileContext` 使用面广 | 不删 Context，仅去掉"决定渲不渲染"的用法，渐进迁移 |
| 营销页 `src/app/page.js` 与 launch 不同壳 | 同步用新栈重做；可放在 `migrate-shell` 内或单列 |
| pnpm 与 emotion peer dep | shadcn 不依赖 emotion；保留 emotion 只为 ConnectKit，无冲突 |

---

## 九、决策记录

- [x] **配色**：采用方案值（`#0A0E1A` 底 + `#00E5FF` 青 + `#A855F7` 紫 + 红/蓝球渐变）
- [x] **字体**：正文 Geist（`next/font/google`），数字 / 地址 / 区块号用 JetBrains Mono
- [x] **移动端导航**：BottomNav 主导航 + Header 仅 Logo + Connect 按钮
- [x] **Setting 面板**：仅保留语言切换；移除主题切换；不引入单位 / 可访问性等新项（YAGNI）
- [x] **营销页 `src/app/page.js`**：同步重做；按产品特点重写文案（见第十节）
- [x] **不做共存**：在 `feat/ui-redesign` 分支 big bang 重写，期间 `main` 正常发布老版本

---

## 十、营销页内容蓝图（`src/app/page.js`）

基于现有合约模块（`GreatLotto / PrizePool / GuaranteePool / GreatCoin / GreatEth / InvestmentCoin / DaoCoin / GreatNft / SalesChannel`）与多链支持（Ethereum / Sepolia / Holesky），落地页分 7 屏：

| # | 区块 | 主轴 |
|---|---|---|
| 1 | **Hero** | 主标题"Pick 5+2. Win on-chain." + 副标题"No house. No custodian. Just code, math, and Ethereum blocks." + 实时奖池数 + Launch app / Read docs 双 CTA + 链 logo 横排 |
| 2 | **Why on-chain** | 三栏：Verifiable Randomness（区块驱动）/ Non-custodial（资金锁在 PrizePool 合约）/ Open Contracts（链上可查的源码） |
| 3 | **How it works** | 四步：Pick numbers → On-chain commit → Block-driven draw → Auto settle，强调"区块即开奖时钟" |
| 4 | **Tokenomics** | 三卡：GLC（协议代币、可作支付与奖金）/ Investment Coin（参投奖池获益）/ DAO Coin（治理 + 分润） |
| 5 | **Sales channels** | 单独一屏（独有模块）：任何人可注册渠道、链上自动分润；附 `registerChannel()` 调用片段做技术背书 |
| 6 | **Live stats** | 实时数字墙：累计奖池派发、累计期数、独立中奖人数、活跃投资人数（mono 字体 + 跳变动画） |
| 7 | **CTA + Footer** | 大字 Launch CTA + Discord/X/GitHub/Audit 链接 + 多链合约地址表（折叠展开） |

文案首选：**"Pick 5+2. Win on-chain."**（标题）+ *"Every draw is verifiable. Every prize auto-settles. Every block matters."*（副标题）。

视觉验证：见 [/demo-landing](src/app/demo-landing/page.js) 路由。

---

## 十一、预计工作量

- 单人全职：1.5–2.5 周
- 双人并行：约 1 周（一人推 shell+primitives，一人推页面）
- 关键路径：Stage 1（基础设施）→ Stage 2（壳层）

---

## 十二、下一步

视觉风格定稿后，从 `main` 拉 `feat/ui-redesign`，按 Stage 1 起步。可用 `/openspec-propose` 把 Stage 1 写成正式 change 提案。
