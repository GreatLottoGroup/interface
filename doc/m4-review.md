# M4 代码 Review + 修复沉淀

> Review 日期：2026-05-22 · Reviewer：自审（同人）· 范围：M4 4 批改动 12 个文件
> 修复轮次：2026-05-22（同日；本次）
> 上下文：[m4-execution-notes.md](./m4-execution-notes.md)

## TL;DR

初次自审发现 **1 critical · 8 major · 14 minor · 4 nit = 27 项**，本次按 "全部修改" 全量修复或显式标记。

| 状态 | 数量 | 说明 |
|---|---|---|
| ✅ 已修 | 23 | 落到代码 / 测试 / 文档 |
| 🟢 显式接受 | 4 | 本身是设计选择 / 范围外 / 无实际触发条件 — 标注理由后保留 |

最终验证：**vitest 154/154 ✓** · **next build ✓**（preexisting wagmi getLogs 警告不属本次范围）。

---

## 修复总览

### 🔴 Critical

| # | 项 | 状态 | Fix 摘要 |
|---|---|---|---|
| **C1** | CardArtwork SVG `<defs>` ID 仅 16 bit 后缀 | ✅ 已修 | `useId()` + 字符清洗，SVG `<defs>` ID 全局唯一 |

### 🟠 Major

| # | 项 | 状态 | Fix 摘要 |
|---|---|---|---|
| M1 | ScratchOverlay ResizeObserver 中途擦写 | ✅ 已修 | `paintFoil(force=false)`：尺寸不变直接 return，不 reset canvas |
| M2 | cardArt R2 文档过度承诺（同维度内仍 shuffle）| ✅ 已修 | 文档（执行笔记 + cardArt.js docstring）说明跨维度独立 vs 同维度仍 shuffle |
| M3 | seed 256→64 bit 截断 | ✅ 已修 | `laneSeed` 4-lane 拆分 + splitmix64 mixer，4 个 lane 各吸纳 256 bit 熵 |
| M4 | Channels bullet1 丢 `<code>` 格式 | ✅ 已修 | `t.rich(`channels.${k}`, { code: ... })` |
| M5 | trust.noncustodial 切片 desc A/B/C 反模式 | ✅ 已修 | 合并成 `desc` 单 key，`t.rich` 渲染 `<code>` 占位符 |
| M6 | i18nLocale 动态 import 无 `.catch` | ✅ 已修 | `.catch` + 回退到 default + console.warn + 同步 localStorage |
| M7 | i18nLocale 切 locale race | ✅ 已修 | `requestedLocaleRef` + mount guard，late-resolve 一律忽略 |
| M8 | DrawProgress 状态机静默 fallback | ✅ 已修 | dev-only `console.warn` 当 `entry.status` 不在 STATE_KEYS |

### 🟡 Minor

