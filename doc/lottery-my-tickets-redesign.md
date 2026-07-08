# 彩票列表页（我的彩票 / my-tickets）重新设计方案

- 日期：2026-07-08
- 范围仓库：`interface`（前端 DApp）
- 改造对象：`src/app/launch/lottery/my-tickets/`（GreatLottoCore 彩票的「我的彩票」列表页）
- 结论先行：**纯前端改造**，所有数据与写操作链上/ABI 均已具备，**不改合约、不改 ABI、不跨仓**。

---

## 1. 背景与目标

现状 [tickets.js](../src/app/launch/lottery/my-tickets/components/tickets.js) 已具备完整数据与操作管线（`listAllTicketsByOwner`、`drawState` 0/1/2、`getDebt`、`pendingPayoutOf`、`requestDraw`/`reveal`/`retry`/`claimDebt`/`claimPayout`，配 `useDrawWatcher` + `useDrawActions`），但**展示层是纯文本行**：没有任何 NFT 视觉、状态呈现零散、中奖/债务信息挤在一行文字里。

本次目标（对应用户四点需求）：

1. **NFT 展示** —— 每张票展示链上 NFT（`GreatLottoNFTSVG` 生成的 SVG），点击可弹窗放大。
2. **彩票状态** —— 清晰三态：待开奖 / 开奖中 / 已开奖。
3. **已开奖信息** —— 展示中奖情况（开奖号码 + 奖金 + 头奖），**奖票有债务时展示债务**。
4. **操作区** —— 开奖、重试、取回债务（及手动开奖、领取待付款）。

### 非目标（Non-goals）

- 不改任何 Solidity 合约 / 合约 ABI。
- 不改 `buy-ticket` / `open-position` 页。
- 不做投资仓位（open-position）相关改动。
- 不重做 `useDrawWatcher` / `useDrawActions` / `useEntropyFee` 逻辑（复用现状）。

---

## 2. 现状盘点（改造依据）

### 2.1 Ticket 结构（`GreatLottoNFT.getTicket` 返回，见 `src/app/abi/GreatLottoNFT.json`）

| 字段 | 类型 | 用途 |
|------|------|------|
| `numbers` | `uint8[][3][]` | 用户所选号码组合（票面） |
| `multiple` | `uint8` | 倍数 |
| `count` | `uint256` | 注数 |
| `amount` / `netAmount` | `uint256` | 票款 / 净额 |
| `tokenId` | `uint256` | NFT id |
| `payToken` | `address` | 支付币种（当前 GLC，18 位） |
| `channelId` | `uint256` | 渠道 |
| `drawState` | `uint8` | **0 None / 1 Requested / 2 Drawn** |
| `sequenceNumber` | `uint64` | Entropy 请求序号（与 watcher 配对） |
| `drawNumber` | `uint8[7]` | **开奖号码**（已开奖后有值） |
| `normalAward` | `uint256` | 普通奖金（wei，18 位） |
| `topBonusMultiples` / `topBonusAmount` | `uint256` | 头奖倍数 / 头奖金额（wei，18 位） |

> ⚠️ 金额约定：彩票的 `normalAward` / `topBonusAmount` 存的是 **wei（18 位）**，沿用现状 `formatUnits(x, 18)` 直接格式化。**不要**照搬 scratchcard 的「整枚 → 放大」写法（那是 scratchcard 的 ticket.bonus 特有约定）。

### 2.2 已有可复用件

- **`nft.getNftSVG(tokenId)`**（`hooks/contracts/GreatLottoNft.js`）：解析 `tokenURI` → 返回原始 SVG bytes。当前 my-tickets **未使用**，是 NFT 展示的关键入口。
- **`chunkedAll(items, concurrency, fn)`**（`scratchcard/lib/rpcChunk.js`）：批量并发读，scratchcard 已用于批量拉 SVG。
- **`CardSvgImage.jsx`**（scratchcard）：链上 SVG → base64 data-URI → `<img>` 的成熟模式，作为 `NftSvgImage` 的参考。
- **`DrawStateBadge.jsx`**（`launch/components/`）：产品无关的异步开奖状态徽章（`requested`/`recoverable`/`drawn`/`unknown`）。
- **`components/balls.js`**：号码球渲染组件（buy-ticket 已用）→ 复用于「开奖号码 `drawNumber`」展示，视觉与买票页一致。
- **`useDrawWatcher` / `useDrawActions` / `useEntropyFee`**：在途轮询与 reveal/retry/requestDraw 封装，保持复用。
- **`SetGlobalToastContext`**：全局 toast（形状 `{ status, subTitle, message }`），scratchcard 已用；本页补上。

### 2.3 当前无、需新增

