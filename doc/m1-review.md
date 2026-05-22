# M1 代码 Review

> 对象：commit `b8c9578` (M1: route reorg for lottery/scratchcard split + chain switch)
> 日期：2026-05-22
> Reviewer：自检

整体结论：**M1 主体合格**——build 通过、47 单测全绿、git rename 检测良好（`git log --follow` 可贯穿）、防御性容错合理。但发现 **1 个真实回归（landing page 残留旧 URL）**、几个**测试覆盖缺口**、一些**代码质量小问题**。

---

## 🔴 P0（必须修，影响功能）

### 1. 落地页 3 处 CTA 仍指向旧路径

**位置**：[src/app/page.js:125 / 154 / 354](../src/app/page.js)

```js
<Link href="/launch/issue">  // ×3 处
```

**影响**：用户从落地页点 "Launch App" → 命中 `/launch/issue` 的 client redirect stub → 短暂渲染空白 → 才跳到 `/launch/lottery/issue`。两次跳转 + 一次空白闪烁。功能可用但体验差。

**根因**：M1 plan 只列了 `/launch/issue` 的 stub 写入，但没扫源码里所有指向旧 URL 的引用。我之前的 `grep "@/launch/issue"` 只找了 import，没找 `href`。

**修复**：把 3 处 `href="/launch/issue"` 改为 `href="/launch/lottery/issue"`。或更进一步：M4 需要做"双产品落地"时再细分两个 CTA，M1 先保留单 CTA 直达 lottery。

---

## 🟡 P1（应当修，质量 / 测试缺口）

### 2. 测试覆盖度不足

`address.test.jsx` 仅 8 用例，新加的容错路径**完全未测**：

- `EMPTY_PACKAGE` fallback：当 `chainId` 不在 address.json（如传 1 / 11155111）时 hook 不应崩。
- `safeIsAddressEqual` 处理空字符串地址：`getApproveSpender('USDT')` 在新链桶（地址全空）下应返回 `undefined` 不抛错。
- 新导出的 `entropyAddress / entropyProvider / ScratchCardContractAddress / ScratchCardNFTContractAddress` 字段。

**建议补充用例**（约 20 行）：
```js
it('未配置的 chainId（如 1）返回安全空对象，不抛错', () => {
  const { result } = renderHookWithProviders(() => useAddress(), { chainId: 1 })
  expect(result.current.chainName).toBeUndefined()
  expect(result.current.GreatLottoContractAddress).toBeUndefined()
  expect(result.current.entropyAddress).toBe('')
})

it('arbitrumSepolia 桶的 ScratchCard / entropy 字段为空字符串', () => {
  const { result } = renderHookWithProviders(() => useAddress(), { chainId: 421614 })
  expect(result.current.ScratchCardContractAddress).toBe('')
  expect(result.current.entropyAddress).toBe('')
})

it('空地址桶下 getApproveSpender 不抛错', () => {
  const { result } = renderHookWithProviders(() => useAddress(), { chainId: 421614 })
  expect(() => result.current.getApproveSpender('USDT')).not.toThrow()
})
```

但这要求 `renderWithProviders.jsx` 的 `CHAIN_MAP` 能处理 chainId=1 —— 我目前删除了 mainnet。所以这一组测试需要 chainId 不在 CHAIN_MAP 内时优雅失败。当前 `makeWagmiConfig` 在 chainId 不存在时直接 throw `Unsupported chainId in test`。**这是死锁**：要么 CHAIN_MAP 里加回 mainnet 仅用于 test，要么放宽 makeWagmiConfig 的容错。建议**让 makeWagmiConfig 在 unknown chainId 时回退到 hardhat**，然后用其它方式（例如直接 mock `useChainId` 的返回值）测试 useAddress 的 EMPTY_PACKAGE 路径。

### 3. landing 页 hard-coded `NEXT_PUBLIC_INFURA_ID` / `NEXT_PUBLIC_ALCHEMY_ID` 未清理

**位置**：[src/app/launch/layout.js:34-35](../src/app/launch/layout.js)

