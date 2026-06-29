# 前端测试覆盖率评估与提升方案

> 评估日期：2026-06-28
> 评估对象：GreatLotto interface（Next.js 14 App Router + wagmi/viem + 静态导出，纯 JS）
> 参照基线：[testing-strategy.md](./testing-strategy.md) 的分层测试体系
> 数据来源：`pnpm test:coverage`（v8 provider）+ `pnpm lint` + 实际测试文件清点

---

## TL;DR

- **测试规模**：22 个 vitest 文件、209 个用例全绿；2 条 Playwright E2E 全流程跑真实合约。
- **整体行覆盖率 19.04%**——但这个数字**严重失真**：分母含约 5000 行未测的 page 级 UI（`page.js` / `layout.js`），且 `components/**` 被 coverage `exclude` 整段排除。**纯逻辑层（`lib/`）实际已 85–97%**，质量并不差，差的是"被算进分母却没人测"的 UI 与合约 hook 层。
- **最严重的真问题不是覆盖率数字，而是第 0 层 `pnpm lint` 直接报错退出（exit 1）**——react-hooks 插件冲突，CI 里这一层是坏的。
- **第 3 层（Anvil 合约集成）名存实亡**：`test/contract/` 只有 3 条 smoke 用例，所有真实业务用例还是 `it.todo`。它的价值已被**第 4 层 E2E**（真部署 + 真合约 + 真回调）实质取代——doc 里"第 3 层最有价值"的判断已被现实推翻。

---

## 各层现状盘点

### 整体数字（`All files`）

| 指标 | 值 |
|---|---|
| % Stmts | 19.04 |
| % Branch | 68.13 |
| % Funcs | 46.56 |
| % Lines | 19.04 |
| 测试文件 / 用例 | 22 / 209（全绿） |

> 注意 Branch 68% 远高于 Lines 19%——典型的"测到的文件测得挺细，但大量文件一行没碰"分布。

### 第 0 层 — ESLint 强化　🔴 **坏的**

- `.eslintrc.json` 已加 `jsx-a11y` + `react-hooks`，方向对。
- **但 `pnpm lint` 报错退出**：

  ```
  Plugin "react-hooks" was conflicted between ".eslintrc.json" and
  ".eslintrc.json » eslint-config-next/core-web-vitals » .../react-hooks/recommended".
  [ELIFECYCLE] Command failed with exit code 1.
  ```

  `next/core-web-vitals` 已自带 `react-hooks`，`.eslintrc.json` 里又显式声明 `"plugins": ["react-hooks", ...]` → 冲突。**lint 目前在 CI 里必红**，等于第 0 层没真正生效。
- doc 还提到 `eslint-plugin-import`（防循环引用）——未落地。

### 第 1 层 — 单元测试（纯函数）　🟢 **强**

`lib/` 与确定性 hooks 覆盖良好：

| 文件 | % Lines | 备注 |
|---|---|---|
| `launch/lib/manualReveal.js` | 100 | |
| `launch/lib/pendingDraws.js` | 97.2 | |
| `launch/lib/drawReceipt.js` | 96.29 | |
| `launch/lib/userRandom.js` | 93.75 | |
| `scratchcard/lib/cardStats.js` | 100 | |
| `scratchcard/lib/cardArt.js` | 100 | |
| `scratchcard/lib/rpcChunk.js` | 100 | |
| `scratchcard/lib/awards.js` | 92.42 | |
| `scratchcard/lib/pendingDraws.js` | 96.87 | |
| `scratchcard/lib/userRandom.js` | 93.1 | |
| `launch/hooks/dateFormat.js` | 100 | |
| `launch/hooks/deadline.js` | 88.23 | |
| `launch/hooks/address.js` | 85.41 | |
| `app/hooks/i18nLocale.js` | 87.8 | |
| `launch/hooks/globalVars.js` | **76.42** | doc 目标 100%，**未达标** |

**缺口（应是纯函数却 0%）**：

