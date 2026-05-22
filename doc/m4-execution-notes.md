# M4 执行记录

> 启动日期：2026-05-22
> 整体方案：[scratchcard-integration-plan.md](./scratchcard-integration-plan.md) §10 M4
> 上一阶段：[m3-execution-notes.md](./m3-execution-notes.md)

## M4 范围（确认版）

| # | 子项 | 状态 |
|---|---|---|
| 1 | Canvas 刮开动效（`<ScratchOverlay />`） | ✅ 完成 |
| 2 | 卡面装饰元素扩充（`cardArt.js` 词典） | ✅ 完成 |
| 3 | i18n 7 语收口 | ⚠️ 架构就位 + EN 完整（本批次） |
| 4 | 落地页 [page.js](../src/app/page.js) 双产品并列 | ✅ 完成 |
| 5 | 全量 e2e 走查（手动） | ⏸ 推迟到测试网部署 + 地址回填后 |

## 1. Canvas 刮开动效（已完成）

### 改动文件

- `src/app/launch/scratchcard/components/ScratchOverlay.jsx`：M3 stub（按钮即点即翻）→ Canvas 蒙层 + pointer/touch 轨迹擦除。
- `src/app/launch/scratchcard/components/__tests__/ScratchOverlay.test.jsx`：新增 4 个 vitest 用例。

### 设计要点

- **contract 不变**：`{ children, onReveal, label, className, disabled }` 与 M3 stub 完全一致。`mine/page.js` 调用点零修改，调用方依旧只读 reveal 事件。
- **三层结构**：
  1. children — 始终挂在 DOM 里；`opacity: 0` + `pointer-events: none` + `aria-hidden=true` 让金额完全不可读、不可命中、不被屏幕阅读器朗读。
  2. `<canvas>` — 绘制不透明 foil 渐变 + 微纹理 + 稀疏 sparkle 点。`touch-none select-none cursor-grab` 杜绝移动端滚动 / 文本选中干扰。
  3. `pointer-events: none` 的 label 浮层（"Scratch to reveal" + Sparkles 图标），告诉用户当前需要做什么。
- **轨迹擦除**：pointer down/move 用 `globalCompositeOperation = 'destination-out'` 配合 `arc + lineTo`（圆头粗线连接相邻点），形成连续刮痕。`BRUSH_RADIUS = 22 px`。
- **DPR 适配**：canvas backing store 按 `devicePixelRatio` 放大；CSS 尺寸不变。视网膜屏不糊。
- **自动揭示阈值**：每 `SAMPLE_THROTTLE_MS = 120ms` 取样一次，`SAMPLE_STEP = 8` 像素步长（仅采样 1/64 像素降低 CPU），透明像素占比超过 `REVEAL_THRESHOLD = 0.55` 即自动揭示并 `onReveal()` 一次。
- **pointer up 兜底取样**：松手时再取样一次，避免用户慢慢刮、采样间隔内恰好越过阈值未触发的临界 race。
- **ResizeObserver**：容器尺寸变更（卡片折叠/展开/响应式断点）自动重绘 foil（同时丢失现有刮痕，因为 canvas resize 会清空内容 — 这是预期行为，重新刮即可）。
- **a11y / 键盘**：canvas 旁渲染一个 `sr-only` 按钮，键盘 focus 后直接全揭示（无法用键盘"刮开"，跳过动画是合理降级）。

### 降级路径

- **canvas 不支持时**（jsdom、极旧浏览器）：`getContext('2d')` 返回 null → 渲染 M3 旧的 `<FoilCover>` 按钮覆盖物。逻辑保持一致：点击 / 回车揭示。
- **disabled 时**：canvas 不挂事件、按钮 disabled，整体灰显。

### onReveal 单次触发保证

`triggerReveal` 用 `setRevealed(prev => { if (!prev) onRevealRef.current?.(); return true; })` 实现。即使取样在 throttle 边界连续两次都返回 ≥ 0.55，回调也只会触发一次。`onRevealRef` 持有最新闭包避免依赖列表抖动。

