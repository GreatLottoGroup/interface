# 核心流程 E2E 测试方案

> 启动日期：2026-06-15
> 关联计划：`~/.claude/plans/iridescent-roaming-phoenix.md`
> 既有测试现状：[testing-strategy.md](./testing-strategy.md)（单元 + 组件 + 1 个 anvil 烟囱）
> 性质：为两条核心业务流程补真浏览器端到端测试，先本地可跑、暂不配 CI

## 背景与目标

interface 仓现有测试为三层：单元（Vitest/jsdom）、组件（RTL + wagmi mock connector）、1 个 anvil 合约烟囱测试（[test/contract/anvil.smoke.test.js](../test/contract/anvil.smoke.test.js)）。**没有任何端到端测试** —— 真浏览器渲染、ConnectKit 钱包连接、真实链上读写、Pyth 异步开奖回调这条「用户视角全链路」从未被自动验证。

本方案为两条核心流程补真浏览器 E2E（Playwright），在本地一条 anvil 31337 链上用真实静态前端 + 注入式无头钱包驱动 happy-path，断言到「Drawn + 金额展示」：

1. **彩票（GreatLottoCore）**：连钱包 → 选号/选币 → 立即开奖购买 → MockEntropy 触发回调 → `/launch/lottery/mine` 看到中奖结果。
2. **刮刮卡（ScratchCard）**：连钱包 → 创建卡（awards） → 进卡详情 buyAndDraw → MockEntropy 触发回调 → 刮层揭示 + 中奖金额。

## 关键技术决策（已核实）

- **工具选 Playwright**（非 Cypress）：多 tab/弹窗、静态站点、与现有 viem/anvil 栈契合。
- **钱包：注入式无头 provider，零真实 MetaMask**。anvil dev 账户（`0xf39F…`，私钥 `0xac09…`）**解锁**，节点自己能签 `eth_sendTransaction`。注入的 `window.ethereum` 只需把 JSON-RPC 转发给 anvil 即可完成签名 + 广播。
- **RPC 转发走 Playwright `page.exposeFunction` 到 Node 侧执行**（viem），**不在浏览器里直接 fetch anvil**：`next dev --experimental-https` 是 HTTPS 页面，浏览器直连 http 的 anvil 会被**混合内容拦截**；Node 侧转发彻底绕开。
- **链状态：快照优先 + 变更自动重部署**。提交 `anvil --dump-state` 快照 + 已部署地址 + 内容指纹；setup 时指纹匹配则 `--load-state` 秒级加载，否则全新 anvil 跑三套 ignition 部署并重生成快照。
- **开奖回调靠 `MockEntropy.mockReveal(...)` 手动触发**：测试侧用 viem 从 request 事件解析 `sequenceNumber`，再调 mockReveal 完成回调。
  - ScratchCard：`mockReveal(address requester, uint64 seq, bytes32 random)`（requester = ScratchCard 地址）
  - GreatLottoCore：`mockReveal(address provider, uint64 seq, bytes32 random)`（签名不同，按各仓 ABI 调）
- **payToken 缺口（实现期必须解决）**：31337 的 [address.json](../src/app/launch/address.json) 里 payToken `USDC` 指向 `0xaf88…`（Arbitrum 真实地址，本地未部署），infrastructure 本地白名单也是该地址，本地**没有可支付的真实 ERC20**。deploy 编排须额外部署一个 MockERC20 稳定币、加入 GLC 白名单、铸给测试账户，并把这个真实地址喂给前端（见「最小 app 改动」）。

## 关键文件（已定位）

