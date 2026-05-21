# 前端测试体系建设方案

> 适用项目：GreatLotto interface（Next.js 14 App Router + wagmi/viem + 静态导出）
> 目标：在不大幅增加维护成本的前提下，建立分层、可演进的测试体系，重点保护"链上交互 + 多链/多代币组合空间"这块最容易出 bug 的区域。

## 总览

按 **投入产出比** 从高到低分 6 层。每层独立可落地，按需裁剪。

| 层级 | 内容 | 工具 | ROI | 建议优先级 |
|---|---|---|---|---|
| 第 0 层 | Lint 强化 | eslint | 高 | P0 |
| 第 1 层 | 单元测试（纯函数） | Vitest | 高 | P0 |
| 第 2 层 | 组件 / Hook 测试 | RTL + wagmi mock | 中 | P1 |
| 第 3 层 | 合约集成测试 | Anvil + viem | **极高** | **P0** |
| 第 4 层 | E2E 冒烟 | Playwright | 中 | P2 |
| 第 5 层 | 视觉 / i18n 回归 | Storybook / Chromatic | 低 | P3 |

---

## 第 0 层：ESLint 强化

> 项目不做 TypeScript 化（明确决定）。`tsconfig.json` 保留只为 Next.js 的 `paths` 别名，不要在 CI 里跑 `tsc`。

### ESLint 升级

现状：仅 `next/core-web-vitals`。

建议加上：

- `eslint-plugin-react-hooks`（强 enforce 依赖数组；当前 `template.js` 用 `eslint-disable-next-line react-hooks/exhaustive-deps` 抑制过——这种地方应当能在 CI 里被发现）。
- `eslint-plugin-jsx-a11y`（基础可访问性）。
- `eslint-plugin-import`（防止循环引用、未导出引用，按需）。

---

## 第 1 层：单元测试 —— Vitest

### 测什么

纯函数和确定性逻辑，覆盖率目标 ≥ 90%：

- `launch/hooks/globalVars.js`（已实现）：
  - `formatAmount` / `parseAmount`（金额单位）
  - `F` / `C`（组合数，购票总数计算）
  - `errorHandle`（viem 错误归一化）
  - `isOwner`、`shortAddress`、`getBlockTime`
- `launch/hooks/dateFormat.js`
- `launch/hooks/deadline.js`
- `launch/hooks/estimateCost.js`（纯计算部分）
- `hooks/i18nLocale.js` 中的 locale 切换逻辑

### 为什么是 Vitest 而不是 Jest

- 代码大量使用 `bigint` 字面量、ESM、`import.meta`，Vitest 配置成本低一个数量级。
- 与 Next 14 + viem 兼容性好。
- 可与第 2 层的 RTL、第 3 层的 Anvil 集成共用同一套 runner。

### 安装与脚本

```bash
npm i -D vitest @vitest/ui jsdom @testing-library/react @testing-library/jest-dom
```

```jsonc
// package.json
{
  "scripts": {
    "test": "vitest",
    "test:ci": "vitest run --coverage",
    "test:ui": "vitest --ui"
  }
}
```

### 配置示例

```ts
// vitest.config.js
import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, './src/app') }
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.js'],
    globals: true,
    coverage: { reporter: ['text', 'html'], include: ['src/app/**'] }
  }
})
```

### 示例用例

```ts
// src/app/launch/hooks/__tests__/globalVars.test.js
import { describe, it, expect } from 'vitest'
import { C, formatAmount, parseAmount } from '../globalVars'

describe('C(n,m) 组合数', () => {
  it('C(5,2) === 10', () => expect(C(5n, 2n)).toBe(10n))
  it('n < m 时返回 0n', () => expect(C(2n, 5n)).toBe(0n))
})

describe('金额单位', () => {
  it('formatAmount 默认按 GLC decimals=18', () => {
    expect(formatAmount(10n ** 18n)).toBe('1')
  })
  it('parseAmount USDT decimals=6', () => {
    expect(parseAmount('1', 6)).toBe(1_000_000n)
  })
})
```

---

## 第 2 层：组件 / Hook 测试 —— RTL + wagmi mock connector

### 测什么

交互逻辑、条件渲染、Owner 路由、i18n 切换、暗色模式、媒体查询响应。

### 关键点