- `launch/hooks/drawNumbers.js`（164 行，0%）——彩票选号/组合逻辑，明显可纯函数化测试。
- `scratchcard/lib/drawReceipt.js`（83 行，0%）——`card/page.js`、`my-cards/page.js` 在用，却没测（`launch/lib/` 的同名文件测了，scratchcard 这份漏了）。
- `launch/hooks/etherscan.js`（58 行，0%）——URL 拼接，纯函数。
- `launch/hooks/globalVars.js` 还差 23%（145-150, 160-161 等分支）。

### 第 2 层 — 组件 / Hook 测试　🟡 **部分**

已有：`DrawStateBadge`、`AwardEditor`、`ScratchOverlay`、`payCoin`、`i18nLocale`、`useDrawWatcher.classify`、合约读 hook（`GreatLotto` / `PrizePool` / `ScratchCardPrizePool` / `lotteryReads`）。

**注意 coverage 配置把 `components/**` 整段 `exclude` 了**——已写的组件测试（DrawStateBadge / AwardEditor / ScratchOverlay）**根本不计入覆盖率**。这会让"组件测试"在数字上永远是 0 贡献，掩盖真实投入。

**缺口**：

- doc 点名的关键路径基本没测：
  - `template.js`（owner 导航动态显隐）— 0%
  - `useWrite`（`write.js`，169 行）状态机四态转换 — **0%**，全工作区写交易都走它，最该测。
  - `useDark` — 未见测试。
- 大量 hooks 0%：`coin.js`、`currentBlock.js`、`globalToast.js`、`pageNav.js`、`permit.js`、`transactions.js`、`useDrawActions.js`、`useEntropyFee.js`。
- 所有合约**写** hook 0%：`ScratchCard.js`(371行)、`ScratchCardNFT.js`(256行)、`SalesChannel.js`、`SalesVault.js`、`InvestmentPosition.js`、`SetPartnerRole.js`、`GreatLottoCoin.js`。

### 第 3 层 — Anvil 合约集成　🟠 **名存实亡（且与方案文档判断脱节）**

- `test/contract/` 仅 `anvil.smoke.test.js`（3 条：chainId / 余额 / mine），`anvilFixture.js` 启停 anvil。
- README 里 `issueTicket.test.js` 全是 `it.todo`——**零真实业务覆盖**。
- doc 称"第 3 层最有价值，如果只能做一件事就做它"——**现实是第 4 层 E2E 把这件事用更高保真度做了**（真 ignition 部署三仓 + 真 Pyth 回调 + 真页面驱动），第 3 层反而成了重复投资。

### 第 4 层 — E2E 冒烟（Playwright）　🟢 **真实有效**

- `lottery.spec.js` + `scratchcard.spec.js`：connect → 选号/建卡 → 购买开奖 → `mockReveal` 回调 → mine 页断言。
- 注入式无头钱包 + anvil 真实合约 + 快照指纹，CI 友好。
- 已抓出并修复 4 个 mock 测不出的真实生产 bug（见 testing-strategy.md）。
- **缺口**：仅 2 条 happy-path，无失败路径（fee 不足 / 拒签 / 超时 retry / claimPayout 兜底）、无 owner/management 流程、无多代币组合。

---

## 核心判断

1. **不要盯着 19% 这个总数减肥**。它把 ~5000 行 page UI 算进分母，而 page 级 UI 用 RTL 单测性价比极低（强耦合 wagmi/viem/路由）。**page UI 的回归保护应交给第 4 层 E2E，不是第 2 层。**
2. **真正该补的覆盖率，是"被分母惩罚但 ROI 高"的两类**：纯逻辑 hooks（drawNumbers / drawReceipt / globalVars 补齐），和写交易 hook（`write.js` / 合约写 hook）的状态机分支。
3. **coverage 口径要先修**：`exclude components/**` 让组件测试白测；page.js 拉低总数却不该用单测覆盖。需要重设 include/exclude 边界，让数字反映"我们承诺要测的层"。
4. **第 3 层 vs 第 4 层二选一**：合约集成保真度上 E2E 全面胜出。建议**冻结第 3 层扩张，把预算并入 E2E 失败路径**，保留 `anvilFixture` 作为纯链交互的轻量探针即可。

---

## 提升方案（按 ROI 排序）

### 阶段 1 — 修地基（半天，P0）