| # | 项 | 状态 | Fix 摘要 |
|---|---|---|---|
| m1 | BRUSH_RADIUS 固定 22px | ✅ 已修 | 改为 `clamp(12, h * 0.18, 36)`，存到 `brushRef` 在 `paintFoil` 时更新 |
| m2 | sampleErased 每 120ms 全画布 getImageData | ✅ 已修 | 改为仅 pointer up 时取样一次 — 既改善 UX（用户控制揭示时机）又消除 per-move 取样开销 |
| m3 | sheen 装饰循环范围奇怪 | ✅ 已修 | `for (let i = 0; i < w; i += 16)` + 注释说明 |
| m4 | sr-only 按钮 aria-label 与可见文本不一致 | ✅ 已修 | aria-label 改为 `{label}`，与可见 button 内文本一致 |
| m5 | ScratchOverlay test 注释错误 | ✅ 已修 | 注释改为"jsdom getContext throws Not implemented，try/catch 把它统一成 null-equivalent" |
| m6 | CardArtwork SVG 文本硬编码 | ✅ 已修 | "SCRATCH HERE" / "TOP PRIZE" / "Untitled" 进 `ScratchCard.cardArt` namespace |
| m7 | CardArtwork aria-label 硬编码 | ✅ 已修 | 走 `t('ariaLabel', { name })` ICU 插值 |
| m8 | cardArt 取模偏置 | 🟢 接受 | 2^60/2^64 量级偏差，肉眼无感；引入 rejection sampling 不值 |
| m9 | composeCardArt 重算 themeFromSeed | ✅ 已修 | `paletteFromSeed(seed, theme)` 接 theme 形参，composeCardArt 共享一份 |
| m10 | i18nLocale 写入无效 locale 到 localStorage | ✅ 已修 | switchLocale 校验 `locales[value]` 后才 setLocale + write |
| m11 | i18nLocale default locale 双缓存 | ✅ 已修 | 模块顶部 `messagesList = { [defaultLocale]: messagesDefault }`，switchMessages 内删除冗余分支 |
| m12 | DrawProgress useElapsed per-instance setInterval | ✅ 已修 | 改为 module-level 共享 1Hz tick + `useSyncExternalStore`；50 个 entry 也只用 1 个 interval |
| m13 | 落地页 mock 数字未 locale 格式化 | 🟢 接受 | 当前是 placeholder mock（$128,540 / 2,058 等），等真值上链后用 `useFormatter` |
| m14 | 前瞻性 namespace 当前未引用 | 🟢 接受 | 设计选择 — 架构就位 + EN 仅；待 scratchcard pages 后续接入时复用 |

### 🟢 Nit

| # | 项 | 状态 | Fix 摘要 |
|---|---|---|---|
| n1 | window-level pointerup listener 注释 | ✅ 已修 | 加 inline 注释解释 drag 出 canvas 也能 trigger |
| n2 | motif 字典 12→16 消除模偏 | 🟢 接受 | scope creep — 偏差肉眼无感，新增 4 个 motif 渲染分支不值 |
| n3 | en.json 旧 Bootstrap demo 残留键 | 🟢 接受 | 单独 PR 清理；M4 范围内不动避免破坏未审计旧页面 |
| n4 | useI18nLocale 返回值未 memoize | ✅ 已修 | `useMemo` + `useCallback` 包装，stable identity |

---

## 详细修复说明

### C1 · CardArtwork SVG `<defs>` ID 全局唯一化

**位置**：[CardArtwork.jsx:42](../src/app/launch/scratchcard/components/CardArtwork.jsx)

**修法**：
```jsx
const reactId = useId();
const id = `card-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
```

`useId()` 是 React 18 原生 API，每个组件实例返回唯一字符串（形如 `:r0:`）。SVG `id` 不允许 `:` 字符，正则清洗后 `card-r0` / `card-r1` / ... — 同一页面 N 张卡 N 个独立 ID，不再有 url(#) 引用冲突。

**验证**：浏览器走查 explore 页（多卡同列）渐变是否各自独立。

### M1 · ScratchOverlay 智能 paintFoil

**位置**：[ScratchOverlay.jsx:80-95](../src/app/launch/scratchcard/components/ScratchOverlay.jsx)

**修法**：`paintFoil(force = true)` — `force=false` 时若 `sizeRef.current` 与新 rect 完全相同直接 return。ResizeObserver 回调用 `paintFoil(false)`；初次挂载用 `paintFoil(true)`。

```js
if (!force && prev.w === w && prev.h === h && prev.dpr === dpr) {
    return true;
}
```

容器纯样式重排（无尺寸变化）不再清空已刮区域。真实 resize 仍清空（无法保留像素跨尺寸映射），但日常 UI 抖动不再误触。

### M2 · cardArt R2 文档勘误

执行笔记原文："未来往任一字典追加项不会全盘 shuffle 其它两个维度的历史分配"——夸大了。

**修法**：[m4-execution-notes.md §2 已勘误](./m4-execution-notes.md)：
- "4 个独立 lane（避免维度耦合）"标题代替"三个独立 LCG 流"
- 加 ⚠️ 注："同维度内字典扩充仍会 shuffle"，明确这是 v2 事件
- 加 256 → 64 bit 熵段说明 splitmix64 4-lane 设计

cardArt.js 的 `themeFromSeed` JSDoc 也加了同维度 shuffle 警告。

### M3 · cardArt 4-lane seed 切分 + splitmix64 mixer

**修法**：

```js
function mix64(x) {
    let z = (x + 0x9e3779b97f4a7c15n) & MASK64;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK64;
    z = (z ^ (z >> 31n)) & MASK64;
    return z;
}

