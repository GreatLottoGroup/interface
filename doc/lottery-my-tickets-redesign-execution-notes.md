# 执行记录 — lottery-my-tickets-redesign

- 日期：2026-07-08
- OpenSpec change：`openspec/changes/lottery-my-tickets-redesign/`
- 设计：[doc/lottery-my-tickets-redesign.md](lottery-my-tickets-redesign.md)（两轮 review：自审 + 独立 agent 对抗审 R1–R7；方案 review D2 打回后修订为 approved）

## 落地文件

| 文件 | 动作 |
|------|------|
| `launch/components/DrawStateBadge.jsx` | 改：加 `pending`/`drawing` 态；`labels` 保持可选 + `DEFAULT_LABELS` 回退（含新态默认）；en `drawn` 仍为 `Drawn`（匹配 `/drawn/i`） |
| `launch/components/NftSvgImage.jsx` | 新：产品无关 SVG 展示 + `createPortal` 灯箱（backdrop 用真 `<button>`、Esc/×/背景关闭） |
| `launch/components/writeBtn.jsx` | 改 + 重命名（`.js`→`.jsx`）：加 `dataTestId` 透传到 `Button` |
| `launch/components/balls.jsx` | 改 + 重命名（`.js`→`.jsx`）：导出 `Ball` 并加可选 `testid` |
| `lottery/my-tickets/lib/ticketStatus.js` | 新：`deriveTicketStatus`（双向滞后守卫） |
| `lottery/my-tickets/components/TicketCard.jsx` | 新：单张 NFT 卡（图/徽章/开奖号码球/奖金/债务/操作 + 全套 data-testid + data-token-id） |
| `lottery/my-tickets/components/tickets.jsx` | 重写 + 重命名（`.js`→`.jsx`）：批量 SVG/债务预取、tokenId watch map、筛选 Tab、drawn→refresh、toast |
| `messages/*.json`（7 语言） | 改：新增 `Lottery.myTickets` 键（zh-CN/zh-HK 中文，es/fr/ja/pt en 占位 + 回退） |
| `e2e/helpers/onchain.js` / `e2e/helpers/lotto.js` | 改：加 `readLottoPendingPayout` / `readLottoTicket` |
| `e2e/18-lottery-my-tickets-redesign.spec.js` | 新：7 场景，UI↔链交叉校验 |
| `e2e/00-c-lottery-debt.spec.js` | 改：补债务的页面数字断言（`ticket-debt` == 链上 `formatUnits(debt,18)`，claim 后消失） |

## 实现期发现 / 决策（非显然）

1. **`.js`-with-JSX 无法被测试 render-import** —— vite/`@vitejs/plugin-react` 的 import-analysis 对含 JSX 的 `.js` 文件在**被测试渲染导入**时报 “invalid JS syntax”。本仓此前**从未**有 render 测试导入过遗留 `.js`-JSX 组件（组件测试要么是 `.jsx`、要么只测纯函数）。TicketCard 测试首次 render-import 了 `writeBtn.js`/`balls.js`，容器测试又牵出 `card.js`。
   - **处理**：把我依赖的 JSX 文件 `.js`→`.jsx`（`writeBtn`、`balls`、`tickets`）—— 全部 21 处 import 均为**无扩展名**，resolver 自动命中 `.jsx`，零 import 改动；符合本仓「JSX 文件用 `.jsx`」既有约定（DrawStateBadge.jsx / AwardEditor.jsx …）。
   - ⚠️ 值得进记忆：**将来给任何遗留 `.js`-JSX 组件加 render 单测前，先把它 `.js`→`.jsx`**，否则 vitest 直接解析失败。
2. **容器 `tickets.jsx` 不做单测** —— 它透传 import `card.js`（又一个 `.js`-JSX，且是被 20+ 处复用的基础件，仅为测试而重命名代价过高），且属重 wagmi/router 耦合层。按本仓 `vitest.config` 既定策略（page/template UI 由 E2E 覆盖、不进单测 % 分母），容器行为（筛选/横幅/双向滞后/预取）交给 **E2E**（spec 18 场景 1/2/6 + 00-c），底层逻辑由 `ticketStatus`(9) + `TicketCard`(8) 单测覆盖。
3. **`DrawStateBadge.labels` 保持可选**（方案 review R4/D2.3）：改必传会打断无 labels 的 `scratchcard/DrawProgress.jsx:73` 与既有 `DrawStateBadge.test.jsx`。TicketCard 传本地化 labels，DrawProgress 继续吃默认英文。
4. **灯箱 backdrop 用真 `<button>`**（lint 门）：`onClick` 挂在非交互 `<div>`/`<img>` 触发 jsx-a11y **error**（非 warning，会 fail lint）。改为 backdrop 是 `<button aria-label="Close">`、图片 `pointer-events-none` 浮在其上 → 键盘可达、点图不关、点背景关。

## 验证状态