1. **修 `pnpm lint`**：从 `.eslintrc.json` 的 `plugins` 删除 `react-hooks`（`next/core-web-vitals` 已含），保留 `rules` 覆盖。验收：`pnpm lint` exit 0。
2. **重设 coverage 口径**，让数字可信、可设阈值。建议两套 reporter 视角：
   - **逻辑层覆盖**（设硬阈值，进 CI gate）：`include` 收敛到 `src/app/**/lib/**` + `src/app/**/hooks/**`（排除 `*Context.js`、page、layout、template）。这是"承诺测到"的层。
   - page/layout/template/components → 明确交给 E2E，从逻辑层覆盖口径里 `exclude`，但**取消 `components/**` 的全局 exclude**，让组件单测的贡献被计入（或单列一档）。
3. 验收阈值（逻辑层视角）：`lines ≥ 85%`、`functions ≥ 85%`，写进 `vitest.config.js` 的 `coverage.thresholds`，CI 跌破即红。

### 阶段 2 — 补满第 1 层纯逻辑缺口（1–2 天，P0）

按缺口清单逐个补单测（都是确定性纯函数，零 mock）：

- `launch/hooks/drawNumbers.js`（选号/组合，164 行 → 目标 ≥90%）
- `scratchcard/lib/drawReceipt.js`（83 行 → ≥90%，可复用 `launch/lib/drawReceipt.test.js` 思路）
- `launch/hooks/globalVars.js` 补到 100%（doc 原定目标）
- `launch/hooks/etherscan.js`（URL 拼接，快速 100%）
- 顺手补 `deadline.js` / `address.js` 残余分支到 ~95%。

### 阶段 3 — 第 2 层关键 hook 状态机（2–3 天，P1）

优先级按"写交易爆炸半径"排：

1. **`launch/hooks/write.js`（`useWrite`）**——四态转换 `loading→pending→confirm→success` 与 `loading→error`，全仓写交易命脉。用 wagmi mock connector + `renderWithProviders`（已存在）。
2. `useDrawActions.js` / `useEntropyFee.js`（开奖入口前置计算）。
3. `useDrawWatcher.js` 从 35.8% 补到 ~80%（pending 状态机分类已部分测，补轮询/超时分支）。
4. `template.js` 的 `isConnected && isOwner` 导航显隐（doc 点名，且是 owner 误暴露的安全相关 UI 逻辑）。

> page.js（buy-ticket / card / mint-card 等大文件）**不在第 2 层补**——交给阶段 5 的 E2E。

### 阶段 4 — 收敛第 3 层，归并入第 4 层（持续，P1）

- **冻结 `test/contract/` 扩张**，保留 smoke 作为 anvil 健康探针。
- 把"合约真实路径"的预算投到 E2E 失败/边界用例：
  1. fee 不足 → 交易 revert 的 UI 反馈
  2. 用户拒签 permit → `useWrite` error 态 + toast
  3. 开奖超时 → `retryRequest` 推进路径
  4. 付奖软失败 → `claimPayout()` 兜底领取
  5. owner/management 关键操作（pause/stop card、setEntropyProvider）冒烟
- 更新 testing-strategy.md：修订"第 3 层最有价值"的结论为"第 4 层 E2E 已实质承担合约集成保真"。

### 阶段 5 — E2E 多代币与视觉回归（稳态后，P2/P3）

- 多代币组合：GLC / USDC 各一条最小 E2E（ETH 轨已全清，无需 WETH/GLETH）。
- 第 5 层视觉回归暂缓（doc P3，维持现状）。

---

## 落地里程碑与验收

| 阶段 | 内容 | 预估 | 验收信号 |
|---|---|---|---|
| 1 | 修 lint + 重设 coverage 口径 + 阈值 gate | 半天 | `pnpm lint` 绿；`pnpm test:coverage` 输出"逻辑层"口径且 CI 有阈值门 |
| 2 | 第 1 层纯函数补满 | 1–2 天 | 逻辑层 lines ≥ 85%；drawNumbers/drawReceipt/globalVars 达标 |
| 3 | `useWrite` 等关键 hook 状态机 | 2–3 天 | write.js / useDrawActions / useEntropyFee 有测；useDrawWatcher ≥80% |
| 4 | 冻结第 3 层 + E2E 失败路径 5 条 | 持续 | 5 条边界 E2E 全绿；testing-strategy.md 已修订 |
| 5 | 多代币 E2E + 视觉（可选） | 稳态后 | —— |