- 无 Modal / Dialog / Lightbox 组件 → 放大弹窗为新件（`createPortal` 轻量灯箱）。
- lottery 目录下无 NFT 图片组件、无 `my-tickets` 单测、无本页专属 e2e（但**开奖/债务全流程 e2e 已存在**可复用，见 §7）。

---

## 3. 状态模型（三态）

由 `drawState` + `useDrawWatcher` 的 `status` 推导为 **coarse 三态**，同时保留 **fine 子态**驱动「开奖中」操作区。

| 三态（coarse） | 条件 | 徽章 | 操作区 |
|------|------|------|--------|
| **待开奖** `pending` | `drawState === 0 (None)` **且无活跃 watch 条目** | 中性 | **开奖** 按钮（`requestDraw`，带 entropy fee 提示；`busy` 时禁用） |
| **开奖中** `drawing` | `drawState === 1 (Requested)` **或** 有活跃 watch（`requested`/`recoverable`/`unknown`） | 警告/进行中 | fine=`requested` → 「等待 Pyth 回调」提示；fine=`recoverable` → **手动开奖**(`reveal`) + **重试**(`retry`) + 红色「需操作」chip；fine=`unknown` → 等待提示 |
| **已开奖** `drawn` | `drawState === 2 (Drawn)` **或** watch=`drawn` | 成功 | 有债务 → **取回债务**(`claimDebt`)；无操作则仅展示 |

> 保留 fine 子态的理由：请求超时 / 回调失败（`recoverable`）时，唯一推进手段是 `retry`（付新 fee 重发）或 `reveal`（手动兑付）。若砍掉子态，卡住的票将永久无法推进。

顶部独立 **待领付款** 横幅：`pendingPayoutOf(account) > 0` 时显示金额 + **领取**(`claimPayout`)，与单票状态解耦（付奖 soft-fail 兜底进 `_pendingPayouts`）。

### ⚠️ drawState ↔ watcher 双向滞后（评审 F1，正确性关键）

`ticket.drawState` 来自 `getTicket`（仅 `refresh()` 时重读），watcher 每 5s 独立轮询链上请求态。两者存在两个滞后窗口，**纯按 `drawState` 判定会出错**：

1. **请求→refresh 窗口**：点「开奖」→ tx 成功、watcher 已写入 `requested` 条目，但本地 `drawState` 仍是 `0`（未 refresh）。纯按 `drawState` 会让卡片**回到待开奖并再次显示开奖按钮 → 重复开奖（白烧 entropy fee 或 revert）**。
2. **回调→refresh 窗口**：回调完成 → watcher 翻 `drawn`，但 `drawState` 仍读 `1`。纯按 `drawState` 会**卡在开奖中**。

因此 `deriveTicketStatus` 必须同时吃 watch 条目，且**按 `tokenId` 匹配**（None 票 `sequenceNumber=0`，按 seq 匹配不到 —— 见评审 F2）。容器在 `watcher.watched` 上建 `Map<tokenId, watchEntry>` 传入。

### 纯函数抽取

```
lib/ticketStatus.js
  deriveTicketStatus(ticket, watchEntry) -> { coarse, fine, needsAction }
```

- 输入：`ticket.drawState`（0/1/2）、按 **tokenId** 匹配到的 `watchEntry`（含 `status` ∈ `requested`/`recoverable`/`drawn`/`unknown`，或 `null`）。
- 判定优先级（吸收上面两个滞后窗口）：
  1. `drawState===2 || watchEntry?.status==='drawn'` → `drawn`
  2. `drawState===1 || watchEntry?.status ∈ {requested,recoverable,unknown}` → `drawing`（`fine = watchEntry?.status ?? 'requested'`）
  3. 否则 → `pending`
- 输出：`coarse ∈ {'pending','drawing','drawn'}`、`fine`（开奖中子态，透传）、`needsAction`（recoverable / 待开奖 / 有债务 → true，用于排序/高亮）。
- 纯函数、零 React/wagmi 依赖 → 直接单测（§6，含两个滞后窗口用例）。

---

## 4. 组件拆分与文件变更

```
src/app/launch/
├─ components/
│   ├─ NftSvgImage.jsx              [新] 产品无关：链上 SVG 展示 + 点击放大灯箱
│   └─ DrawStateBadge.jsx           [改] 支持 coarse 三态 pending/drawing/drawn + 必传 i18n labels（评审 R4）
└─ lottery/my-tickets/
    ├─ components/
    │   ├─ tickets.js               [重写] 容器：拉数 + 批量 SVG/债务 + 筛选 Tab + 网格 + 操作 + toast + drawn→refresh
    │   └─ TicketCard.jsx           [新] 单张 NFT 卡（图/徽章/票面/中奖/债务/操作）
    │   └─ __tests__/               [新] 单测（见 §6）
    └─ lib/
        └─ ticketStatus.js          [新] deriveTicketStatus 纯函数
        └─ __tests__/ticketStatus.test.js  [新]
```