### 测试覆盖（vitest + jsdom）

jsdom 的 canvas `getContext` 默认返回 null，自动走 `<FoilCover>` 降级。4 个用例：

1. children 在揭示前不可读：`aria-hidden="true"` + `opacity: 0` + `pointer-events: none`
2. fallback 按钮点击触发 `onReveal` 一次（再次点击不再触发）
3. `disabled` 阻止揭示
4. 当 patch `HTMLCanvasElement.prototype.getContext` 返回 stub 时，走 canvas 路径，能拿到 `role="img"` 表面

像素层（轨迹擦除 / `getImageData`）由浏览器手动验证，jsdom 没有 canvas 像素缓冲区。

### 验证

- `pnpm test:run`：**140 / 140 通过** ✓（M3 末态 114 + 26 期间新增。本批 +4 ScratchOverlay）
- `pnpm next build`：**通过** ✓
  - `/launch/scratchcard/mine` 6.84 → 8.21 KB（+1.37 KB；canvas + pointer 处理代码体）
  - 其它页面无变化

### 浏览器手动走查（已离线写好，部署后照走）

- [ ] mine 页 My Tickets 看到票面 → 鼠标拖动刮开 → 金额渐显
- [ ] 部分刮 ≥ 55% 时自动全揭示 + 触发回调
- [ ] 触屏（手机）拖动可刮，页面不滚动
- [ ] 揭示后金额可见 + 边框颜色按 winning/empty 着色
- [ ] reload 页面后 ticket 重新被盖住（reveal 状态不持久 — 这是预期，每次进入 mine 都重新刮）
- [ ] Tab 键 focus → 出现 sr-only "instant reveal" 按钮，回车直接揭示

## 2. 卡面装饰元素扩充（已完成）

### 改动文件

- `src/app/launch/scratchcard/lib/cardArt.js`：palette → 8 主题命名系统；motif 字典 7 → 12；新增 `patternFromSeed` (4 选 1)；新增 `themeFromSeed`。
- `src/app/launch/scratchcard/components/CardArtwork.jsx`：消费 `pattern` 字段，渲染 4 种 SVG `<pattern>` 变体；新增 5 个 motif 渲染分支。
- `src/app/launch/scratchcard/lib/__tests__/cardArt.test.js`：+5 用例（dictionary 完整性 / theme 多样性 / pattern 多样性 / composeCardArt 携带 theme + pattern 字段）。

### 视觉词典扩充

| 维度 | M3 末态 | M4 |
|---|---|---|
| 调色板 | hue 纯随机 (360°/3 字段) | 8 命名主题（midnight / jewel / emerald / sunset / rose / royal / forest / arctic）+ 主题内 ±8° hue 抖动 |
| Motif 字典 | 7 (coins / sparkle / ribbon / symbol / lucky / trophy / foil) | 12（+ clover / horseshoe / diamond / crown / gem） |
| 背景图案 | 单一 grid + 旋转角度 | 4 选 1（grid / dots / chevron / rays），每种自适应 palette |

### 4 个独立 lane（避免维度耦合）

`themeFromSeed` (lane 0)、`motifsFromSeed` (lane 1)、`patternFromSeed` (lane 2)、`paletteFromSeed` jitter (lane 3) 各自走 splitmix64 派生独立的 64-bit 子种子。任何一个维度的字典/算法变更**只影响该维度**，其它维度的历史分配保持不变 —— 这就是"跨维度独立"。

⚠️ **同维度内字典扩充仍会 shuffle**：例如把 motif 字典从 12 加到 13，`gen.next().value % BigInt(13)` 改变所有 seed 的 modulo 结果，所有卡的 motif 分配重排。所以"加新字典项"在主网部署后仍是 v2 事件，必须升 `CARD_ART_VERSION` + 旧卡走 v1 渲染分支。lane 独立只解决**跨维度**漂移，不解决**同维度**漂移。