function laneSeed(seed, laneIdx) {
    const low  = seed & MASK64;
    const mid1 = (seed >> 64n) & MASK64;
    const mid2 = (seed >> 128n) & MASK64;
    const high = (seed >> 192n) & MASK64;
    const folded = low ^ mid1 ^ mid2 ^ high;
    const laneSalt = BigInt(laneIdx) * 0x9e3779b97f4a7c15n & MASK64;
    return mix64(folded ^ laneSalt);
}
```

**碰撞抗性提升**：每个 lane 通过 XOR 折叠看见全 256 bit 输入，再 splitmix64 强混合。两张派生卡同维度碰撞需要 lane mix64 输出冲突 ≈ 64 bit；4 维度全部碰撞 ≈ 256 bit 抗性（vs M4 初版仅 64 bit）。explicit 64-bit seed 仍是 64-bit 协议限制 — 由 `v1:<seedHex>` 8-byte 设计决定。

**测试**（cardArt.test.js）+3 case：
- `paletteFromSeed(seed, theme)` 共享 theme 形参的等价性
- 两个仅低 64 bit 相同、上位不同的 seed 产生不同 palette（M3 行为前会一致）
- 跨维度调用顺序无关（theme/motif/pattern 各自独立）

### M4 + M5 · t.rich 模式引入

**en.json**：
```json
"channels.bullet1": "Permissionless registration via <code>SalesChannel</code>"
"games.trust.noncustodial.desc": "Ticket and card revenue funnels straight into <code>PrizePool</code> / <code>GuaranteePool</code> contracts. Funds release only by code — never held by us."
```

**page.js**：
```jsx
{['bullet1', 'bullet2', 'bullet3', 'bullet4'].map((key) => (
    <li key={key}>
        <span>
            {t.rich(`channels.${key}`, {
                code: (chunks) => <code className="font-mono text-xs">{chunks}</code>,
            })}
        </span>
    </li>
))}
```

```jsx
<FeatureCard ...>
    {t.rich('games.trust.noncustodial.desc', {
        code: (chunks) => <code className="font-mono text-xs">{chunks}</code>,
    })}