> **`chunkedAll` 复用（评审 R6，改前有误）**：不移动 `scratchcard/lib/rpcChunk.js` —— 该文件已被 6 个消费方跨目录 import（scratchcard 4 处 + `management/channelAdmin.js` + `lottery/open-position/myInvestment.js`），跨目录 import 已是既定模式。本页直接 `import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk'`，**零文件搬迁、零附带风险**。

### 4.0 `DrawStateBadge.jsx`（评审 R4 + 方案 review D2.3）
现有 status 键为 `requested`/`recoverable`/`drawn`/`unknown`，且默认英文标签。改造需：① 增 `pending`（中性）与 `drawing`（进行中）两态样式，否则 coarse `drawing` 会 fall-through 成 `unknown`(`—`)；② `labels` 保持**可选**、无则回退 `DEFAULT_LABELS`（含新 `pending`/`drawing` 默认）—— **不可改为必传**，否则打断现有无 labels 消费端 `scratchcard/DrawProgress.jsx:73` 与既有 `DrawStateBadge.test.jsx`。由 TicketCard 传入本地化 `labels` 实现中文三态；`drawn` 的 en 默认须仍匹配 `/drawn/i`（保 lottery e2e `02/03/03b`）。coarse 三态映射到 badge 的 pending/drawing/drawn；`recoverable` 需操作 chip 复用 `status='recoverable'`。

> **能力归属（方案 review D2）**：my-tickets 页已由既有 spec `lottery-instant-draw-ui` 的「我的票按 drawState 自助开奖与恢复」需求治理，`DrawStateBadge` 由 `async-draw-shared-layer` 治理。故本 change 以 **MODIFIED delta** 改这两个既有能力（外加若干 ADDED 需求），**不新增平行能力**，避免两份 spec 描述同一页面。

### 4.1 `NftSvgImage.jsx`（产品无关）

- 入参：`src`（已备好的 data-URI，供批量预取场景）**或** `fetchSvg`（无 src 时自取，返回原始 SVG bytes）+ `alt` + `className`。
- 渲染：`data:image/svg+xml;base64,<b64>` → `<img>`；无 src 时占位块（同 `CardSvgImage`）。
- **点击 → `createPortal` 灯箱**：全屏半透明遮罩 + 居中放大 SVG；关闭方式 Esc / 点遮罩 / 右上角 ×；打开时锁 body 滚动。
- 产品无关（放 `launch/components/`），lottery 先用；scratchcard 后续可迁移（本次不动 scratchcard 的 `CardSvgImage`，仅列为可选后续）。

### 4.2 `TicketCard.jsx`

单卡结构（对应布局「NFT 图在上，信息+操作在下」）：

1. **NFT 图**：`NftSvgImage`（`src` 由容器批量预取传入），点击放大。**所选号码由链上 SVG 呈现**（评审 F3：`numbers` 是 `uint8[][3][]`，SVG 已画出，文本不再重复渲染，避免复杂又冗余的解析）。
2. **头部**：`#tokenId` + coarse 状态徽章（`DrawStateBadge`，见 §4.0，传 i18n `labels`）+ 倍数 `multiple`；`fine==='recoverable'` 时额外挂红色「需操作」chip。小字 meta：注数 `count`。
3. **已开奖块**（`coarse === 'drawn'`）：**开奖号码 `drawNumber`（uint8[7]，号码球，复用 `components/balls.js`）**；`normalAward > 0` → 奖金（绿色）；`topBonusAmount > 0` → 头奖（青色）；三者均 `formatUnits(x, 18) GLC`（彩票奖金为整枚档 ×1e18，显示整数，**勿照搬 scratchcard 整枚放大**）。
   > **开奖号码可断言性（评审 R3）**：`balls.js` 把每个号码渲成无分隔 `<span>`，容器 `textContent` 会把 `1 2` 拼成 `12`，令 `toHaveText` 歧义。故 `ticket-drawn-numbers` 内**每个球挂 `data-testid="drawn-ball"` 或号码值**，e2e 按球逐个断言、并以链上 `getTicket.drawNumber` 的**原始顺序**为准（`drawNumbersFromSeed` 仅作 best-effort 双校验，不假设排序）。
4. **债务行**（`debt > 0`）：欠付金额（警告色，`formatUnits(debt,18) GLC`）。
5. **操作区**：按 §3 的三态/子态渲染对应按钮（`WriteBtn`）。

> 关键元素挂 `data-testid`（供 e2e §7 精确定位）：`ticket-card` / `ticket-status` / `ticket-drawn-numbers` / `ticket-award` / `ticket-top-bonus` / `ticket-debt` / `ticket-action-draw` / `ticket-action-retry` / `ticket-action-reveal` / `ticket-action-claim-debt` / `ticket-nft-image`。