```js
const cnf = getDefaultConfig({
    appName: 'GreatLotto',
    infuraId: process.env.NEXT_PUBLIC_INFURA_ID,    // 整个项目从未定义此变量
    alchemyId:  process.env.NEXT_PUBLIC_ALCHEMY_ID,  // 同上（实际叫 NEXT_PUBLIC_ALCHEMY_API_KEY）
    chains: [...]
})
```

`infuraId` / `alchemyId` 两个值始终是 `undefined`。我们已经手动设了每条链的 `rpcUrls.default.http`，这两个 prop 是冗余且误导（看起来像是给 ConnectKit 用的二次 fallback）。

**修复**：删掉这两行。Pre-existing dead code，但 M1 改了周围代码却没顺手清，留隐患。

### 4. `transactionBar.getTransLink(chainId, chainName, hash)` 不再需要 `chainName`

**位置**：[src/app/launch/components/transactionBar.js:31-33](../src/app/launch/components/transactionBar.js)

```js
function getTransLink(chainId, chainName, hash) {
    return getTxUrl(chainId, hash);   // chainName 未使用
}
```

**影响**：调用方还在传 `chainName`，参数虽未用但不报错。代码冗余。

**修复**：要么收窄签名为 `(chainId, hash)`（破坏调用方），要么直接内联 `getTxUrl(chainId, hash)` 删掉这个 wrapper。建议后者——只有 1 个调用点。

### 5. Hardhat 上的交易链接为空字符串

**位置**：[src/app/launch/hooks/globalVars.js:54](../src/app/launch/hooks/globalVars.js)

`blockExplorers[31337] = ''` 导致 `getTxUrl(31337, hash)` 返回 `''`，Link 指向空 href，在 dev/local 调试时点击该链接会跳到当前页面 `/`。**Pre-existing 行为**（旧代码也没给 hardhat 浏览器），但现在被显式表达成空值，应该在 UI 层做"该链不支持浏览器跳转"的处理（disabled state）。

**建议**：transactionBar / tickets 组件检查 `getTxUrl` 返回值，空字符串则不渲染 Link（或显示为禁用文本）。

---

## 🟢 P2（可改可不改，代码质量）

### 6. lottery/layout.js 与 scratchcard/layout.js 高度重复

两个文件 ~40 行，差异只有：nav 项数组、组件名、显示标题。建议抽成 `<ProductSubNav products={...} title="..." />` 共享组件。**但 M1 范围内容能跑就行，phase 2 再 DRY**。

### 7. 5 个 redirect stub 文件几乎一样

[issue](../src/app/launch/issue/page.js) / [explore](../src/app/launch/explore/page.js) / [mine](../src/app/launch/mine/page.js) / [draw](../src/app/launch/draw/page.js) / [investment](../src/app/launch/investment/page.js)，每个 13 行，仅目标 URL 不同。可以抽成 `createRedirect(to)` 工厂或一个泛型 `<RedirectStub to="..." />` —— 但 5×13 = 65 行的代码量，DRY 化收益 marginal，**可不改**。

### 8. redirect stub 命中时无视觉反馈（空白闪烁）

**位置**：5 个 stub 文件统一 `return null`。

第一帧用户看到完整 chrome（Header + BottomNav + Footer）+ **空白主区** → 第二帧 useEffect 触发 router.replace → 第三帧新页面渲染。中间空白持续一帧。

**建议（小改）**：返回 `<div className="grid place-items-center min-h-[40vh] text-fg-muted text-sm">Redirecting…</div>` 让用户至少知道发生了什么。

### 9. balance/page.js 几个细节

- 第 99 / 102 / 105 / 108 行 `cn('inline-block')` 单参数 `cn()` 等价于 `'inline-block'`，`cn` import 浪费。
- "Shared pools" 卡片在新链（地址全空）时显示 `0 / 0`，不像左边卡片有"未配置"提示。**不一致**。
- 异步 refresh 无 mounted 检查，快速切链可能 race —— 信息页低风险但是个气味。
- `tokenNames` 每次 render 重算（`useAddress` 内 `_coinList` 也每次重建）。性能气味，列表很短可忽略。

### 10. ScratchCard / Channel 的 bottomNav 图标语义偏弱