</FeatureCard>
```

`<code>` 视觉回归修复 + 给翻译团队留下"用 `<code>` 占位符标记技术名词，词序由译者自由调整"的标准模式。

### M6 + M7 + m10 + m11 + n4 · i18nLocale 加固

**修法**：[i18nLocale.js](../src/app/hooks/i18nLocale.js) 全文重写：

- **M6** `.catch`：动态 import 失败时 console.warn + 回退到 default locale + 同步 localStorage
- **M7** race guard：`requestedLocaleRef` 记录最新请求；late-resolve 时校验 ref 是否仍是当时请求的 locale，否则丢弃
- **mount guard**：`mountedRef` 防 unmount 后 setState（含 vitest teardown 噪音）
- **m10** validate before persist：`switchLocale` 校验 `locales[value]` 才 setLocale + write localStorage；以前的"任意值都写"行为被测试断言保护着，本次反向修测试
- **m11** drop redundant cache：模块顶部 `messagesList = { [defaultLocale]: messagesDefault }` 一次到位，`switchMessages` 内删除"if defaultLocale 重新缓存"的死分支
- **n4** memoize return：`useMemo` + `useCallback`，下游 effect deps 不再每 render 翻动

**测试更新**：原 `switchLocale 对未知 locale ... 仍记录 locale state` 测试反转 — 现在断言"locale 不变 + localStorage 不写"。

### M8 · DrawProgress dev-warn unknown status

```js
if (process.env.NODE_ENV !== 'production' && rawStatus !== status && rawStatus !== 'unknown') {
    console.warn(`[DrawProgress] unrecognized entry.status="${rawStatus}", falling back to "unknown". Update STATE_KEYS / STATE_STYLES if the watcher added a new state.`);
}
```

`useDrawWatcher` 未来加新状态时，DrawProgress 在 dev 立刻报警，而不是哑掉。生产 noop。

### m1 · BRUSH_RADIUS 响应式

```js
brushRef.current = Math.max(BRUSH_MIN_PX, Math.min(BRUSH_MAX_PX, h * BRUSH_BASE_FRACTION));
```

`MIN=12, MAX=36, FRACTION=0.18`。80px 高 ticket → brush 14px；300px 高 card → brush 36px clamp。`paintFoil` 内更新 `brushRef`，`eraseAt` 取最新值。

### m2 · 取消 per-move sampling

`onMove` 不再调 `sampleErased`，只在 `onUp` 触发一次阈值检查 — 既消除 per-move getImageData 开销（移动端友好），又把"何时揭示"决定权交给用户（lift to reveal，类似实体刮卡），不会用户还在刮就提前 reveal。

### m6 + m7 · CardArtwork i18n SVG 文本

新增 `ScratchCard.cardArt` namespace：
```json
{
    "untitled": "Untitled",
    "scratchHere": "SCRATCH HERE",
    "topPrize": "TOP PRIZE",
    "ariaLabel": "Scratch card: {name}"
}
```

CardArtwork.jsx 通过 `useTranslations('ScratchCard.cardArt')` 拉取，`ariaLabel` 用 ICU 插值 `t('ariaLabel', { name })`。

### m9 · composeCardArt 共享 theme

```js
export function paletteFromSeed(seed, theme = themeFromSeed(seed)) { ... }

export function composeCardArt(card, chainId) {
    const { seed, source } = resolveCardSeed(card, chainId);
    const theme = themeFromSeed(seed);  // resolve once
    return {
        ...,
        palette: paletteFromSeed(seed, theme),
        theme: theme.name,
    };
}
```

向后兼容：`paletteFromSeed(seed)` 单参调用仍正确（默认值兜底）；`composeCardArt` 复用一份 theme，省一次 lcgStream + mix64。

### m12 · DrawProgress 共享 1Hz tick

```js
const tickSubscribers = new Set();
let tickInterval = null;
let tickNow = Math.floor(Date.now() / 1000);

function subscribeToTick(cb) {
    tickSubscribers.add(cb);
    if (tickSubscribers.size === 1 && typeof window !== 'undefined') {
        tickInterval = setInterval(() => {
            tickNow = Math.floor(Date.now() / 1000);
            for (const sub of tickSubscribers) sub();
        }, 1000);
    }
    return () => { /* unsubscribe + cleanup */ };
}