### 4.3 `tickets.js`（容器，重写）

职责：
- 拉票：`nft.listAllTicketsByOwner(account)`（内部已翻页聚合，见 hook 注释）。
- 批量预取 SVG：对全部 tokenId `chunkedAll(ids, 20, id => nft.getNftSVG(id))` → 生成 `srcByToken`。
- 批量债务：对 `drawState === Drawn` 的票 `chunkedAll(..., id => pool.getDebt(id))` → `debtByToken`。
- 付款：`pool.pendingPayoutOf(account)`。
- 在途：`useDrawWatcher`（5s 轮询）→ 在 `watcher.watched` 上建 `Map<tokenId, watchEntry>`（评审 F1/F2：**按 tokenId 而非 seq**，None 票 seq=0 匹配不到）；**键统一 `String(tokenId)`**（localStorage 里 tokenId 是十进制字符串、`getTicket.tokenId` 是 BigInt，不归一化会静默 miss —— 评审 R7），传给每张卡片。
- **回调后自动刷新（评审 R2，正确性+UX）**：加 effect —— 当某 watch 条目翻 `drawn` 时调 `refresh()` 重读 `getTicket`。否则回调完成后徽章翻已开奖，但 `drawNumber`/`normalAward` 仍是回调前的陈旧值（全 0），页面既显示错、§7.1 场景 2 的原地迁移断言也会失败。
- **筛选 Tab**：`全部 / 待开奖 / 开奖中 / 已开奖`（`useMemo` 按 `deriveTicketStatus().coarse` 过滤），交互对齐 scratchcard my-tickets 的 Tab。
- **网格**：`grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3`。
- **操作 + toast**：`requestDraw`/`reveal`/`retry`/`claimDebt`/`claimPayout`，成功/失败均 toast（现状静默 → 补齐）；成功后 `refresh()`。

---

## 5. 数据流、性能与错误处理

### 5.1 数据流

```
mount / reload
  └─ listAllTicketsByOwner(account) ─► tickets[]
        ├─ chunkedAll(ids, 20, getNftSVG) ─► srcByToken   (NFT 图)
        ├─ chunkedAll(drawnIds, 20, getDebt) ─► debtByToken (债务)
        └─ pendingPayoutOf(account) ─► pendingPayout      (待领付款)
useDrawWatcher(5s) ─► statusBySeq ─► 每卡 fine 子态
action success ─► refresh()（重跑上面）+ watcher.forget/addPending
```

### 5.2 性能

- SVG/债务批量并发 20（沿用 scratchcard 常量），受「持票数」线性约束；量级正常。
- 若单账户票数增长明显：**后续优化** = 仅对「当前筛选 Tab 可见」的票懒取 SVG（本次先全量，注明）。

### 5.3 错误处理

- SVG 拉取失败 → 占位块（不阻塞卡片其余信息）。
- `getDebt` / `pendingPayoutOf` 读失败 → 视作 `0n`（沿用现状 try/catch）。
- 操作 tx 失败 → 错误 toast（`e?.shortMessage || e?.message`），不 throw。
- 保留：未连接钱包 / 合约未配置 / 加载中 / 空态 四种占位。

---

## 6. 测试方案（单元测试，Vitest + RTL）

沿用现有约定：`test/setup.js` 在业务 import 前注入 env；`renderWithProviders(ui, { chainId, account })` + wagmi mock connector；合约 hooks 用 `vi.mock` 打桩（参考 `scratchcard/components/__tests__` 与 `hooks/__tests__`）。

### 6.1 `lib/__tests__/ticketStatus.test.js`（纯函数，无需 render）
- `drawState=0`, watch=`null` → `coarse:'pending'`、`needsAction:true`。
- `drawState=1` + watch `requested` → `coarse:'drawing'`、`fine:'requested'`、`needsAction:false`。
- `drawState=1` + watch `recoverable` → `coarse:'drawing'`、`fine:'recoverable'`、`needsAction:true`。
- `drawState=1` + watch `unknown`/`null` → `coarse:'drawing'`、`fine` 透传（`null`→默认 `'requested'`）。
- `drawState=2` + `debt=0` → `coarse:'drawn'`、`needsAction:false`。
- `drawState=2` + `debt>0` → `coarse:'drawn'`、`needsAction:true`。
- **滞后窗口 1（评审 F1）**：`drawState=0` + watch `requested` → `coarse:'drawing'`（**不得**回落 pending，杜绝重复开奖）。
- **滞后窗口 2（评审 F1）**：`drawState=1` + watch `drawn` → `coarse:'drawn'`（不得卡在开奖中）。