**前端流程入口**
- 彩票购买：[lottery/issue/page.js](../src/app/launch/lottery/issue/page.js) + [issue/components/issue.js](../src/app/launch/lottery/issue/components/issue.js)；勾选 "Draw immediately after issue" → `issueTicketAndDraw(IssueParam, userRandomNumber){value:fee}`
- 彩票结果：[lottery/mine/page.js](../src/app/launch/lottery/mine/page.js) + [mine/components/tickets.js](../src/app/launch/lottery/mine/components/tickets.js)（复用 `useDrawWatcher`/`DrawStateBadge`；drawn 时显示 `Numbers`/`Award … GLC`）
- 刮刮卡创建：[scratchcard/issue/page.js](../src/app/launch/scratchcard/issue/page.js)（`AwardEditor` → `issueScratchCard(IssueParam)`）
- 刮刮卡买开：[scratchcard/card/page.js](../src/app/launch/scratchcard/card/page.js)（`buyAndDraw(BuyParam, userRandomNumber){value:fee}`）
- 刮层/进度：[ScratchOverlay.jsx](../src/app/launch/scratchcard/components/ScratchOverlay.jsx)（jsdom/无 canvas 回退为可点击按钮）、[DrawProgress.jsx](../src/app/launch/scratchcard/components/DrawProgress.jsx)
- 合约 hook：[hooks/contracts/GreatLotto.js](../src/app/launch/hooks/contracts/GreatLotto.js)、[hooks/contracts/ScratchCard.js](../src/app/launch/hooks/contracts/ScratchCard.js)
- 地址解析：[hooks/address.js](../src/app/launch/hooks/address.js)（读 [address.json](../src/app/launch/address.json) 按 chainId 分组）
- 钱包按钮：[components/connectKitButtonCustom.js](../src/app/launch/components/connectKitButtonCustom.js)；wagmi/ConnectKit 配置 [launch/layout.js](../src/app/launch/layout.js)（`NEXT_PUBLIC_ENABLE_HARDHAT==='true'` 启用 hardhat 31337）

**事件（解析 seq）**
- `LottoDrawRequested(indexed tokenId, indexed sequenceNumber uint64, indexed requester)` — [abi/GreatLotto.json](../src/app/abi/GreatLotto.json)
- `ScratchCardDrawRequested(… sequenceNumber …)` — [abi/ScratchCard.json](../src/app/abi/ScratchCard.json)

**部署编排（三仓，确定性地址）**
- infra 先：`../../infrastructure/ignition/modules/infrastructure.js`（部署 `GreatLottoCoinTest` 含 `mintFor(addr,amount)` admin 铸币、DaoCoin、DaoBenefitPool、SalesChannel）
- core：`../../GreatLottoCore/ignition/modules/GreatLottoCoreLocal.js`（自带 MockEntropy）
- scratchcard：`../../ScratchCard/ignition/modules/ScratchCardLocal.js`（自带 MockEntropy）
- 各仓 `ignition/parameters/localhost.json`；MockEntropy 源：`*/contracts/mocks/MockEntropy.sol`
- 复用现成的 [test/contract/anvilFixture.js](../test/contract/anvilFixture.js)（spawn anvil、viem 客户端、dev 账户）作为 anvil 启动基座

## 实现步骤

### 1. 依赖 & 脚本
- `pnpm add -D @playwright/test`；`pnpm exec playwright install chromium`
- package.json 增：`"e2e": "playwright test"`、`"e2e:ui": "playwright test --ui"`、`"e2e:deploy": "node e2e/setup/deploy.js"`（重生成快照）

### 2. 目录结构（全部新建于 `interface/e2e/`）
```
playwright.config.js              # webServer=pnpm dev(https,ignoreHTTPSErrors) + globalSetup/Teardown
e2e/
  setup/
    global-setup.js               # 指纹比对 → load-state 或 重部署；导出 anvil 端口/地址给测试
    global-teardown.js            # 停 anvil
    deploy.js                     # 编排三仓 ignition 部署 + 部署MockERC20+白名单+mintFor+dumpState
    chain.js                      # anvil 起停（复用 anvilFixture 思路）、load/dump state
  fixtures/
    wallet.js                     # Playwright fixture：addInitScript 注入 window.ethereum + exposeFunction RPC 转发
    addresses.js                  # 读 e2e/state/addresses.json，供测试与注入用
  helpers/
    mockReveal.js                 # 从 receipt 解析 seq + 调 MockEntropy.mockReveal（viem，Node侧）
    connect.js                    # 驱动 ConnectKit 模态点击 injected/MetaMask 完成连接
  state/
    anvil-state.json              # 提交的 dump-state 快照（生成物）
    addresses.json                # 提交的已部署地址 + payToken/mockEntropy 地址
    manifest.json                 # 三仓合约 artifacts 内容指纹（决定是否重部署）
  lottery.spec.js
  scratchcard.spec.js
```

### 3. 无头钱包（`fixtures/wallet.js`）
- `page.exposeFunction('__anvilRpc', ({method,params}) => nodeViemTransport.request(...))`（Node 侧连 `http://127.0.0.1:<port>`）。
- `page.addInitScript`：页面加载前装 `window.ethereum`：`isMetaMask:true`；`eth_accounts/eth_requestAccounts`→返回测试账户；`eth_chainId`→`0x7a69`；其余 → `window.__anvilRpc({method,params})`；`on/removeListener` 空实现。
- `helpers/connect.js`：点 "Connect Wallet" → ConnectKit 模态里点 injected/MetaMask 条目 → 断言已连接（地址截断显示）。