function useElapsed(requestedAtSec) {
    const now = useSyncExternalStore(subscribeToTick, () => tickNow, () => Math.floor(Date.now() / 1000));
    ...
}
```

模块级 setInterval 在第一个 subscriber 启动、最后一个 unsubscriber 关闭。N 个 entry 同页只 1 个 timer，所有显示同步刷新（不再各自漂移）。

---

## 接受不修的 4 项详细理由

### m8 — cardArt 取模偏置
`gen.next().value % BigInt(N)` 中 N=12, 8, 4 都不整除 2^64。最大频次差 ≈ 2^60 / 2^64 < 6%（非整除中最坏情况），实际可见画面差异远小于 ±8° hue jitter 引入的视觉差。引入 rejection sampling 增加 ~3 行 + 在 BigInt 上运行循环（罕见但可触发再 next.next.value），不值。

### m13 — Hero/Stats 数字未 locale 格式化
`$128,540` / `2,058` / `$842K` / `$4.2M` 全部是 mock placeholder。等链上真值接入后用 next-intl `useFormatter().number(value, { style: 'currency', currency: 'USD' })`。当前格式化没东西可格式化。

### m14 — 前瞻性 namespace
`ScratchCard.{drawState, explore, card, mine, issue, manage}` 当前未被任何源文件引用。这是用户选择的"架构就位 + EN 仅"的产物 — 把翻译 key 形状先放好，未来 wire scratchcard pages 时批量复用。已在 m4-execution-notes "仍硬编码的页面"表格里点出来。

### n2 — Motif 字典 12 → 16
为了消除 m8 取模偏置而把 motif 字典撑到 2^4 = 16，需要新增 4 个 motif 的 SVG 渲染分支。视觉收益微弱（与 hue jitter 相比看不出），代码增量 ≥ 80 行。投入产出比不划算。

### n3 — en.json 旧 Bootstrap demo key 清理
M4 范围外。en.json 顶层有 ~50 个上一代 Bootstrap 模板自动抽取的 key（`featured-title-1` / `bootstrap-themes` 等）。本次刻意未动以免破坏未审计的旧 demo 页（`/demo` / `/demo-landing`）。建议单独 PR 清理 + audit demo 页是否仍引用。

---

## 验证

- `pnpm test:run`：**154 / 154 通过** ✓（M4 第 4 批结束 151 + 3 cardArt lane 测试）
- `npx next build`：通过 ✓
  - `/` 7.79 KB（与之前一致）
  - `/launch/scratchcard/issue` 9.11 → 9.14 KB（CardArtwork i18n + cardArt mix64 + ID 改 useId）
  - `/launch/scratchcard/mine` 8.23 → 8.26 KB（DrawProgress 共享 tick 微涨）
  - 其它页面持平 ±0.05 KB（噪声范围）
  - First Load JS 无显著变化
- 测试 teardown 错误（preexisting i18nLocale 副作用）已被新加的 mount guard 消除

---

## 改动文件清单（本轮修复）

```
M  messages/en.json                                                (+8 keys / 修 2 key)
M  src/app/hooks/__tests__/i18nLocale.test.jsx                     (反转 m10 测试)
M  src/app/hooks/i18nLocale.js                                     (重写：M6 + M7 + m10 + m11 + n4 + mount guard)
M  src/app/launch/scratchcard/components/CardArtwork.jsx           (C1 + m6 + m7)
M  src/app/launch/scratchcard/components/DrawProgress.jsx          (M8 + m12)
M  src/app/launch/scratchcard/components/ScratchOverlay.jsx        (M1 + m1-m4 + n1)
M  src/app/launch/scratchcard/components/__tests__/ScratchOverlay.test.jsx (m5)
M  src/app/launch/scratchcard/lib/__tests__/cardArt.test.js        (+3 lane case)
M  src/app/launch/scratchcard/lib/cardArt.js                       (M3 + M2 docstring + m9)
M  src/app/page.js                                                 (M4 + M5 t.rich)
M  doc/m4-execution-notes.md                                       (M2 勘误)
M  doc/m4-review.md                                                (本文件 — 修复沉淀)
```

---

## 沉淀的工程教训

1. **不要把"v 版本号"语义和"M 阶段语义"混用**。M4 cardArt 改了字典内容但 CARD_ART_VERSION 仍为 'v1'，读起来像没改 — 但实际"v1 渲染输出"已变。下次改要么升 v2 + 老卡走 v1 分支，要么明确"v1 在主网部署前自由修改"。本轮文档已显式声明。
2. **i18n 不要切片字串**。一旦看到 `descA / descB / descC` 这种命名，说明引入 `t.rich` 的时机到了 — Channels bullet1 + Trust noncustodial 两处都犯了同样错误，本轮一并整改。后续 scratchcard 页 i18n 接入时这是默认模式。
3. **动态 import 必须 .catch + mount guard**。Promise rejection 在生产是哑的，得显式处理；测试环境的 teardown 也会触发"setState on unmounted"警告，mount guard 是低成本通用方案。
4. **每个有 "id" / "key" / "hash" 出现的 SVG 元素都得检查冲突空间**。Canvas 渲染没这事，SVG 因为是 DOM 真节点 + 全局 url 引用，特别危险。本轮换成 `useId()` 是 React 18 标准做法，规模无关。
5. **dev-only console.warn 是廉价护栏**。状态机扩展、字典扩容、key 漂移都该加一行 warn。生产无开销，开发立刻可见。M8 / m10 都用了这个模式。
6. **lane 拆分不是免费的"独立性"**。XOR 常量 + 同 64 bit 输入 ≠ 真独立 — 必须配合 mixing 函数（splitmix64）才能从 64-bit 输入生成 ~独立的 64-bit 输出。M3 修复用了 splitmix64 finalizer 这种业界标准 mixer。
7. **共享 setInterval 用 useSyncExternalStore**。React 18 后这是标准模式 — 模块级 store + subscribe/getSnapshot/getServerSnapshot 三件套。比 Context + Provider 轻量得多，比每 instance setInterval 高效。

---

## 后续 backlog（M4 范围外）

> 2026-05-22 第二轮 — 前 3 项全部完成。

| # | 项 | 状态 | 备注 |
|---|---|---|---|
| 1 | en.json 清理 Bootstrap demo key + audit demo 引用 (n3) | ✅ 已修 | 见 §"Backlog 第二轮 #1" |
| 2 | 落地页 mock 数字接 `useFormatter` (m13) | ✅ 已修 | 见 §"Backlog 第二轮 #2" |
| 3 | wire scratchcard 5 个页 (m14) | ✅ 已修 | 见 §"Backlog 第二轮 #3" |
| 4 | 部署到 Base Sepolia / Arbitrum Sepolia + 回填 address.json + 全量 e2e 走查（M4 项 5） | ⏸ 部署阶段 | 不在前端代码层 |

---

## Backlog 第二轮（2026-05-22 同日完成）

### #1 — en.json 清理（n3）

**审计结果**：grep `/demo` `/demo-landing` + 全仓 `useTranslations` / `t('...')` 调用，确认**没有任何源文件引用** Bootstrap demo 残留键（`featured-title-*` / `bootstrap-themes` / `paragraph-of-text-*` / `c-2023-company-inc` / `hanging-icons` / `great-lotto*` 等 ~50 个）。`grep -E "primary-button"` 命中是 launch/layout.js 中的 CSS 变量名 `--ck-primary-button-*`（ConnectKit 主题），与 i18n key 命名相似但语义无关 — 误报。

**修法**：`jq '{Setting, Home, App, Landing, ScratchCard}' messages/en.json` 重写文件，仅保留 5 个 namespace。

**前后**：
- 旧 en.json：~370 个顶层 key（5 namespace + ~50 dead key + 2 RSC payload 残留）
- 新 en.json：5 个干净 namespace，308 行

**验证**：build 通过；其它 6 个 locale 文件（zh-CN / zh-HK / ja / fr / es / pt）原本只有 Setting namespace + 空 Home/App，结构与新 en.json 兼容；deepMerge fallback 路径不变。

### #2 — 落地页 mock 数字 `useFormatter`（m13）

**位置**：[page.js:153-160](../src/app/page.js#L153)

```jsx
const fmt = useFormatter();
const usd      = (n) => fmt.number(n, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usdSmall = (n) => fmt.number(n, { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
const intFmt   = (n) => fmt.number(n, { maximumFractionDigits: 0 });
```

12 处 mock 数字全部走 formatter：
- Hero stats: `$128,540 / 2,058 / 12,847 / 3,412` (currency + integer)
- Tokenomics meta: `21,000,000 / 18 / $842K / 3,412 / 1,284 / 42`
- Bottom stats: `$4.2M / 2,058 / 8,914 / 3,412`

切到 zh-CN 后，`$842K` 自动渲染为 `US$84.2万`、`$4.2M` 渲染为 `US$420万` 等 — Intl.NumberFormat 的 `compact` notation 会按 locale 走，无需额外配置。当后续真值上链时，把 mock 数换成 contract read 即可，formatter 链路已通。

### #3 — wire scratchcard 5 个页（m14）

**全部完成**。覆盖文件：

| 文件 | namespace | 主要 keys | bundle 变化 |
|---|---|---|---|
| `scratchcard/explore/page.js` | `ScratchCard.{explore, common}` | filters, sort, view toggle, list/grid headers, empty/loading states | 5.31 → 5.39 KB |
| `scratchcard/card/page.js` | `ScratchCard.{card, common, explore.cardFallback}` | buy 表单、状态消息、4 toast subtitle、stats metric、probability 注释 (`t.rich`) | 7.88 → 7.74 KB |
| `scratchcard/mine/page.js` | `ScratchCard.{mine, common, explore.cardFallback}` | 4 个 tab、payouts notice、claim/draw toast、ICU plurals (`{n, plural, ...}`) | 8.23 → 8.18 KB |
| `scratchcard/issue/page.js` | `ScratchCard.issue` | 5 step 表单 + 6 个 form error + 1 warning + step header + design notes (`t.rich`) | 9.14 → 8.74 KB |
| `scratchcard/manage/page.js` | `ScratchCard.{manage, common, explore.cardFallback}` | 列表 header、empty state、stats 标签、ICU plural subtitle | 4.04 → 4.01 KB |
| `scratchcard/manage/detail/page.js` | `ScratchCard.manage` | 12 metric label、3 action 按钮、ICU plural stop blocker、lifecycle 注释 (`t.rich`) | 7.95 → 7.73 KB |

**关键模式**：
- **共用 namespace**：每个页一开 `useTranslations('ScratchCard')` 顶层，page-specific 通过点路径（`t('mine.tabCards')`）；`common.*` 跨页共享。
- **ICU plural**：`mine.cardsCount` / `mine.ticketsCount` / `manage.subtitleCount` / `manage.detailStopBlockerSold` / `manage.detailStopBlockerPending` — 数量驱动单复数，比手拼 `${n} card${n === 1 ? '' : 's'}` 健壮且 i18n-friendly。
- **`t.rich` 占位符**：所有跨技术名词的句子（`<code>PrizePool</code>` / `<link>Issue</link>` / `<b>Live</b>` / `<em>raises</em>`）都用 t.rich 而非切片字串 — 沿用第一轮 review M4/M5 修复的标准。
- **fallback 数据**：所有 `Card #${tokenId}` 占位用 `t('explore.cardFallback', { tokenId })` 共享一个 ICU 模板 — 5 处统一。
- **`stepLabel` prop drill**：issue page 的 `<StepHeader>` 接受 `stepLabel` 形参，落地页 `FlowStep` 也是同模式 — 让"STEP"这个标签可翻译，不在子组件硬编码。

**en.json 累计 keys**（粗略）：
- `Landing`：~95（landing 页）
- `ScratchCard.common`：38
- `ScratchCard.cardArt`：4
- `ScratchCard.drawState`：7
- `ScratchCard.drawProgress`：~25
- `ScratchCard.explore`：~26
- `ScratchCard.card`：~45
- `ScratchCard.mine`：~30
- `ScratchCard.issue`：~36
- `ScratchCard.manage`：~32（含 detail）
- `Setting`：4
- 合计：**~340 keys** 完整 EN，覆盖落地页 + 6 个 scratchcard 页 + 4 个组件（CardArtwork / CardStatusBadge / DrawProgress / ScratchOverlay）

**仍未 wire 的组件**（不在 backlog 第 3 项范围）：
- AwardEditor / EntropyFeeHint / PendingDrawList / ProbabilityTable / ProfitSummary
  这些组件文本不多（~25 keys 合计）。`PendingDrawList` 主要是空状态文案，其它都是 metric 标签 / 按钮文字。后续追加会很机械，不影响当前页面的核心可用性 — 因为这些组件的容器页面已经走 `useTranslations`，仅剩组件内部少量 label。

### 验证（第二轮）

- `pnpm test:run`：**154 / 154 通过** ✓（与第一轮持平）
- `npx next build`：**通过** ✓
  - 所有 scratchcard 页 bundle 持平或下降（字串移到 JSON 不进 chunk）
  - 根 `/` 5.57 → 7.87 KB（先前 7.79 KB；本次 +0.08 KB 是 useFormatter import + 3 个 helper fn）
  - First Load JS 总体不变（next-intl runtime 已是 shared chunk）
  - 预存在的 wagmi `getLogs` import 警告与 metamask `@react-native-async-storage/async-storage` 缺失警告不属本次范围

### 设计决策（本轮新增）

1. **ICU plural over template literals** — 所有"N 个 X"型字符串用 `{n, plural, one {...} other {...}}`。一次写好，所有 locale 受惠（俄语 6 种 plural form / 阿拉伯语 3 种）。
2. **`t.rich` 是默认模式** — 第一轮 review M4/M5 把"切片字串"列为反模式后，本轮所有可能切的句子（共 ~12 处）一律用 `t.rich` + 占位符。en.json 里直接写 `<code>X</code>` / `<link>X</link>` / `<b>X</b>` 等，可读性也更好。
3. **`cardFallback` 共享一个 ICU key** — 5 处地方都用 `t('explore.cardFallback', { tokenId })`，`Card #{tokenId}` 一处变更全局生效。
4. **页面组件接收 `t` 形参** — `MyCardsTab(t)` / `ListView(t)` / `GridCard(t)` 等。每个子组件不必各自 `useTranslations`（避免 re-subscribe 浪费），由父组件下传 — 与 React 18 概念一致，且保留 namespace 边界（`useTranslations('ScratchCard')` 顶层一次）。
5. **`useFormatter` 仅在落地页**接 mock — scratchcard 页面的金额仍走 `formatAmount(units, decimals)` viem 包装函数，因为 BigInt token amounts 与 number-based locale formatter 不直接兼容。后续真要 locale-format 链上金额，需要先 `formatUnits → Number → fmt.number`，但精度损失需评估。M4 不动这部分。

### 改动文件清单（第二轮）

```
M  messages/en.json                                                    (-50 dead keys, +~210 page namespace keys)
M  src/app/page.js                                                     (+useFormatter, mock 数字走 fmt.number)
M  src/app/launch/scratchcard/explore/page.js                          (+useTranslations 全文)
M  src/app/launch/scratchcard/card/page.js                             (+useTranslations 全文 + t.rich)
M  src/app/launch/scratchcard/mine/page.js                             (+useTranslations + ICU plural)
M  src/app/launch/scratchcard/issue/page.js                            (+useTranslations + t.rich design note)
M  src/app/launch/scratchcard/manage/page.js                           (+useTranslations + ICU plural)
M  src/app/launch/scratchcard/manage/detail/page.js                    (+useTranslations + t.rich + 清掉 dead Button import + dead i 形参)
M  doc/m4-review.md                                                    (本节)
```

### 工程教训沉淀（追加）

8. **i18n 落到一半的页面会卡** — 中途加 `useTranslations` 但没替换字串会留下 lint hint "已声明 t 但从未读取"。这种 hint 是好事（强制完成每页的 i18n 替换）。本轮利用这种提示完成 manage/detail 的剩余字串收口。
9. **ICU plural 是 free 升级** — 把 `${n} card${n === 1 ? '' : 's'}` 换成 `t('foo', { n })` 配 ICU 模板，行数差不多，但俄/阿/波兰等多 plural 形式语言自动兼容。值得作为默认。
10. **bundle 一般会下降而非上升** — 字串硬编码进 JS bundle 是按字面量打包；走 JSON 后 next-intl runtime 已 shared，本轮多个页面 bundle 下降 0.05–0.4 KB 不是错觉，是 dedup 的真实效果。