### 6.2 `components/__tests__/NftSvgImage.test.jsx`
- 无 `src` 且无 `fetchSvg` → 渲染占位（无 `<img>`）。
- 传 `src` → 渲染 `<img>` 且 `src` 正确。
- `fetchSvg` 成功 → 异步渲染 `<img>`；失败 → 保持占位。
- 点击图片 → 灯箱 portal 出现（放大 `<img>` 可见）。
- Esc / 点遮罩 / 点 × → 灯箱关闭。

### 6.3 `components/__tests__/TicketCard.test.jsx`
> 断言 **DOM 显示的数字/状态**（对应 e2e 的组件级镜像；这里数据由 props 直接注入，精确可控）。
- 待开奖 → `ticket-status` 文案 = 待开奖标签；显示 `ticket-action-draw`，**无** `ticket-drawn-numbers`/`ticket-award`；点击调 `onRequestDraw(tokenId)`；`busy` 时按钮 disabled。
- 开奖中 `requested` → `ticket-status` = 开奖中；显示等待提示，**无** `ticket-action-reveal`/`ticket-action-retry`。
- 开奖中 `recoverable` → 显示红色「需操作」chip + `ticket-action-reveal` + `ticket-action-retry`；分别调 `onReveal(entry)` / `onRetry(entry)`。
- 已开奖(中奖，`normalAward=3e18`) → `ticket-award` 文案**精确等于** `"3 GLC"`（非 `"3.0"`/尘埃）；`topBonusAmount=5e18` → `ticket-top-bonus` = `"5 GLC"`；`ticket-drawn-numbers` 渲染 `drawNumber` 全 7 个号码。
- 已开奖(未中，award=0/topBonus=0) → 不显示 `ticket-award`/`ticket-top-bonus`（或显示「未中奖」占位）。
- 已开奖 + `debt=1e17` → `ticket-debt` 文案 = `"0.1 GLC"` + 显示 `ticket-action-claim-debt`；点击调 `onClaimDebt(tokenId)`。
- 状态徽章文案随 coarse 三态正确切换（待开奖/开奖中/已开奖）。

### 6.4 `components/__tests__/tickets.test.jsx`（容器）
- Tab 切换：`待开奖`/`开奖中`/`已开奖` 分别只渲染对应票；`全部` 渲染全部（断言 `ticket-card` 数量 + `#tokenId` 集合）。
- `pendingPayout=2e18` → 待领付款横幅文案精确 `"2 GLC"` + 点击「领取」调 `claimPayout`；`=0` → 无横幅。
- **双向滞后（评审 F1）**：注入 `drawState=0` 但 watcher 有该 tokenId 的 `requested` 条目 → 该卡归入「开奖中」Tab 且**不渲染开奖按钮**（防重复开奖）。
- 空态 / 加载中 / 未连接钱包 / 合约未配置 → 对应占位。
- 批量 SVG/债务预取：mock `getNftSVG`/`getDebt`，断言卡片拿到 `src` 与 `debt`。

**覆盖率目标**：`ticketStatus` 纯函数 100%；`NftSvgImage`/`TicketCard`/`tickets` 关键分支（三态 × 操作 × 中奖/债务）全覆盖。

---

## 7. E2E 方案（Playwright + anvil）

复用现有 e2e 基建（注入式无头钱包 + anvil 快照；`NEXT_PUBLIC_HARDHAT_RPC_URL`；端口隔离 `E2E_ANVIL_PORT`）。可直接借的 helper：`fixtures/wallet.js`（`addresses`/账户）、`helpers/connect.js`、`helpers/lotto.js`（`twoFrontWinNumbers`/`losingNumbers`/`issueLottoTicketViem`/`requestDrawViem`/`drawNumbersFromSeed`）、`helpers/mockReveal.js`（`fulfillDraw`/`revealSeq`/`getRequestSeq`/`markCallbackFailed`/`waitForRetriedSeq`/`currentBlock`）、`helpers/onchain.js`（`readDebt`/`glcBalance`/`waitFor`…）。

### 7.0 评审核心原则：页面数字/状态必须逐项 UI↔链交叉校验（对应用户要求）

现有 lottery 开奖 e2e（如 `03-lottery-buy-and-draw`）用**余额差**验证奖金，但页面只断言出现 `/drawn/i`，**从不校验页面上显示的数字**。`onchain.js` 的既定哲学是「数字用 viem 读链、不 scrape UI」——本方案在其上**加一层**：**viem 读链上真值 → 断言 DOM 精确显示该值**。每个涉及数字/状态的场景都遵循：

```
const t = await readLottoTicket(tokenId)        // 链上真值（新 helper，见 §7.2）
const expected = `${formatUnits(t.normalAward, 18)} GLC`
await expect(card.getByTestId('ticket-award')).toHaveText(expected)   // UI == 链
```