- 使用 wagmi 官方 [`mock` connector](https://wagmi.sh/core/api/connectors/mock) 模拟钱包连接，避免依赖真实钱包。
- 每个测试用全新的 `QueryClient` 隔离 `@tanstack/react-query` 缓存。
- 把所有 Provider 包装成 `renderWithProviders(ui, { chainId, account, locale, isDark })` 工具函数，复用于所有测试。

### 推荐覆盖的关键路径

- `template.js`：`isConnected && isOwner` → management 导航项动态出现/消失（依赖 `NEXT_PUBLIC_OWNER_ADDRESS`）。
- `useAddress()`：切链时返回的合约地址正确切换（直接对照 `launch/address.json`，链 1 / 11155111 / 17000 / 31337）。
- `useWrite`：状态机的四种转换 `loading → pending → confirm → success` 与 `loading → error`。
- `useI18nLocale`：`localStorage['global-locale']` 持久化与按需 `import('/messages/${locale}.json')`。
- `useDark`：`<html data-bs-theme>` 与 ConnectKit 的同步切换。

### renderWithProviders 草图

```tsx
// test/renderWithProviders.jsx — 实际实现见仓库内同名文件
import { render } from '@testing-library/react'
import { WagmiProvider, createConfig, http } from 'wagmi'
import { mock } from 'wagmi/connectors'
import { hardhat } from 'wagmi/chains'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

export function renderWithProviders(ui, { account, chainId = 31337 } = {}) {
  const config = createConfig({
    chains: [hardhat],
    connectors: account ? [mock({ accounts: [account] })] : [],
    transports: { [hardhat.id]: http() }
  })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <WagmiProvider config={config}>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </WagmiProvider>
  )
}
```

---

## 第 3 层：合约集成测试 —— Anvil + viem（**最有价值**）

> 这是本项目最值得投资的一层。业务逻辑大部分在链上，mock 永远测不出真问题。

### 为什么必须做

- `launch/address.json` 里 chainId `31337` 已预填本地合约地址，说明本地链路已通。
- 已经踩过链特异性坑：`launch/hooks/address.js` 里硬编码了 `chainId === 11155111` 时 DAI 不支持 permit 的特例。这种 bug 只有真实链能捕获。
- 涉及 `bigint` 精度、permit 签名、deadline、区块号等时间相关逻辑，mock 化代价反而更高。

### 方案

- 用 [Anvil](https://book.getfoundry.sh/anvil/)（或 hardhat node）启动本地 31337 链。
- 部署一整套合约（与生产一致的部署脚本），更新或对齐 `address.json` 的 31337 段。
- 用 viem 直接驱动 `useGreatLotto / usePrizePool / useInvestmentCoin` 等 hook 内部调用路径，跑端到端业务路径：
  - **购票路径**：`issueTicket`（permit 与非 permit 两条路） → 等区块 → `mine` 查到票
  - **开奖路径**：到达 targetBlock → `checkDraw` → `executor reward` 结算
  - **投资 / DAO 路径**：`deposit / redeem`、`vote` 等
  - **多代币组合**：USDT/USDC/DAI/WETH/GLC/GLETH 各跑一条最小用例

### CI 集成

```jsonc
// package.json
{
  "scripts": {
    "test:contract": "concurrently -k -s first \"anvil --silent\" \"vitest run --config vitest.contract.config.js\""
  }
}
```

或者在 `vitest` 的 `globalSetup` 里 spawn anvil。

---

## 第 4 层：E2E 冒烟 —— Playwright

钱包交互的 E2E 有两条路，**起步推荐第二条**：

| 方案 | 适合场景 | 代价 |
|---|---|---|
| Synpress / Headless MetaMask | 真实端到端，覆盖 ConnectKit 弹窗 | 慢、CI 不稳定 |
| Playwright + wagmi mock connector | 覆盖 90% 流程，CI 友好 | 不能验证 ConnectKit 弹窗本身 |

### 冒烟用例（最多 5 条）

1. 首页加载 → 点击 Launch App → 进入 `/launch/issue`。
2. 模拟连接钱包 → 顶部出现地址按钮。
3. issue 页面：选号 → 提交 → 出现 pending 交易条。
4. mine 页面：能看到刚才的票。
5. 切换语言 / 暗色模式：UI 跟随变化、`localStorage` 持久化。

> 不追求覆盖率，只防止"白屏级"事故。

---

## 第 5 层：视觉 / 多语言回归（可选）

支持 7 种语言 × 明暗 × 三档断点，UI 排版坑很多。

- **Storybook + Chromatic**：把 `header / footer / bottomNav / connectKitButtonCustom / setting` 等通用组件拍照；改文案或 CSS 时自动 diff。
- 轻量替代：Playwright 的 `toHaveScreenshot()` 跑 `(zh-CN | en | ja) × (light | dark) × (mobile | desktop)` 共 12 张关键页快照。

---

## 推荐落地顺序与时间预估

| 阶段 | 内容 | 预估 | 累计交付价值 |
|---|---|---|---|
| 1 | 第 0 层：TS 校验进 CI + ESLint 强化 | 半天 | 阻断一类隐性回归 |
| 2 | 第 1 层：`globalVars.js` 100% 覆盖 + 关键纯函数 | 1–2 天 | 金额、组合数、错误归一化稳了 |
| 3 | 第 3 层：Anvil fixture + 1 条 issueTicket 端到端路径 | 2–3 天 | 链上主路径有保护 |
| 4 | 第 3 层补全：开奖 / 投资 / DAO 路径 | 持续 | 核心业务全面覆盖 |
| 5 | 第 2 层：每写新组件顺手补 | 持续 | 组件级回归保护 |
| 6 | 第 4、5 层：稳态后再上 | —— | 用户级体验保护 |

---

## 主要 tradeoff

E2E 真钱包测试看起来"最像用户"，但维护成本极高。**本项目最高 ROI 的不是 E2E，而是第 3 层：本地 Anvil + 真实合约 + viem 直接调用**——复杂度集中在"链 + 代币 + 合约"的组合空间里，mock 永远还原不出。

如果只能做一件事，就把第 3 层的 issueTicket 端到端路径打通；如果只能做两件事，再加上第 1 层 `globalVars.js` 的全覆盖。

---

## 目录约定（建议）

```
src/app/
  launch/hooks/__tests__/        # 第 1、2 层
  launch/hooks/contracts/__tests__/  # 第 3 层（按合约组织）
test/
  setup.js                        # vitest setup
  renderWithProviders.jsx         # RTL Provider 工具
  fixtures/
    anvil.js                      # 启动/部署/重置 Anvil
e2e/                              # 第 4 层 Playwright
  smoke.spec.js
```

测试文件命名：`*.test.js` 与被测文件同目录的 `__tests__/` 子目录中。