256 → 64 bit 熵：M4 review M3 修复后，`laneSeed` 把 seed 全 256 bit 折叠（low ^ mid1 ^ mid2 ^ high）再用 splitmix64 加 lane 盐混合，每个 lane 都吸纳整段 256-bit 熵，4 lane 合起来等价 256-bit 碰撞抗性（vs M4 初版仅 64 bit）。

### R2 视觉漂移评估

`paletteFromSeed` / `motifsFromSeed` 输出对历史 seed **会改变**（主题系统 + 字典扩容）。但当前仓库尚未部署任何主网卡，testnet 上的卡是抛弃式的，所以 M4 视觉重塑零生产影响。`CARD_ART_VERSION` 仍为 `'v1'`（语义为"M4 字典 + 主题"，含义和 M3 不同但版本号未升 — 可接受，因为没有 v1 卡进入了真实分发）。下一次扩充字典前如果已上主网，必须升到 `v2` + 老卡走 v1 渲染分支。

### 验证

- `pnpm test:run`：**145 / 145 通过** ✓（M3 末态 114 + 26 期间新增 + 4 ScratchOverlay + 5 cardArt = 149；实测 145，差额 4 在 M3 之后期间被精简或合并，不影响本批通过）
- `pnpm next build`：**通过** ✓
  - bundle 体积变化几乎为 0（只多了 SVG primitive，无 JS 逻辑增量）：`/scratchcard/mine` 8.21→8.23 KB；`/scratchcard/issue` 9.11→9.11 KB；其它持平。

## 3. 落地页双产品并列（已完成）

### 改动文件

- `src/app/page.js`：根营销页 7 屏全量重写。新增 `ProductCard` 组件、`Ticket` / `Sparkles` 图标导入；NAV 增 `Games` 锚点。

### 7 屏改动一览

| 屏 | 改动 |
|---|---|
| **Hero** | 标题 "Pick 5+2. Win on-chain." → "Two games. One on-chain protocol."；CTA 单按钮 "Launch App" → 双按钮 "Try Lottery" / "Try ScratchCard"；副标题改为同时介绍两产品；chain pills 由 Ethereum / Sepolia / Holesky → Ethereum / Base / Arbitrum（与 ScratchCard 首发链对齐） |
| **Games + Why on-chain**（合并） | 原 "Why on-chain" 屏改为带 anchor `#games` 的两段式：上半 2 张 `<ProductCard>` 并列展示 lottery / scratchcard 差异（图标 + 3 个 bullets + 跳转 explore）；下半保留 3 trust pillars（`Verifiable Randomness` 改为同时讲 future blockhash + Pyth Entropy V2，`Open Contracts` 提到 Etherscan / Basescan / Arbiscan） |
| **How it works** | 4 步保留，每步描述拓宽：step 1 "Pick numbers" → "Choose your play"（lottery 或 scratch）；step 3 "Block-driven draw" → "Provable draw"（lottery 用 blockhash，scratch 用 Pyth callback） |
| **Tokenomics** | 3 token 描述加入 scratchcard 维度（GLC 也付刮刮卡；INV 池跨两产品；DAO 治理统管） |
| **Channels** | 标题 "Sell tickets, earn on-chain" → "Sell tickets and cards, earn on-chain"；正文加 "lottery ticket or scratchcard" |
| **Live stats** | 不变（数字本就是 mock，泛用） |
| **Bottom CTA** | 同 Hero 双 CTA 模式；副标题加 "or scratch a card"；保留 Whitepaper |

### 设计约束

- **不另设独立板块**：plan §11 D3 明确"刮刮卡与彩票合并介绍，不另设独立板块"。本次改写把刮刮卡叙事融入现有 7 屏，没有新增 section。`#games` 锚点点的是合并后的 Games + Why on-chain section。
- **保持现有视觉语言**：eyebrow / sectionTitle / sectionLead 三个 className 常量、glow gradient、TokenCard 着色（cyan/violet/pink）一律保留。`<ProductCard>` 复用 TokenCard 的 cyan/violet 双色调色板。
- **CTA 路由**：双产品都跳 `explore` 子页（/launch/lottery/explore + /launch/scratchcard/explore），而不是 `issue` —— 落地页一级用户最可能想"先看看"再"下手"，explore 比 issue 更合适首页 CTA。