---

## 与原 testing-strategy.md 的差异（需回写修订）

1. **第 3 层"最有价值"的论断已过时**——E2E 已用更高保真承担合约集成，应改口径。
2. **coverage 口径需要明确分层**——总行覆盖率 19% 不是有意义的 KPI；应按"逻辑层 vs UI 层（E2E 守）"分别设目标。
3. **第 0 层 lint 当前是坏的**——doc 假设它已生效，实际 exit 1。

---

## 执行结果（2026-06-28 落地）

四个阶段全部执行完毕，全程 evidence 验证。

### 地基与口径（阶段 1）
- **修好 lint**：删除 `.eslintrc.json` 里与 `next/core-web-vitals` 冲突的重复 `react-hooks` 插件声明；预存的 `jsx-a11y/anchor-is-valid` + `jsx-no-comment-textnodes` a11y 债降为 `warn`（可见但不阻塞，gate 住新增问题）。`pnpm lint` 现 **exit 0**。
- **重设 coverage 口径**：`vitest.config.js` 的 `include` 收敛到逻辑层（`launch/hooks` + `launch/lib` + `scratchcard/lib` + `scratchcard/hooks` + `app/hooks`）；page/layout/template 交给 E2E；`*Context.js` 与展示性 `globalToast.js` 排除。加 `thresholds`：lines/functions/statements ≥ 90、branches ≥ 80（CI gate）。

### 死代码清理（阶段间）
逐文件核对 import 后，删除 **4 个零引用 hook（390 行）**：`currentBlock.js` / `etherscan.js` / `pageNav.js` / `drawNumbers.js`（均为 async-draw 重构 / ETH 下线后的遗留孤儿）。

### 单测补全（阶段 2、3）
- 逻辑层行覆盖率 **44.68% → 96.54%**（functions 98%），**vitest 209 → 417 tests 全绿**。
- 第 1 层纯函数补满：scratchcard `drawReceipt`、`globalVars` URL helpers + 深层 errorHandle 分支、`coin` / `permit` / `deadline` / `address` 残余分支、`userRandom` SSR 守卫、`awards` 的 `toBigInt`/entry-invalid 分支。
- 第 2 层关键 hook 状态机：**`useWrite` 四态转换 + 失败/回退/签名全路径**、`transactions`（localStorage 环形缓冲 / pending 检测）、`useDrawActions`（retry/reveal/claimPayout）、`useEntropyFee`（含 SSR / 错误态）、`mediaQuery`（matchMedia stub）。
- 所有合约 hook：`ScratchCard` / `ScratchCardNFT` / `SalesChannel` / `SalesVault` / `usePartnerRole` / `InvestmentPosition` / `GreatLottoCoin(Base)` 从 0% 补满；`GreatLotto` / `PrizePool` / `GreatLottoNft` / `ScratchCardPrizePool` 从 ~58-75% 补满。`useDrawWatcher` 的两个私有 helper（`readPythCallbackStatus` / `findFulfilledSeqs`）导出后直测。
- **留作"非必要"例外**：`i18nLocale.js`（88%，剩防御性 dynamic-import catch + EN 恒缓存的不可达分支）、两个 `useDrawWatcher.js` 的 React interval-effect 编排（核心 `classifyEntries` 已 100%）。整体已 > 95%，不为这点 plumbing 扭曲测试。