```js
{ title: 'ScratchCard', name: 'scratchcard', ..., Icon: Trophy },     // Trophy 偏"中奖" 不偏"刮"
{ title: 'Channel',     name: 'channel',     ..., Icon: UserCircle }, // UserCircle 偏 user 不偏 channel
```

Channel 用 `Megaphone` 或 `Store` 更贴；ScratchCard 用 `Sparkles` 或 `Gift` 更贴。**纯视觉细节**，可以 phase 2 再调。

### 11. template.js 微小不一致

- `useState(baseNavList)` 初值是 ref，setNavList 用 `[...baseNavList]` 是新数组。两次值不等价但 Header 不靠 ref 比较，无 bug。
- nav title `'SalesChannel'` 一词，其它都是简单单词。可统一为 `'Channel'`（href 已是 `/launch/channel`）。

### 12. 文档双重维护风险

[doc/m1-execution-notes.md](./m1-execution-notes.md) 和 [doc/scratchcard-integration-plan.md](./scratchcard-integration-plan.md) 内容有部分重叠（接力清单等）。M2-M4 每个里程碑都新写一份 execution-notes 容易漂移。**建议**：plan 文档保持稳定，execution-notes 仅记 deltas，不重述 plan。

---

## ✅ 检查通过的方面

- **`git log --follow`** 在 lottery 子树下能贯穿：从 `lottery/issue/page.js` 一路看到 `0b13c98 ui redesign · stage 4a: /launch/issue page`。rename detection 健康。
- **`address.json` schema** 五桶结构一致，缺失字段下 `useAddress` 不崩（已加 `EMPTY_PACKAGE` + `safeIsAddressEqual`）。
- **`getDefaultConfig({ chains })` 链顺序**：mainnet 优先于 testnet（Arbitrum、Base 在前），用户首次连接默认主网，符合产品语义。
- **`NEXT_PUBLIC_ENABLE_HARDHAT` 条件加载**：dev 默认开启提示 + prod build 不漏 31337，env-driven 控制干净。
- **`getNftMarketplaceUrl`** OpenSea 路径名（`arbitrum / arbitrum_sepolia / base / base_sepolia`）查证正确。
- **47 / 47 单测通过**，**`pnpm next build` 通过**。
- **占位页文案**标了 "Coming in M2 / M3"，让 dev / 测试用户知道这不是 bug。

---

## 修复建议优先级

| # | 问题 | 优先级 | 工作量 | 是否在 M1 范围内修 |
|---|---|---|---|---|
| 1 | 落地页 3 处 CTA 旧 URL | 🔴 P0 | 5 分钟 | **是**（这是 M1 漏掉的引用扫描）|
| 2 | address.test.jsx 容错路径无测 | 🟡 P1 | 30 分钟 | **是**（M1 加的容错应该有测）|
| 3 | layout.js 死 prop `infuraId/alchemyId` | 🟡 P1 | 2 分钟 | 是（顺手清）|
| 4 | transactionBar `chainName` 形参未用 | 🟡 P1 | 2 分钟 | 是（顺手清）|
| 5 | Hardhat 浏览器链接为空 href | 🟡 P1 | 10 分钟 | 是 |
| 6 | sub-layout 重复 | 🟢 P2 | 30 分钟 | 否，phase 2 |
| 7 | redirect stub 重复 | 🟢 P2 | 15 分钟 | 否 |
| 8 | redirect 闪烁 | 🟢 P2 | 5 分钟 | 是（顺手）|
| 9 | balance/page.js 细节 | 🟢 P2 | 15 分钟 | 部分（去掉无用 `cn`）|
| 10 | bottomNav 图标语义 | 🟢 P2 | 5 分钟 | 否 |
| 11 | template `'SalesChannel'` 不一致 | 🟢 P2 | 1 分钟 | 是 |
| 12 | 文档重复 | 🟢 P2 | — | 后续约束 |

**建议本轮修**：1 + 3 + 4 + 5 + 8 + 9 部分 + 11 = ~30 分钟工作量 + 补充 P1 测试 ~30 分钟。总 ~1 小时。

---

## 后续行动

1. （等用户决定）按上表选择修哪些。
2. 选定后修完跑 `pnpm test:run` + `pnpm next build` 验证。
3. 修复以**单独 commit** 提交，commit message 引用本 review 的条目编号，便于审计。

---