需交叉校验的字段：**状态**（`ticket-status` ↔ `drawState`+watch）、**开奖号码**（`ticket-drawn-numbers` 逐球 ↔ `getTicket.drawNumber[7]` 原始顺序）、**奖金/头奖**（`ticket-award`/`ticket-top-bonus` ↔ `normalAward`/`topBonusAmount`）、**债务**（`ticket-debt` ↔ `readDebt`）、**待领付款**（横幅 ↔ `readLottoPendingPayout`）、**注数/倍数**（↔ `count`/`multiple`）。

> **状态文案用英文断言（评审 R5）**：e2e app 默认 locale = `en`（`i18nLocale.js`），故 `ticket-status` 断言目标是**渲染出的英文标签**（如 `Pending`/`Drawing`/`Drawn`，具体取 §8 新键的 en 文案），或测试内先设 `localStorage['global-locale']`。数字 + `GLC` 断言与 locale 无关。

### 7.1 新增 `e2e/18-lottery-my-tickets-redesign.spec.js`

用 `issueLottoTicketViem` 确定性地把账户置于已知状态，再进 UI 断言（`ticket-card` 用 `#tokenId` 定位到具体卡）：

1. **待开奖 + NFT**：`issueLottoTicketViem(losingNumbers())`（不 requestDraw）→ 打开 my-tickets → 该卡 `ticket-status`=待开奖、显示 `ticket-action-draw`、**无** `ticket-drawn-numbers`；`ticket-nft-image` 的 `<img>` `src` 以 `data:image/svg+xml;base64,` 开头且非空；`count`/`multiple` == 链上值。
2. **全状态迁移（评审 E4）**：对同一张 pending 票，UI 点 `ticket-action-draw` → 断言 `ticket-status`→开奖中（此刻链上 `drawState==1`）；`fulfillDraw({flow:'lottery', fromBlock})` 回调 → **等 §4.3 的 drawn→refresh 生效（≤5s 轮询 + 自动 refresh；无则显式 `page.reload()`）** → 断言 `ticket-status`→已开奖 + 读 `getTicket.drawNumber` 逐球断言 `ticket-drawn-numbers`（原始顺序，`drawNumbersFromSeed` best-effort 双校验）。
3. **中奖金额（UI==链）**：`issueLottoTicketViem(twoFrontWinNumbers())`（已知 2 前区 = 1 GLC）→ `requestDrawViem` → `revealSeq` → my-tickets 该卡 `ticket-award` **精确等于** `"1 GLC"`；同时 `readLottoTicket(tokenId).normalAward === E18` 双校验。
4. **未中奖**：`losingNumbers()` 全流程 → 已开奖但**无** `ticket-award`/`ticket-top-bonus`（或显示未中奖占位）。
5. **NFT 放大**：点 `ticket-nft-image` → `nft-lightbox` 可见且含放大 `<img>` → Esc 关闭（再测点遮罩关闭）。
6. **筛选 Tab（评审 E5）**：构造 3 票已知态——A `losingNumbers()` 不开（待开奖）、B `requestDrawViem` 后**不** reveal（开奖中，依赖 `drawState==1`，不依赖 watcher）、C 全流程（已开奖）；依次点 `ticket-filter-pending/drawing/drawn/all`，断言各 Tab 下 `ticket-card` 集合精确等于 {A}/{B}/{C}/{A,B,C}（按 `#tokenId`）。
7. **重试/recoverable（评审 E3 + R1，必测）**：⚠️ `recoverable` 是 **watcher（localStorage）派生**态，**必须经 UI 发起开奖**才有 localStorage 条目——`requestDrawViem`（off-UI）永远出不来 recoverable。正确流程（照搬 `16-retry-recovery.spec.js`）：UI 点 `ticket-action-draw` 发起 → `getRequestSeq({flow:'lottery', fromBlock})` 取 seq → `markCallbackFailed({flow:'lottery', seq})` → `page.reload()` → 断言 `ticket-status`=开奖中 + 红色需操作 chip + `ticket-action-retry`（`ticket-action-reveal` **仅断言存在、不点击**——见 §7.4）；UI 点 Re-draw(retry) → `waitForRetriedSeq({contractAddress: addresses.contracts.GreatLottoContractAddress, fromBlock})` 得 newSeq → `revealSeq({flow:'lottery', seq:newSeq})` → `page.reload()` → 断言 `ticket-status`→已开奖。

### 7.2 债务的页面数字断言并入 `00-c-lottery-debt.spec.js`（评审 E8，顺序隔离）