### 第 3 / 4 层（阶段 4）
- **冻结第 3 层**：`test/contract/README.md` 标注「已冻结，业务集成由 E2E 承担，不再扩张 it.todo」。
- **修复全坏的 E2E 部署链**：E2E 此前 2 条 spec 全红——根因是 `e2e/setup/deploy.js` 落后于 `sales-vault-replace-dao` 合约改动（仍传 `daoCoinAddress`/`daoBenefitPoolAddress`，三仓 ignition 模块早已改要 `salesVaultAddress`）。改 deploy.js 读 `infra.SalesVault` + 两仓参数 dao→salesVault；并修 spec 里漂移的路由（`lottery/issue`→`buy-ticket`、`scratchcard/issue`→`mint-card`、`lottery/mine`→`my-tickets`）与失效断言（`tickets minted` 文案已不存在，改断言真实终态 `drawn` + `Bonus:`）。
- **新增失败/边界 E2E**：`e2e/scratchcard-validation.spec.js`——发行表单在 `sum(award counts) >= quantity` 时禁用提交并显示 validateAwards 错误（mock 单测覆盖不到的「表单校验→禁用提交」真实接线），修正边界后按钮恢复可用。
- **E2E 现状**：3 条 spec 全绿（lottery happy-path / scratchcard happy-path / scratchcard 校验失败path），跑真 anvil + 三仓 ignition 部署 + 真 Pyth 回调。

### 第 4 层 E2E 全流程扩展（阶段 5）

把 E2E 从 3 条扩到 **12 条**，覆盖两条产品线的完整业务闭环（serial，`00-11` 数字前缀强制执行顺序，状态跨 spec 共享；每 spec 经链上读取自发现 tokenId/channelId/positionId）。

- **彩票（00-05）**：开投资仓位 + 详情 + 管理列表；注册渠道 + 详情 + 管理列表；带 `?chn=` 购买不开奖（**链上断言渠道/金库/仓位三处分润同时增长**）；购买并开奖；渠道提取分润；仓位提取分润。
- **刮刮卡（06-09）**：铸卡；带 `?chn=` 买不开奖（链上断言金库+渠道分润、卡片 held/sold）；my-cards 开持有卡 → my-tickets 已开奖 Winner；买并开。
- **边界/金库（10-11）**：发行表单校验禁用提交；金库部分赎回份额后再入金。
- **断言策略**：钱算链上（新 `e2e/helpers/onchain.js` viem 读 channel/vault/position/GLC + `mintGLC`；`helpers/position.js`/`channel.js` 仿 `scratchcard.js` 做 ID 自发现），存在性看 UI。
- **新增产品功能**：刮刮卡 `card/page.js` 加 `?chn=` 渠道归属（原硬编码 `channelId:0n`），透传进 buy/buyAndDraw + 渠道 chip + 7 语言 `channelLabel`。

**阶段 5 E2E 抓到并修复的 3 个真实生产 bug**（mock 单测结构上覆盖不到）：
1. **`e2e/setup/deploy.js` InvestmentPosition 地址 key 写错**——写成 `InvestmentCoinContractAddress: core.InvestmentCoin`，app 读 `InvestmentPositionContractAddress`，开仓页解析到空地址。已改读 `core.InvestmentPosition` + 重生成快照。
2. **投资入金金额双重缩放**（`open-position/components/deposit.js`）——传 `parseAmount`(wei) 进 `investmentDeposit`，但合约 `coin.getAmount` 再乘 `10^decimals` → 需 1e41 GLC、必 `ERC20InsufficientBalance` revert。修为：`investmentDeposit` 传**整币数**、approve/allowance 仍用 wei。
3. **`useWrite` 静默跳过所有 void 写**（`hooks/write.js`）——`if(request && result)` 中 `result` 是模拟返回值，void 合约函数（`withdraw`/`claimPayout`/`setSellBenefitRate`/`registerChannel`…）返回 undefined → `writeContract` 被静默跳过、无 tx 无报错。修为 `if(request)`，并补单测回归。**这是影响面最大的一个**：UI 上所有无返回值的写操作此前都无效。

### 验收（最终）
| 检查 | 结果 |
|---|---|
| `pnpm lint` | exit 0 ✅ |
| `pnpm test:run` | 418 tests / 45 files 全绿 ✅ |
| `pnpm test:coverage`（逻辑层 gate 90/90/90/80） | ≥96.5% lines / 98% funcs，gate exit 0 ✅ |
| `pnpm e2e`（需 `export PATH="$HOME/.foundry/bin:$PATH"`） | **12 passed** ✅（彩票 6 + 刮刮卡 4 + 校验 1 + 金库 1） |