## 修复情况（2026-05-22 落实）

按用户指示按优先级执行，分两个 commit：

- `e289e22 M1 review fixes: legacy URL refs, dead config, redirect UX, defensive tests`（11 项）
- `d5213b4 M1 review #10: bottomNav icons — Trophy → Sparkles, UserCircle → Megaphone`（图标）

| # | 问题 | 状态 | Commit | 落实细节 |
|---|---|---|---|---|
| 1 | 落地页 3 处 CTA 旧 URL | ✅ 已修 | `e289e22` | [src/app/page.js](../src/app/page.js) 三处 `Link` 一次替换为 `/launch/lottery/issue` |
| 2 | address.test.jsx 容错路径无测 | ✅ 已修 | `e289e22` | `makeWagmiConfig` 加 synthetic chain 兜底 → `address.test.jsx` 加 4 用例（EMPTY_PACKAGE / 空地址 getApproveSpender / entropy 字段 / ScratchCard 字段），从 8 → 12 用例 |
| 3 | layout.js 死配置 `infuraId/alchemyId` | ✅ 已修 | `e289e22` | 直接删除两行 |
| 4 | transactionBar `chainName` 形参未用 | ✅ 已修 | `e289e22` | 删 `getTransLink` wrapper，调用点直接 `getTxUrl(chainId, hash)` |
| 5 | Hardhat 浏览器链接为空 href | ✅ 已修 | `e289e22` | `transactionBar`：动态 Wrapper（`<a>` ↔ `<div>`）；`tickets.js`：openSeaUrl 为空时只渲染 SVG 不包 `<a>` |
| 6 | sub-layout 重复 | ❌ 未做 | — | 标 phase 2，留给后续 DRY |
| 7 | redirect stub 重复 | ✅ 已修（顺手）| `e289e22` | 抽出 [redirectStub.js](../src/app/launch/components/redirectStub.js)，5 个 stub 各缩到 4 行（顺道解决了 #8）|
| 8 | redirect 闪烁 | ✅ 已修 | `e289e22` | `RedirectStub` 渲染 "Redirecting…" 占位，避免空白闪 |
| 9 | balance/page.js 细节 | ✅ 已修 | `e289e22` | 去掉 4 处 `cn('inline-block')` 单参噪音 + 删 `cn` import；右卡加 "Shared pools not deployed" empty-state；加 `mountedRef` 防 race |
| 10 | bottomNav 图标语义 | ✅ 已修 | `d5213b4` | ScratchCard `Trophy → Sparkles`，Channel `UserCircle → Megaphone` |
| 11 | template `'SalesChannel'` 不一致 | ✅ 已修 | `e289e22` | 改为 `'Channel'`，与 href 一致 |
| 12 | 文档重复风险 | 🟡 待约束 | — | 流程性，下次再写 execution-notes 时遵守 "plan 稳定 / notes 只记 deltas" |

**统计**：12 项中 **10 项已修**（含 1 项顺手解决）、1 项明确不修（#6 phase 2 再 DRY）、1 项流程性约束（#12 下次起规避）。

### 验证

- `pnpm test:run`：**88 / 88 通过**（`address.test.jsx` 从 8 → 12 用例，其它 76 来自 globalVars / i18nLocale / dateFormat / M2 进行中的测试）。
- `pnpm next build`：M1 review fixes 单独验证通过；带 M2 进行中代码时遇到 SSG `indexedDB is not defined`（M2 page 模块级访问浏览器 API），与本轮无关。
- `pnpm lint`：仍 fail，根因是 `.eslintrc.json` 的 `react-hooks` 插件与 `next/core-web-vitals` 双重声明（pre-existing）。**未在本轮范围**。

### 留给 M2 / 后续

- **#6** sub-layout DRY：等 M2 / M3 把 scratchcard 子树填充完后，再决定是否抽 `<ProductSubNav />`。两边稳定下来才好抽接口。
- **#12** doc 约束：M2 写 execution-notes 时，plan 文档只更新决议变化、notes 只记 deltas，避免重复维护。
- 上面 review 报告中提到的 "lint pre-existing 问题" 与 "M2 SSG indexedDB 问题"：超出 M1 review 范围，独立任务跟进。