债务只在**小池**下可复现，故必须在 `00` 开大池前跑——沿用现有 `00-c` 的 fresh-态编排。在其现有 claimDebt 流程里**补 UI 数字断言**：
- claim 前：`readDebt(tokenId)` → 断言该卡 `ticket-debt` 文案 == `formatUnits(debt,18) GLC`（如 `"0.1 GLC"`），且 `ticket-action-claim-debt` 可见。
- claim 后：`waitFor(readDebt==0)` → 断言 `ticket-debt` 消失、`ticket-action-claim-debt` 消失（既有 `glcBalance == bal0+debt` 保留）。

### 7.3 需补的 e2e helper（评审 E7）

- `helpers/onchain.js`：`readLottoPendingPayout(user)` = `read(PrizePool, 'pendingPayoutOf', [user])`（现仅有 scratch 版 `readScratchPendingPayout`）。
- `helpers/lotto.js`：`readLottoTicket(tokenId)` = `read(GreatNft, 'getTicket', [tokenId])`（供逐字段 UI↔链交叉校验）。

E2E 断言一律 `data-testid` + 精确文案（`toHaveText`，不用 `toContainText` 以卡住尘埃/单位错误），避免脆弱结构选择器。

### 7.4 E2E 覆盖边界（评审补充：明确「本地不可 e2e」的项，转单测）

- **手动 `reveal` 按钮**：`actions.reveal` 走 Pyth Fortuna `fetchRevelation`（`useDrawActions.js`），anvil/MockEntropy 无此服务 → **e2e 只断言按钮存在、绝不点击**；推进 stuck 票统一用 retry（可本地复现）。
- **头奖 `topBonusAmount`**：固定种子下 `twoFrontWinNumbers` 只中 `normalAward`，无 e2e 能稳定命中头奖 → `ticket-top-bonus` 的 UI↔链校验**仅单测**（§6.3 注入 `topBonusAmount`）。
- **待领付款横幅**：GLC 无 transfer hook/黑名单 → `payBonus` soft-fail 走不通正常流程（与 scratch `17-scratch-payout-wiring` 同因），`_pendingPayouts` 无法经 e2e 造出 → 横幅**仅单测 + 空态 wiring**，非零金额路径注明不可 e2e 触发。
- **SVG 拉取失败占位**：仅单测（§6.2）。

---

## 8. i18n

`messages/en.json` 的 `Lottery.myTickets` 已有基础键（`title`/`requestDraw`/`claimDebt`/`waitingCallback`/`manualReveal`/`redraw*` 等）。**新增键**（需同步 7 个语言文件）：

- 三态标签：`statusPending` / `statusDrawing` / `statusDrawn`
- 筛选 Tab：`filterAll` / `filterPending` / `filterDrawing` / `filterDrawn`
- 中奖块：`drawnNumbers`（开奖号码）、`ticketNumbers`（所选号码）、`count`（注数）
- NFT：`enlarge`（放大）、`closeLightbox`（关闭）、`nftAlt`（图 alt）
- 债务：沿用 `unpaid` / `claimDebt`；如需可加 `debtLabel`
- toast：`drawSuccess` / `drawFailed` / `claimDebtSuccess` / `claimDebtFailed` / `claimPayoutSuccess` / `claimPayoutFailed`

> 实际落地时保留并复用已有键，仅新增缺口键；文案以 en 为准，其余语言可先英文占位（沿用仓库 i18n 收尾节奏）。

---

## 9. 变更清单（一览）

| 文件 | 动作 | 说明 |
|------|------|------|
| `lottery/my-tickets/components/tickets.js` | 重写 | 容器：批量 SVG/债务、筛选 Tab、网格、toast |
| `lottery/my-tickets/components/TicketCard.jsx` | 新增 | 单张 NFT 卡 |
| `lottery/my-tickets/lib/ticketStatus.js` | 新增 | `deriveTicketStatus` 纯函数 |
| `launch/components/NftSvgImage.jsx` | 新增 | 产品无关 SVG 展示 + 放大灯箱 |
| `launch/components/DrawStateBadge.jsx` | 改 | 支持 coarse `pending`/`drawing`/`drawn` + 必传 i18n `labels`（§4.0） |
| ~~`launch/lib/rpcChunk.js`~~ | 不动 | 评审 R6：直接 import 现有 `scratchcard/lib/rpcChunk`（已 6 处跨目录复用），不搬迁 |
| `messages/*.json`（7 语言） | 改 | 新增 §8 的 i18n 键 |
| `lottery/my-tickets/**/__tests__/*` | 新增 | §6 单测 |
| `e2e/18-lottery-my-tickets-redesign.spec.js` | 新增 | §7.1 E2E |
| `e2e/00-c-lottery-debt.spec.js` | 改 | §7.2 补债务的页面数字断言 |
| `e2e/helpers/onchain.js` | 改 | 加 `readLottoPendingPayout` |
| `e2e/helpers/lotto.js` | 改 | 加 `readLottoTicket`（getTicket） |