### 4. 链状态编排（`global-setup.js` + `deploy.js`）
- 计算 manifest 指纹（三仓 `artifacts/**` 或合约源哈希）。
- 命中快照 → `anvil --load-state e2e/state/anvil-state.json`（秒级）。
- 未命中 → 全新 anvil → 依次 ignition 部署 infra/core/scratchcard → **deploy.js 额外**：部署 MockERC20（USDC，6 decimals）、`GreatLottoCoin` 白名单加币、给测试账户充值并对各 spender（彩票=`PrizePoolContractAddress`、刮刮卡=`ScratchCardContractAddress`）预 approve（或测试内 approve）→ 写 `addresses.json`（含 mock USDC + 两个 MockEntropy）→ `anvil_dumpState` 落 `anvil-state.json` + 写 manifest。
- 确定性地址使 core/scratchcard 合约地址与现有 `address.json` 31337 块一致；**唯一需覆盖的是 payToken（及 mock entropy）地址**。

### 5. 最小 app 改动（仅此一处，E2E 专用、生产无副作用）
- [hooks/address.js](../src/app/launch/hooks/address.js)：解析后若存在 `globalThis.__E2E_ADDRESSES__`（仅 E2E 经 `addInitScript` 注入）则浅合并覆盖该 chainId 的 `payToken`/`contracts`（**已限定仅 `chainId 31337` 生效**，杜绝误注入改写真实网络的合约/spender 地址）。生产构建该全局恒为空，行为不变。
- wallet fixture 在 `addInitScript` 里把 `addresses.json` 的 31337 payToken（指向 mock USDC）注入为 `window.__E2E_ADDRESSES__`，修正本地无真实 USDC 的缺口。

### 6. 测试用例

**lottery.spec.js**
1. connect → 进 `/launch/lottery/issue`
2. 选 6 蓝 1 红、倍数 1、币种=注入的本地 USDC、勾选 "Draw immediately after issue"
3. （必要时先 approve mock USDC 给 PrizePool）点 "Issue & Draw" → 等 tx mined
4. Node 侧解析 `LottoDrawRequested` 取 `sequenceNumber` → `mockReveal(GLCore MockEntropy)`
5. 进 `/launch/lottery/mine` → 断言该票 `DrawStateBadge`='drawn' 且出现 `Numbers`/`Award … GLC`

**scratchcard.spec.js**
1. connect → 进 `/launch/scratchcard/issue`
2. 填名称/描述/币种、`AwardEditor` 配 1~2 档 awards、数量；点 "Issue ScratchCard" → 等 mined，解析新 `tokenId`
3. 进 `/launch/scratchcard/card?tokenId=<id>`，数量=1，（必要时 approve）点 "Buy & Draw" → 等 mined
4. Node 侧解析 `ScratchCardDrawRequested` 取 seq → `mockReveal(ScratchCard MockEntropy, requester=ScratchCard)`
5. 断言 `DrawProgress` → 'drawn'；`ScratchOverlay` 走 jsdom/无 canvas 回退点击揭示 → 断言出现中奖金额（`Bonus:`）

> awards 配置保证「必中非零奖」（如全部份额给一档非零 prize），使断言稳定；userRandomNumber 用固定 CSPRNG 值即可（本地确定性）。

## 验证

1. `cd interface && pnpm e2e:deploy` 生成 `e2e/state/*`（首跑全新部署）。
2. `pnpm e2e` 全绿：两条 spec 各自走完 connect→buy→reveal→assert。
3. `pnpm e2e:ui` 可视化逐步排查；失败留存 trace/screenshot（playwright.config 开 `trace:'on-first-retry'`）。
4. 回归：改动任一仓合约后重跑 `pnpm e2e` —— 指纹不匹配应自动触发重部署并刷新快照，仍全绿。
5. 既有 `pnpm test:run` / `pnpm test:contract` 不受影响（Playwright 目录经 vitest `exclude` 隔离，需在 vitest 配置排除 `e2e/**`）。

