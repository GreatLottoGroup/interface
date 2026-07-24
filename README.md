# GreatLotto Interface

GreatLottoGroup 的前端 DApp：Next.js 14 App Router + 静态导出（`output: 'export'`），Web3 栈用 **wagmi 2 + viem 2**（不用 ethers），包管理用 **pnpm**，**纯 JS 不做 TS**。消费 `infrastructure` / `GreatLottoCore` / `ScratchCard` 三仓的合约 ABI。

## 开发

```bash
pnpm install
pnpm dev            # 本地 dev server（HTTP，next dev -H 0.0.0.0，局域网可访问）
pnpm dev:https      # 本地 HTTPS dev server（next dev --experimental-https，证书在 ./certificates）
```

打开 http://localhost:3000 （用 `pnpm dev:https` 时打开 https://localhost:3000）。

## 构建 / 部署

```bash
pnpm build          # 静态导出到 out/
```

## 测试

测试分四层，详细方案见 [doc/testing-strategy.md](doc/testing-strategy.md)。日常命令：

```bash
pnpm test           # Vitest watch（单元 + 组件/Hook 测试，jsdom）
pnpm test:run       # Vitest 单跑（CI 用）
pnpm test:ui        # Vitest 可视化
pnpm test:coverage  # 覆盖率
pnpm test:contract  # anvil 合约烟囱测试（无 foundry 自动跳过）
```

### 端到端测试（E2E，Playwright）

真浏览器端到端测试，覆盖两条核心业务流程的 happy-path（连钱包 → 购买/创建 → Pyth 异步开奖回调 → 看到中奖结果）：

1. **彩票（GreatLottoCore）**：连钱包 → 选号/选币 → 立即开奖购买 → 回调 → `/launch/lottery/mine` 看到中奖。
2. **刮刮卡（ScratchCard）**：连钱包 → 创建卡（awards）→ 卡详情 buyAndDraw → 回调 → 刮层揭示 + 中奖金额。

完整方案与设计决策见 [doc/e2e-core-flows-plan.md](doc/e2e-core-flows-plan.md)。

#### 命令

```bash
# 首次准备：装 Playwright 浏览器（仅需一次）
pnpm exec playwright install chromium

# 跑全部 E2E（自动起 anvil + dev server）
pnpm e2e

# 可视化逐步排查
pnpm e2e:ui

# 有头模式（看真实浏览器）
pnpm e2e:headed

# 仅重新生成链快照（改了任一仓合约后想手动刷新时）
pnpm e2e:deploy
```

> `pnpm e2e` 是自包含的：Playwright `globalSetup` 会自动拉起本地 anvil（31337）并加载/部署合约，`webServer` 会自动起一个 HTTP dev server（专用端口 **3100**），跑完自动清理。无需手动开 `pnpm dev` 或 anvil。

#### 它是怎么跑起来的

- **链**：本地一条 anvil 31337。`e2e/setup/deploy.js` 编排三仓 ignition 部署（infra → core → scratchcard，确定性地址需 fresh 链 account#0），再给测试账户 `mintFor` GLC + 预 approve 两个 PrizePool。
- **快照优先**：链状态存 `e2e/state/{anvil-state,addresses,manifest}.json`。`manifest` 是三仓合约的内容指纹——命中则用 `anvil_loadState` RPC 秒级加载；不匹配则全新 anvil 重部署并刷新快照。**改了任一仓合约重跑 `pnpm e2e` 会自动重部署**。
- **钱包**：注入式无头钱包（`window.ethereum` EIP-1193 + EIP-6963 announce），wagmi/RainbowKit 自动重连，无需点 Connect。RPC 经 Playwright `exposeFunction` 转到 Node 侧 viem 执行。
- **dev server 走 HTTP**（不加 `--experimental-https`）：HTTPS 页面 fetch http 的 anvil 会被混合内容拦截，HTTP 彻底规避。
- **支付币 = GLC + USDC**：`ScratchCardPayCoins` 恒为 `['USDC','GLC']`、生产与 E2E 同口径（**不再**按 `globalThis.__E2E_ADDRESSES__` 门控——历史上生产曾收窄为 `['USDC']`，使购买页只显示 USDC 且 E2E 无法召回，见 [globalVars.js](src/app/launch/hooks/globalVars.js) 注释）；本地 GLC 用 `GreatLottoCoinTest`（`mintFor` 充值），USDC 经 fork 提供真实合约。
- **开奖回调**：测试侧从 request 事件解析 `sequenceNumber`，调 `MockEntropy.mockReveal(...)` 完成回调（ScratchCard 版首参 = requester，Core 版首参 = provider）。

#### 排错

- 失败留存 trace / screenshot / video（见 `playwright.config.js` 的 `trace/screenshot/video`），用 `pnpm e2e:ui` 或 `pnpm exec playwright show-report` 查看。
- 端口 3100 被占：默认 `reuseExistingServer`（非 CI）会复用已存在的 server；若残留进程导致 HTTP 探测挂死，先杀掉占用 3100 的进程再重跑。
- 浏览器缺失：`pnpm exec playwright install chromium`。
- 想看链上发生了什么：`pnpm e2e:headed` 看真实浏览器，或检查 `e2e/state/addresses.json` 拿到本地部署地址后用 `cast` 查询。

#### 目录结构

```
playwright.config.js          # webServer(HTTP:3100) + globalSetup/Teardown
e2e/
  setup/
    global-setup.js           # 指纹比对 → loadState 或重部署
    global-teardown.js        # 停 anvil
    deploy.js                 # 编排三仓 ignition 部署 + mintFor + approve + dumpState
    chain.js                  # anvil 起停、load/dump state
  fixtures/wallet.js          # 注入 window.ethereum + exposeFunction RPC 转发
  helpers/                    # connect / mockReveal / scratchcard
  state/                      # 提交的快照（anvil-state / addresses / manifest）
  03-lottery-buy-and-draw.spec.js   # 编号 spec（彩票流程示例）
  09-scratch-buy-and-draw.spec.js   # 编号 spec（刮刮卡流程示例）
  ...                               # 共 25+ 个编号 spec（见 e2e/*.spec.js）
```

## 许可证

本前端 DApp 以 **AGPL-3.0-or-later**（GNU Affero General Public License v3.0 或更新版本）授权，全文见 [LICENSE](LICENSE)。AGPL 在 GPL 基础上补上「网络托管即分发」条款：任何通过网络向用户提供本软件（含修改版）的部署，都必须向这些用户提供对应的完整源码。

> 合约仓采用不同许可证：`ScratchCard` / `GreatLottoCore` 为 **BUSL-1.1**（保护期至 2030-07-24 后转 GPL-3.0-or-later），`infrastructure` 为 **GPL-3.0**。