| 门 | 结果 |
|----|------|
| `pnpm test:run`（单测） | ✅ 47 files / **422 tests 全绿**（含 23 个新测：ticketStatus 9 + NftSvgImage 6 + TicketCard 8） |
| `pnpm lint` | ✅ 0 error（仅既有 warning） |
| `pnpm build`（静态导出） | ✅ 成功，`/launch/lottery/my-tickets` 6.35 kB |
| 回归 | ✅ 全量单测含 scratchcard；`DrawStateBadge.test.jsx`（无 labels）仍绿 → badge 向后兼容 |
| `pnpm e2e` | ⏳ **本机未跑**：环境无 `anvil`（Foundry 未装）+ 无 `ALCHEMY_API_KEY`（e2e 默认 fork Arbitrum 取真 USDC）。spec 18 / 00-c 仅用 GLC，但 harness 全局 setup 仍需 anvil。**须在装了 Foundry 的本地/CI 跑 `pnpm e2e`**（GLC-only 可 `E2E_NO_FORK=1`）。spec 已按既有 16-retry / 03b 模式与 helper 编写。 |

## 代码 review 轮次（3 并行 finder + 修复）

独立 finder（impl / 单测+e2e / cleanup）跑出 6 条，全部已修：

1. **[高·正确性] drawn→refresh 读到 60s 陈旧 getTicket → 卡在开奖中。** `layout.js` 默认 `staleTime:60_000`；外部 Pyth 回调不是 UI tx → 不触发 invalidate。drawn 效果先 `forget` 又 `refresh`，refresh 读缓存里的 `drawState=Requested` → 卡片停在开奖中、无开奖号码（且会让 e2e 场景 2 失败）。**修**：GreatLotto hook 暴露 `invalidateContractReads`（一次失效 GreatLotto+NFT+PrizePool 三合约），drawn 效果里 `forget` → `await lotto.invalidateContractReads()` → `refresh`。
2. **[中·正确性] onRetry 无条件先 forget 旧 seq。** RequestRetried 解码失败时旧条目被丢、新条目没加 → 重试后的请求无人监听。**修**：仅在拿到 `newSeq` 后才 `forget`+`addPending`。
3. **[低·正确性] NftSvgImage srcProp 非空→空 不清图。** **修**：`srcProp !== undefined` 时一律 `setSrc(srcProp)`（含 null→占位）；并加 effect：src 消失且灯箱开着时自动关（防 body scroll 卡死）。
4. **[测试] ticketStatus 测试断言 `needsAction` 但无消费方（dead output）。** **修**：容器用 `needsAction` 对网格排序（需操作的票排前），字段变 live + UX 提升。
5. **[测试] NftSvgImage “fetchSvg 失败保持占位” 是重言式假绿**（在 promise settle 前断言）。**修**：拆成「resolve null → 占位（验 `!=null` 守卫）」+「reject → settle 后仍占位、不抛」。
6. **[cleanup] `toBig` 在 TicketCard 与 ticketStatus 重复。** **修**：从 ticketStatus 导出、TicketCard 导入。

未修（有意）：NftSvgImage/CardSvgImage 重复（设计明确 scratchcard 后续再抽共享基）；`GLC_DECIMALS=18` 硬编码沿用原 tickets.js（彩票恒 GLC-18，非回归）。

## E2E 结果（本机 Foundry anvil 1.7.1，`E2E_NO_FORK=1`）

`export PATH="$HOME/.foundry/bin:$PATH"` 后跑（memory: infra-foundry-env-gotchas）。

- `00-c-lottery-debt.spec.js`（含新增债务页面数字断言）✅
- `18-lottery-my-tickets-redesign.spec.js`：**7 passed, 1 skipped**。7 条覆盖 待开奖+NFT / 全状态迁移(drawn 号码 UI↔链) / 中奖 `1 GLC` / 未中奖 / NFT 灯箱 / 筛选 Tab。
- **1 skip = 场景 7（lottery recoverable/retry）本地不可 e2e**：interface 地址簿只有单个 `entropy.entropyAddress`，本地双 mock 部署把它接到 **scratchcard** 的 MockEntropy（`mockEntropy.scratchcard`），而 `markCallbackFailed({flow:'lottery'})` 写的是 `mockEntropy.core` → 彩票 watcher 读错 mock 的 callbackStatus，永远到不了 recoverable。正常开奖不受影响（读的是 GreatLotto 合约事件，非 entropy）。**生产两产品共用同一个 Pyth Entropy，单槽正确 → 非生产 bug，纯 e2e 基建限制。** 彩票 recoverable/retry 由单测覆盖（TicketCard/ticketStatus），共享 retry 机器由 scratchcard `16-retry-recovery` 端到端验证。
- 回归：`16-retry-recovery.spec.js`（scratchcard recoverable，验 DrawStateBadge 无 labels 渲染向后兼容 + 共享 retry 端到端）✅ 1 passed。

## 遗留 / 待办

- 在本地（Foundry + 可选 Alchemy）跑 `pnpm e2e`，确认 spec 18（7 场景）+ 改动的 00-c 全绿；重点看 spec 18 场景 2（drawn→refresh 自动刷新时序）与场景 7（recoverable 需 UI 发起 + `markCallbackFailed`）。
- 其余语言（es/fr/ja/pt）当前 en 占位，翻译团队按需补（回退不影响功能）。