## 待实现期确认的风险点
- **本地稳定币/白名单缺口**：确认 GLC（`GreatLottoCoinTest`）白名单的增删接口名与权限（`mintFor` 已知；`addToken`/`setToken` 待核 infra `GreatLottoCoin` 实际 API），决定 deploy.js 如何接入 mock USDC。
- **ConnectKit 模态选择器**：若 injected 条目文案/结构不稳，退路是在 E2E flag 下加一处「自动用 injected connector 连接」的测试钩子（再加一处极小 app 改动）。
- **三仓 ignition 部署耗时**：首跑/重生成快照较慢（~30–60s），命中快照后秒级；manifest 指纹要覆盖到真正影响地址/字节码的 artifacts。

## 进度（2026-06-15 完成）

- [x] 1. 依赖 & 脚本（`@playwright/test` 1.60 + `pnpm e2e/e2e:ui/e2e:headed/e2e:deploy`）
- [x] 2. 目录结构骨架（`e2e/` + 本地 `package.json {"type":"module"}`）
- [x] 3. 无头钱包 fixture（注入 EIP-1193 + EIP-6963；RPC 经 `exposeFunction` 转 Node；wagmi 自动重连）
- [x] 4. 链状态编排（[e2e/setup/deploy.js](../e2e/setup/deploy.js) + [chain.js](../e2e/setup/chain.js) + global-setup/teardown；快照用 `anvil_dumpState`/`anvil_loadState` RPC，**非** `--load-state` 文件 flag）
- [x] 5. app 改动（见下）
- [x] 6. 两条 spec：[lottery.spec.js](../e2e/lottery.spec.js)、[scratchcard.spec.js](../e2e/scratchcard.spec.js)
- [x] 7. 验证：`pnpm e2e` **2 passed (2.3m)**；既有 `pnpm test:run` **210 passed** 零回归；快照 `e2e/state/{anvil-state,addresses,manifest}.json` 已生成

### 实现期落实的关键细节（与原计划的偏差）
- **浏览器**：本机仅缓存了 chromium 完整版，缺 chrome-headless-shell。playwright.config 用 `channel: 'chromium'`（完整 Chromium 新版 headless），免掉 headless-shell 依赖。
- **dev server 走 HTTP**（`pnpm exec next dev`，非 `--experimental-https`）：HTTPS 页面 fetch http 的 anvil 会被混合内容拦截（wagmi 自身的合约读取也走 8545），HTTP 彻底规避。
- **钱包自动连接**：wagmi/ConnectKit 借注入的 EIP-6963 provider 自动重连，页面通常已是已连接态；`connectWallet` 优先等地址芯片出现（30s），仅未连接才驱动模态。
- **支付币 = GLC + USDC**：`ScratchCardPayCoins` 恒为 `['USDC','GLC']`、生产与 E2E 同口径（**不再**按 `globalThis.__E2E_ADDRESSES__` 门控——历史上生产曾收窄为 `['USDC']`，使购买页只显示 USDC 且 E2E 无法召回，见 [globalVars.js](../src/app/launch/hooks/globalVars.js) 注释）；本地 GLC 用 `GreatLottoCoinTest`（`mintFor` 充值），USDC 经 fork 提供真实合约。
- **approve**：deploy 预 approve 两个 PrizePool max（spender 是 PrizePool 非 ScratchCard）。

## E2E 发现并修复的真实生产 bug（单测/组件测试 mock 了合约，均无法发现）

> ⚠️ 这些是改动了**生产前端代码**的真实修复，已过 210 单测回归。建议过一次 code review。

1. **deadline `??` 透传 `0n`**（[GreatLotto.js](../src/app/launch/hooks/contracts/GreatLotto.js) / [ScratchCard.js](../src/app/launch/hooks/contracts/ScratchCard.js)）：页面按「hook 回填」传 `deadline: 0n`，但 `?? ` 不拦 `0n` → `0n` 进合约 → `DeadLineExpiredTransaction` revert。**影响彩票 issueAndDraw + 刮刮卡 issue/buy 等所有传 `0n` 的路径**。改为 `resolveDeadline(...)`（`0n`/falsy 视为需回填）。
2. **刮刮卡 issue 币种选择器崩溃**（[issue/page.js](../src/app/launch/scratchcard/issue/page.js)）：`stableCoinList` 用 `Object.fromEntries(Object.entries(数组).filter(([k]) => ...))` 把币名数组错算成空对象，传给期望数组的 CoinPicker → `options.map is not a function`，**发行页一打开即崩**。改为对名称数组直接 `.filter`。
3. **刮刮卡金额单位**（issue/page.js）：price/awards 用 `parseAmount` 发成 **wei**,但合约要「整数枚」(内部 `getAmount` ×1e18)→ 二次放大 → `ERC20InsufficientBalance`。改为提交时转「整数枚」；卡详情页显示同步用 whole-token formatter（`fmtWhole`）。
4. **买家页 `card.payToken` 不存在**（[card/page.js](../src/app/launch/scratchcard/card/page.js)）：Card 结构体无 `payToken`（payToken 是 `BuyParam` 买家自选），旧代码从不存在的字段绑 payCoin → 永久 "Loading pay token"、买入按钮永久禁用。改为**买家自选币 CoinPicker**（默认首个允许币），并补 `chainId` 进绑定 effect 依赖。