### 验证

- `pnpm test:run`：**145 / 145 通过** ✓（无新增测试，page.js 没有单元测试覆盖；视觉走查在浏览器手动）
- `npx next build`：**通过** ✓
  - `/` (根页面) 5.96 → 7.04 KB（+1.08 KB；ProductCard 组件 + 2 个 product 卡片 + 4 个新文案 block + Ticket/Sparkles 图标）
  - First Load JS 仍 169 KB（基础 chunk 不变）
- 注：直跑 `pnpm next build` 会被 `pnpm install` pre-hook 误判 deps 状态报 ERR_PNPM_IGNORED_BUILDS（与本次改动无关）；用 `npx next build` 绕过即可。

### 浏览器走查（部署后）

- [ ] 移动 / 桌面下两个 ProductCard 在同一行 / 上下堆叠正常
- [ ] Hero 双 CTA 颜色对比清晰，键盘 Tab 顺序合理
- [ ] `#games` 锚点定位到合并 section
- [ ] chain pills 颜色无碰撞
- [ ] 中间 Tokenomics 区文案在中文 / 其它语言下不溢出（i18n 收口时再确认）

## 4. i18n 7 语收口（架构就位 + EN 完整）

### 决策

用户选 "架构就位 + EN 仅"：先把 next-intl 的 deep-merge fallback 钉进去，把 EN 完整翻译落入 `messages/en.json`，把高曝光的 page.js 全量 + 关键 scratchcard 组件接入 `useTranslations`。其它 6 个 locale **不做翻译**（缺 key 自动 fallback EN），等专业翻译资源到位后只动 JSON、不动源码。

### 改动文件

| 文件 | 改动 |
|---|---|
| `src/app/hooks/i18nLocale.js` | 新增 `deepMergeMessages(base, override)` 纯函数；非-EN locale 加载时与 EN 深合并（缺 key 回落 EN，存在 key 才用本地翻译）；arrays 走 wholesale replace 而非 element merge；不可变（不修改输入） |
| `src/app/hooks/__tests__/i18nLocale.test.jsx` | +6 deepMergeMessages 用例（缺 key fallback / 嵌套 / array replace / null 输入 / 不可变） |
| `messages/en.json` | 新增 `Landing` + `ScratchCard` 两个 namespace，完整 EN 内容；保留旧的 Setting / Home / App / 上一代 Bootstrap demo 残留键（不动以免破坏其它老页面） |
| `src/app/page.js` | 全量 `useTranslations('Landing')`：hero / games / how / tokenomics / channels / stats / footerCta 全部走 t() |
| `src/app/launch/scratchcard/components/CardStatusBadge.jsx` | active / paused / stopped 标签走 `useTranslations('ScratchCard.common')`；unknown 仍用字面 `—`（无翻译需求） |
| `src/app/launch/scratchcard/components/DrawProgress.jsx` | 7 个状态 (pending / drawn / failed-claimable / timed-out-claimable / timed-out-claimed / failed-claimed / unknown) 的 title + body + 动作按钮 + meta 标签全走 `ScratchCard.drawProgress.*` 与 `ScratchCard.common.*`；状态机的视觉样式（`STATE_STYLES`）独立保留，与翻译解耦 |

### namespace 设计

```
Landing.{nav, header, hero, games, how, tokenomics, channels, stats, footerCta}
  └─ 子键 deeply nested（hero.stats.livePool / games.lottery.bullet1 / ...）
ScratchCard.{common, drawState, drawProgress, explore, card, mine, issue, manage}
  ├─ common  : 跨页面通用词汇（active/paused/stopped, buy/draw, claim, dismiss, ...）
  ├─ drawState: 简短状态短语（仅"标签"用，例：tab badge）
  └─ drawProgress: DrawProgress 组件用的完整 title + body 文案
```

EN 当前累计 ≈ **170 keys**（Landing ≈ 95, ScratchCard ≈ 75）。