**验收标准**：`pnpm test:run` 全绿（含新单测）、`pnpm lint` 通过、`pnpm build` 成功、`pnpm e2e` 全绿（新 spec + 改动的 00-c，本地 anvil）。**页面每个数字/状态都有对应的 UI↔链交叉断言**（§7.0）。

---

## 10. 风险与后续

- **`chunkedAll` 复用**：不搬迁（评审 R6），直接 import 现有 `scratchcard/lib/rpcChunk`，零附带风险。
- **SVG 批量成本**：本次全量预取；票数很大时按可见筛选懒取列为后续优化。
- **recoverable 本地复现**：可经 **UI 发起开奖 + `markCallbackFailed({flow:'lottery'})`** 稳定制造（评审 R1：off-UI 的 `requestDrawViem` 不行，因 recoverable 是 localStorage/watcher 派生态），见 §7.1 场景 7。
- **回调后刷新**：drawn→`refresh()` effect 是正确性依赖（评审 R2），非可选优化——否则页面开奖结果陈旧。
- **ERC-6909 / 债务语义**：债务读取沿用 `pool.getDebt`；不改合约侧偿付/记债逻辑。

---

## 11. 评审修订记录（本轮 review 落点）

| 编号 | 类别 | 结论 | 落点 |
|---|---|---|---|
| F1 | 正确性·中 | `deriveTicketStatus` 需吸收 drawState↔watcher 双向滞后，否则**重复开奖 / 卡在开奖中** | §3「双向滞后」段 + 判定优先级；§6.1 两个滞后用例；§6.4 双向滞后用例 |
| F2 | 正确性·中 | watch 条目按 **tokenId** 匹配（None 票 seq=0） | §3、§4.3 `Map<tokenId,watchEntry>` |
| F3 | 收敛范围·中 | 所选号码交给 SVG，文本不重复渲染 `numbers` | §4.2（去「所选号码文本」，开奖号码复用 `balls.js`） |
| F4/F5 | 低 | 金额精确字符串断言；recoverable 挂红色需操作 chip | §4.2、§6.3 |
| E1 | E2E·核心 | 页面数字/状态**逐项 UI↔链交叉校验**（现有 e2e 缺此层） | §7.0 原则 + §7.1 逐场景 |
| E3 | E2E·升级 | retry/recoverable 本地可复现 → 必测 | §7.1 场景 7 |
| E4/E5 | E2E | 全状态迁移断言 + 筛选 Tab 精确集合断言 | §7.1 场景 2/6 |
| E7 | E2E | 补 `readLottoPendingPayout` / `readLottoTicket` helper | §7.3、§9 |
| E8 | E2E | 债务页面数字断言并入 `00-c`（顺序隔离） | §7.2 |

### 11.1 独立 agent 评审（第二轮，READY-WITH-FIXES → 已修订）

| 编号 | 严重度 | 结论 | 落点 |
|---|---|---|---|
| R1 | **高·已确认** | 场景 7 用 `requestDrawViem`（off-UI）**无法产生 recoverable**（watcher 纯 localStorage 驱动）→ 重试路径不可达 | §7.1 场景 7 改为 UI 发起 + `markCallbackFailed` + reload（照搬 spec 16） |
| R2 | 中·已确认 | 无 watcher-drawn→`refresh()` 接线 → 原地回调后开奖号码/奖金陈旧、场景 2 断言失败 | §4.3 加 drawn→refresh effect；§7.1 场景 2 等刷新；§10 |
| R3 | 中·已确认 | `balls.js` 无分隔 span → `toHaveText` 拼接歧义；`drawNumber` 排序未定 | §4.2 逐球 `data-testid`、以链上原始顺序断言 |
| R4 | 中·已确认 | `DrawStateBadge` 无 `drawing` 键（fall through `unknown`）+ 默认英文 | §4.0 新增段：支持 coarse 三态 + 必传 `labels` |
| R5 | 低·已确认 | e2e 默认 locale=`en`，中文状态断言不成立 | §7.0 用英文标签断言 |
| R6 | 低·已确认 | `rpcChunk` 移动是多余 churn（6 处已跨目录 import） | §4「不搬迁」+ §9/§10 |
| R7 | 低 | `Map<tokenId>` 键 bigint/string 需归一化 | §4.3 `String(tokenId)` |
| 覆盖边界 | — | 手动 reveal / 头奖 / 待领付款 本地不可 e2e → 转单测并注明 | §7.4 新增段 |

> 独立评审确认：Ticket 结构、全部 hook 方法、可复用件、彩票整枚奖金、debt 顺序、i18n 7 语言 fallback 等**核心前提全部属实**；「纯前端、不改合约」成立。F1/F2 所修的双向滞后确系现有 `tickets.js:66,178` 的真实缺陷（`statusFor` 按 seq 匹配，None 票 seq=0 永不命中）。