## 代码 review 轮（2026-06-15，`/code-review` high effort）

7 维 finder × 验证后，修复以下（前端/E2E 范围内，已过 210 单测 + 2 E2E）：
- **分数金额静默截断**（[issue/page.js](../src/app/launch/scratchcard/issue/page.js) `toWhole` 整除 floor）：price + award prize 输入改 **整数 only**（`AwardEditor` prize 同步 `digitsOnly(...,true)`），并更新对应单测。合约只支持整数枚，分数本就无法表达。
- **bonus 显示单位**（[DrawProgress.jsx](../src/app/launch/scratchcard/components/DrawProgress.jsx)）：`ScratchCardDrawn.bonus` 是整数枚（非 wei），原 `formatUnits(bonus, decimals)` 显示成 `0.000…009`。card 页给 `PendingDrawList` 传 `formatBonus={fmtWhole}` 修正。
- **切链残留支付币**（[card/page.js](../src/app/launch/scratchcard/card/page.js)）：默认选币 effect 去掉 `!payCoin?.name` 守卫，切链/换账户时重选首币（对齐 issue 页），避免拿旧链 token 地址下单。
- **E2E webServer 端口冲突**（[playwright.config.js](../playwright.config.js)）：改用专用端口 **3100**（避开 `pnpm dev` 的 HTTPS:3000；`reuseExistingServer` 复用会让 HTTP 探测挂死）。
- **临时 params 清理 + 指纹**（[e2e/setup/deploy.js](../e2e/setup/deploy.js)）：temp `localhost.e2e.json` 清理移入 `runFullDeploy` 的 finally（覆盖失败/重部署路径）；指纹补入 `infrastructure.js` 模块 + 三个 `localhost.json` 参数。

> ⚠️ **合约侧严重 bug（超出本任务，需 ScratchCard 仓单独修 + 安全 review）**：`PrizePool.payBonus`/`payBonusStrict` 经基类 `_softPay`/`_transferTo` **直接转 `amount`(整数枚)而非 `getAmount(amount)`(wei)**。而 awards/price 是整数枚、`_prizePool` 存 `getAmount()`=wei。结果:创建者被 `collectForIssue` 拉走 `getAmount(totalBonus)` wei，赢家却只收到 `totalBonus` wei（尘埃），奖金锁死在池里、池账本几乎不减。Foundry 测试能过推测因断言的是 raw 整数增量、未校验经济语义。**这是真实的链上经济缺陷**。

### 遗留问题（已修复，2026-06-15）
- **bonus 回填**：共享 watcher [useDrawWatcher.js](../src/app/launch/hooks/useDrawWatcher.js) 原仅靠基类 `RequestFulfilled`(无金额)判 drawn，`result.bonus` 从未填过 → "Bonus:" 行是死代码。已加可选 `bonusEvent`/`bonusField`：`findFulfilledSeqs` 改返回 Map，按**同一回调 tx 的 txHash** 配对产品 `ScratchCardDrawn(...,bonus)`。刮刮卡绑定 [scratchcard/hooks/useDrawWatcher.js](../src/app/launch/scratchcard/hooks/useDrawWatcher.js) 传入该事件。对测试注入的 Set 向后兼容(`.has` + `.get?.`)。scratchcard spec 已收紧回断言 "Bonus:"。
- **i18n 缺键**：[DrawProgress.jsx](../src/app/launch/scratchcard/components/DrawProgress.jsx) `STATE_KEYS.requested` 改映射到 `pending`(复用 "Awaiting Pyth callback"),body 统一传 `{elapsed}`，消除 `MISSING_MESSAGE: drawProgress.requested.title`。
- **浏览器**：headless-shell-1223 已装，`playwright.config.js` 去掉 `channel:'chromium'`，回归标准 headless。
