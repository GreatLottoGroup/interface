# M2 代码 Review

> Review 日期：2026-05-22
> 范围：M2 commit `f2d4899`（interface）+ `de7eb1a`（ScratchCard 合约）
> 总样本：12 个新文件 + 2 个修改文件（页面）+ 2 个 ABI

按严重度分组，每条都给了**位置**、**问题描述**、**建议修复**。

---

## 🔴 Critical（会在生产实际跑错）

### C1. manage 页面的 `drawn` 数学算错

**位置**：
- [src/app/launch/scratchcard/manage/page.js:141](../src/app/launch/scratchcard/manage/page.js#L141)
- [src/app/launch/scratchcard/manage/detail/page.js:85](../src/app/launch/scratchcard/manage/detail/page.js#L85)

**当前代码**：
```js
const drawn = card.quantity - remaining - pending - sold;
```

**为什么错**：合约 [ScratchCard.sol:166,306,447](../../ScratchCard/contracts/ScratchCard.sol) 中 `_remainingCards` 只在**发起 draw 请求时**递减（`burnCardForDraw` 路径），**购买不动它**。所以：

- `quantity - remaining` = 已发起过 draw 请求的总张数（含 in-flight pending + 已 callback 完成的 drawn）
- `sold`（= `totalSupply`）是已售但还没 burn for draw 的存量，**与 remaining 完全独立**

减 `sold` 是把存量卡又减一次，会把数字算成负数。

**举例**：发行 100，卖 30，无开奖
- `remaining = 100`、`sold = 30`、`pending = 0`
- 当前公式：`100 - 100 - 0 - 30 = -30` → UI 显示 "—"
- 应得：`drawn = 0`

**建议修复**（两处都改）：
```js
const drawn = card.quantity - remaining - pending;
```

---

### C2. AwardEditor 的 Subtotal 列单位不对

**位置**：[src/app/launch/scratchcard/components/AwardEditor.jsx:65,92,179](../src/app/launch/scratchcard/components/AwardEditor.jsx#L179) + [issue/page.js:320](../src/app/launch/scratchcard/issue/page.js#L320)

**为什么错**：数据流是
1. 用户在 AwardEditor 输入 prize="100", count="5"（**人类可读**单位）
2. AwardEditor 内部 `safeSubtotal("100","5")` → `BigInt("100") * BigInt("5") = 500n`（仍是人类单位）
3. issue page 把 `formatPrize` 设为 `formatTokenAmount`（=按 token decimals 解码 token-units）
4. AwardEditor 调 `formatPrize("500")` → `formatAmount(500n, 6)` → "0.0005 USDC"

实际想展示 500 USDC，结果显示 0.0005 USDC，**差 6 个数量级**。

**还有一个伴生问题**：用户输入 prize="1.5" → `BigInt("1.5")` 抛错 → catch 后返回 null → subtotal 显示 "—"，看起来像合法输入也算不出来。

**建议修复**：把 AwardEditor 改为接收 `coinName` 而不是 `formatPrize`，subtotal 内部不走 token-decimals 编码：

```jsx
// AwardEditor.jsx
export default function AwardEditor({ rows, onChange, quantity, coinName = '' }) {
  // ...
  // 在表头 / subtotal 渲染处：
  <td className="px-3 py-2 text-right text-fg-muted font-mono text-xs">
    {sub != null ? `${sub.toString()} ${coinName}` : '—'}
  </td>
}
```

issue/page.js 调用处：

```jsx
<AwardEditor rows={awardRows} onChange={setAwardRows}
    quantity={quantity ?? 0n} coinName={payCoin?.name || ''} />
```

> Subtotal 仅是**人类直觉的乘法预览**（"100×5 = 500 USDC"），不需要 token-units 转换。

---

### C3. WriteBtn 的 `disabled` prop 被默默丢掉

**位置**：[src/app/launch/components/writeBtn.js:29-56](../src/app/launch/components/writeBtn.js#L56)

**为什么错**：`WriteBtn` 函数签名里**没有** `disabled` 参数；底层 `<Button>` 只受 `isLoading || cooldown` 约束。

但调用方传了：
- [issue/page.js:381](../src/app/launch/scratchcard/issue/page.js#L381) `disabled={submitDisabled}`
- [manage/detail/page.js:288](../src/app/launch/scratchcard/manage/detail/page.js#L288) `disabled={!!stopBlocker}`

按钮**视觉上**因为 className `opacity-50 cursor-not-allowed` 看起来 disabled 了，但**onClick 仍然会触发** `action?.()` —— 用户点了之后会真发交易，合约 revert。

**建议修复**：让 WriteBtn 接收并转发 `disabled`：

```jsx
// writeBtn.js
export default function WriteBtn({
    children, action, isLoading, variant, color, size, className,
    hasLoadingProgress = true,
    disabled = false,   // ← 新增
}) {
    // ...
    return (
        <Button
            variant={resolvedVariant}
            size={resolvedSize}
            disabled={isLoading || cooldown || disabled}  // ← 加 || disabled
            onClick={() => {
                if (disabled) return;   // ← 双保险
                setPause();
                action?.();
            }}
            className={cn('relative', className)}
        >
        ...
```

---

## 🟡 Important（一致性 / 正确性问题）

### I4. "Remaining (buyable)" 标签误导

**位置**：[manage/page.js:168](../src/app/launch/scratchcard/manage/page.js#L168) 与 detail 页相关位置

UI 显示的 "Remaining" 取的是 `_remainingCards`（**槽位池**），但买家**实际可买**数量是 `quantity - totalSupply`（合约 `mintCard` 的硬限制：`supply + quantity > card.quantity` revert）。

槽位池是 draw 用的，跟可买数量在有 draw 之后会发散。

**建议**：两个标签拆开：
- "Slot pool"（剩余可抽奖槽位）= `remainingCards`
- "Buyable" = `quantity - sold`

或在标签下加 small caption 说明含义。

---

### I5. manage 列表 useEffect 依赖缺 `ScratchCardNFTContractAddress`

**位置**：[manage/page.js:58-61](../src/app/launch/scratchcard/manage/page.js#L58)

```js
useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
}, [accountAddress, ScratchCardContractAddress]);
```

如果用户切链导致 NFT 合约地址变化但 ScratchCard 没变（理论上会一起变），不会触发刷新。

**建议**：把 NFT 地址也加入 deps，或干脆把 `refresh`（已经 memoized）放进 deps、删掉 disable 注释。

---

### I6. `totalBonus >= priceUnits * quantity` 不应该是硬错误

**位置**：[issue/page.js:181](../src/app/launch/scratchcard/issue/page.js#L181)

合约**不强制**奖池 < 销售收入（`AwardUtils.validateAwards` 只校验 `sum(counts) < quantity`）。当前前端把这个当 form error 阻止提交，但有合理用例：

- 营销卡：发行人故意补贴（奖池 > 销售）
- 私募 / 信任款：测试期允许亏本

**建议**：从 `formError` 移到一个**warning** banner，点提交时弹二次确认而不是阻止。

---

### I7. ProbabilityTable 的 highlight CSS 没防 null

**位置**：[ProbabilityTable.jsx:69](../src/app/launch/scratchcard/components/ProbabilityTable.jsx#L69)

```jsx
<td className={cn(..., liveP > t.probability ? 'text-success' : liveP < t.probability ? 'text-warning' : '')}>
```

`liveP` 在 `liveCards === 0n` 时是 null。`null > num` / `null < num` 都是 false，结果走 `''` 分支，**视觉上不会出错**，只是不严谨。

**建议**（可选）：

```jsx
liveP != null && liveP > t.probability ? 'text-success'
  : liveP != null && liveP < t.probability ? 'text-warning' : ''
```

---

### I8. `useScratchCard._abi` 写路径合并 NFT ABI，读路径只用 ScratchCardABI

**位置**：[hooks/contracts/ScratchCard.js:32](../src/app/launch/hooks/contracts/ScratchCard.js#L32)

```js
const _abi = [...ScratchCardABI, ...ScratchCardNFTABI]  // 仅写路径用
```

读路径（`getCardOverview` / `pendingDraw` / 等）只用 `ScratchCardABI`。

不一致原因：写路径需要解码 NFT 抛的 custom error（`burnCardForDraw` 内部 revert），读路径不会触达 NFT。

**建议**：在 `_abi` 上加注释说明，或干脆都用合并 ABI（多十几 KB JSON 体积可接受）。

---

### I9. issue 页面 useEffect 只依赖 accountAddress，切链不重置 payCoin

**位置**：[issue/page.js:118-122](../src/app/launch/scratchcard/issue/page.js#L118)

```js
useEffect(() => {
    setPayCoin({});
}, [accountAddress]);
```

切换 chain 时（账号不变），payCoin 残留旧链的 coin 元数据，可能导致 address 失效。

**建议**：用 `useChainId()` 加进 deps：

```js
const chainId = useChainId();
useEffect(() => {
    setPayCoin({});
}, [accountAddress, chainId]);
```

---

## 🟢 Minor / nits

### N1. CardArtwork 的 SVG 计算精度损失

[CardArtwork.jsx:72-73](../src/app/launch/scratchcard/components/CardArtwork.jsx#L72)

```jsx
const cx = 60 + Number(seed >> BigInt(8 + i * 4)) % 380;
```

256-bit seed 移位后 `Number()` 转换在 `> 2^53` 时丢精度。结果**仍是确定性的**（同一输入同一输出），只是分布有偏。

**建议**：先 mask：
```jsx
const cx = 60 + Number((seed >> BigInt(8 + i * 4)) & 0x1FFn) % 380;
```

### N2. cardArt.js 的 LCG 只用低 64 bit

[cardArt.js:56](../src/app/launch/scratchcard/lib/cardArt.js#L56)

```js
let x = seed & ((1n << 64n) - 1n);
```

不同 keccak256 seed 如果低 64 bit 相同，渲染会一致（碰撞概率 2^-64）。可忽略。

### N3. fee buffer 1.2x 偏紧

[hooks/contracts/ScratchCard.js:344-349](../src/app/launch/hooks/contracts/ScratchCard.js#L344)

ScratchCard `CLAUDE.md` 与 design.md 提到 30%-50% buffer 防 OOG。当前 `1.2x`（`fee + fee/5n`）。

**建议**：默认改 `1.3x` 或 `1.5x`，或开放 `feeBudget` 覆盖路径。

### N4. userRandom 没有 SSR `crypto` guard

[lib/userRandom.js](../src/app/launch/scratchcard/lib/userRandom.js)

`crypto.getRandomValues` 在 SSR 环境会 undefined。当前 `output: 'export'` 全静态，没问题。如未来切到 SSR 模式会炸。

**建议**：加 `typeof crypto === 'undefined'` guard。

---

## 📋 Test / Docs gaps

### T1. 没有组件渲染测试
plan §8.5 列出过这些：
- AwardEditor 增删行 + 校验联动
- ProbabilityTable initial / live 双列
- DrawProgress（M3 范围）

C2 的 subtotal 单位 bug 用一个 AwardEditor render 测试（输 prize=100 count=5，断言渲染 "500 USDC"）就能挡住。

### T2. 没有 manage 页 `drawn` 数学测试
C1 的 bug 是纯计算 bug，可以提取 `computeDrawnState(card, overview)` 加单测。

### T3. ScratchCard.json ABI 含 `_payBonusExternal`
合约里这个本意是 try/catch 自调用兜底，标 `external` 是必须的。但 ABI 暴露给前端没必要。**只是 noise**，不影响。

可选：合约层用 internal + assembly call 可以避免暴露，但代价更大。维持现状。

---

## ✅ Positive notes

写得好的地方：

1. **`lib/awards.js` 严格 1:1 对齐合约 `AwardUtils.sol`**，开头注释明确禁止 drift；19 个 vitest 用例覆盖边界（包括 sum=q 边界、length=32 边界、empty awards + 0 quantity）。
2. **`lib/userRandom.js` 防全 0 的 re-roll** 写得简洁正确，CSPRNG。
3. **`lib/cardArt.js` 纯派生 / 纯函数**，与 JSX 解耦，确定性测试覆盖。
4. **hook 拆分 (`ScratchCard.js` / `ScratchCardNFT.js`)** 完美对齐既有 `useGreatLotto` 模式；返回 shape 一致（`error/isLoading/isSuccess/isPending/isConfirm`）。
5. **异步开奖请求路径正确建模**：`draw` 返回 `{userRandomNumber, fee, value}` 给上层做 receipt 跟踪；hook 自动套 fee buffer + CSPRNG。
6. **manage detail 页面状态守卫齐全**：no chainId / no tokenId / not connected / loading / error 五种 fallback 都有，UI 不会崩。
7. **stopBlocker pre-flight** 用户体验好（虽然 C3 让 disabled 实际不生效，但只要修了 WriteBtn 这个就完整了）。
8. **ABI cross-check 通过**：所有 hook 调用的 function 名都在 ABI 里能匹配上签名（`getCardOverview` / `getCardOverviewBatch` / `awardRemaining` / `pendingDraw` / `entropyTimeout` / `callbackGasLimit` / `getEntropyFee` / `pendingPayoutCoinOf` / `claimTimedOutDraw` / `claimFailedDraw` / `claimPayout` / `stopCard` 全部 OK）。

---

## 修复优先级建议

| 等级 | 数量 | 影响 | 推荐处理 |
|---|---|---|---|
| 🔴 Critical | 3 | 实际功能错（数字、按钮、显示） | **必须修**，本次 PR 内 |
| 🟡 Important | 6 | 一致性 / UX / 边角 | 建议本次修 |
| 🟢 Minor | 4 | 优化 / 防御式 | 可后续 |
| 📋 Test gaps | 3 | 防回归 | 修 C1/C2 时顺手补 |

修完 Critical 后整套 M2 issuer-side 就 production-ready 了（缺的只是部署 + 真实 address.json）。