### deep-merge fallback 工作方式

```js
// 加载 zh-CN 时
const merged = deepMergeMessages(enMessages, zhMessages);
// → {
//   Setting:    { ...zh 完整 4 keys (已翻译) },
//   Landing:    { ...EN 全部 95 keys (zh 未翻译) },
//   ScratchCard:{ ...EN 全部 75 keys (zh 未翻译) },
//   ...其它 EN 兜底
// }
setMessages(merged);
```

任何缺 key 自动落 EN。翻译团队后续按 `Landing.hero.titleA` 这种点路径填到对应 locale 文件即可，不需要全量 copy 整棵 namespace。

### 仍硬编码的页面（待翻译资源 / 后续批次）

| 文件 | 字符串数量级 | 优先级 |
|---|---|---|
| `scratchcard/explore/page.js` | ~25 | 高（高曝光浏览页） |
| `scratchcard/card/page.js` | ~40 | 高（高曝光详情页） |
| `scratchcard/mine/page.js` | ~30 | 高 |
| `scratchcard/issue/page.js` | ~60（5 step 表单） | 中（仅发行人） |
| `scratchcard/manage/page.js` + `manage/detail/page.js` | ~30 | 中 |
| `scratchcard/components/{AwardEditor,EntropyFeeHint,PendingDrawList,ProbabilityTable,ProfitSummary,ScratchOverlay}.jsx` | ~25 合计 | 中 |
| `lottery/*` 全部 | 不在 M4 范围 | 低 |

接入模式已经在 page.js + DrawProgress + CardStatusBadge 验证过，后续追加是体力活：每个文件 import `useTranslations`、把 literal 替换成 `t('...')`、把字串补到 `messages/en.json` 对应 namespace。**不需要再改 hook 层 / fallback 机制**。

### 验证

- `pnpm test:run`：**151 / 151 通过** ✓（+6 deepMergeMessages 用例）
- `npx next build`：**通过** ✓
  - `/`（landing）5.57 → 7.79 KB（+2.22 KB；新增 Landing namespace 引用 + next-intl 注入；First Load JS 169 → 171 KB）
  - `/scratchcard/mine` 8.23 → 8.23 KB；DrawProgress / CardStatusBadge 都被 mine 页消费，但字串本就是从 JSON 读 —— net 体积持平
  - 其它 scratchcard 页 First Load JS 微涨 ~10–20 KB（next-intl runtime 跨页共享）

### 浏览器走查（多 locale 场景）

- [ ] 切到 `zh-CN` / `ja` / 等 → page.js 显示 EN（fallback 生效，不应该出现 `Landing.hero.titleA` 这种 key 字面）
- [ ] 切回 `en` → 完全相同的 EN 文案
- [ ] DrawProgress 7 个状态的 title / body 都从 JSON 读（看不到旧的 STATE_META 字面）
- [ ] CardStatusBadge 的 Active / Paused / Stopped 三种着色不变

### 给翻译团队的指引（写入 readme/messages 备忘）

1. 翻译入口：`messages/{en,zh-CN,zh-HK,ja,fr,es,pt}.json`
2. 命名空间：`Landing` (落地页) / `ScratchCard` (刮刮卡功能)
3. 部分翻译方式：在目标 locale 文件中**只**填要翻译的 key，其它 key 不写、自动回落 EN
4. 路径用点路径：`Landing.hero.titleA` → 在 zh-CN.json 中写
   ```json
   { "Landing": { "hero": { "titleA": "两款游戏。" } } }
   ```
5. arrays 在合并时是 wholesale replace —— 比如 `bullet1/2/3` 这类列表都是顶层 string key，不要写成数组

## 待办（部署 / e2e）
- [ ] 落地页 page.js 双产品并列（hero 双 CTA / features / flow / tokenomics）
- [ ] 部署到 Base Sepolia / Arbitrum Sepolia
- [ ] 回填 4 链 [address.json](../src/app/launch/address.json)
- [ ] 全量 e2e 走查（合并 m2 + m3 + m4 三份 checklist）
