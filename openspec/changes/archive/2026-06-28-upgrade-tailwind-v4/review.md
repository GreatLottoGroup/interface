status: approved
reviewed: 2026-06-27 (independent spec review, 6-dimension hard gate)

# 方案 Review — upgrade-tailwind-v4

独立 reviewer，非作者。已完整读取 proposal / design / tasks / spec，并对照实际代码（`tailwind.config.ts`、`tokens.css`、`globals.css`、`postcss.config.js`、`package.json`、ConnectKit `ckCustomTheme`、ball 渐变与 animate 使用点、全量自定义 token utility 用法）独立核验设计论证。

## D1 — Scope 单一：PASS
change 只做一件事：Tailwind v3.4→v4.3.1 升级，并借 v4 原生 `color-mix` 修复自定义 token 的斜杠透明度（`bg-accent-cyan/15` 等当前静默不生成的 bug）。Non-Goals 明确写明"不审计/不改各组件的透明度值、不改 token 颜色值、不碰 ABI"。无夹带重构——`tokens.css` 值保持 byte-for-byte，无 className 改写。

## D2 — Breaking 标注：PASS
- proposal 与 spec 如实标注 build-chain breaking：浏览器基线抬高至 Safari 16.4+/Chrome 111+/FF 128+（注明"已确认可接受"）、删 `tailwind.config.ts`、删 `autoprefixer`（v4 内置）、换掉 v4-不兼容的 `tailwindcss-animate` JS 插件。
- **双层桥接保护论证成立（已独立验证）**：实测 raw `var()` 消费方为 **156 处**（proposal 写 151，量级一致，偏差不影响结论），全部读 `--accent-cyan`/`--bg-base`/`--radius-md` 等原变量名。设计保留 `tokens.css` 全部变量不动，只在 `@theme` 加 `--color-*`/`--radius-*`/`--shadow-*` 别名指向原变量——raw 消费方与 ConnectKit 读的是原名，零影响。
- **ConnectKit 已核对**：`launch/layout.js` `ckCustomTheme` 确实映射 `--ck-focus-color: var(--accent-cyan)`、`--ck-border-radius: var(--radius-md)` 等，这些原变量在桥接方案下不改名不改值，spec 的 "ConnectKit theme unaffected" scenario 兜得住。
- 无未声明的下游被打穿（合约/ABI 无关，见 D4）。

## D3 — 决策覆盖 tasks：PASS
5 个决策逐一有 task 落点：D1 CSS-first→task 3.1+4.1；D2 双层桥接→task 3.2+3.5；D3 `@utility` 渐变→task 3.3；D4 tw-animate-css→task 2.2+3.1；D5 删 autoprefixer/换 PostCSS 插件→task 2.1+2.3。无 task 落在 design 未提之处。
- **3.2 别名清单覆盖性已独立核验**：grep 出全量被 utility 引用的自定义 token——color（accent cyan/violet/pink、bg base/elevated/overlay、border subtle/strong、fg DEFAULT/secondary/muted、success/warning/danger，含 `from-`/`to-`/`via-`/`ring-`/`divide-`/`outline-` 前缀，均共用 `--color-*` 命名空间）、radius（sm/md/lg/xl）、shadow（实际仅用 glowCyan，glowViolet 一并别名无害）、font（sans/mono）——**全部落在 3.2 枚举的别名清单内，无遗漏 token**。`shadow-glowCyan` 的 camelCase 别名与实际用法一致。

## D4 — 跨仓一致性：N/A
确为 interface 单仓前端构建链升级。无合约 ABI / GLC / EntropyConsumerBase / 接口改动；依赖图 `infrastructure→{Core,ScratchCard}→ABI→interface` 中 interface 是终端消费方，本 change 只动其构建工具链与 CSS 入口。proposal Impact 段亦明确 "contract ABIs / interfaces (no cross-repo impact)"。判 N/A 成立。

## D5 — 不可逆/风险：PASS
- 无资金/链上不可逆风险；唯一风险是全站视觉回归。
- **关键失败模式已被论证并缓解**：design Risks 段显式列出"某 token 被 raw 消费但漏了 `@theme` 别名 → 该 utility 静默不生成（与今天同一失败类）"，缓解为 task 5.1/5.2 的 **CSS 产物 pre/post diff**——确认 (a) 原死类现在生成 `color-mix`，(b) v3 已生成的 utility 无一消失，对任何仍缺失的 utility 回查补别名。这是兜住 D5 的硬证据，验证策略足够。
- 验证面完整：baseline 快照（task 1）+ CSS diff（task 5）+ lint/test:run/build 全绿（task 6.1-6.3）+ 动画/透明度表面人工 spot-check（task 6.4，含 toast ring/40、DrawProgress、Radix Popover `data-[state]` 驱动的 enter/exit、ConnectKit modal、ball 渐变）。
- 回滚策略成立：无 className 改写，单 `git revert`（task 7.2 要求 deps+config+globals 单 squash commit）即可还原，无使用点需逆转。

## D6 — 替代方案：PASS
design 记录两条被否决方案及理由：① `@config "tailwind.config.ts"` 兼容 shim——否决理由"半迁移、仍用不了 `@theme` 变量、遗留陈旧配置文件"（站得住，token 真源本就是 CSS）；② 把 `tokens.css` 改写成 channel 形式 `0 229 255` + `rgb(var(--x)/<alpha-value>)`——否决理由"会打断 156 个 raw 消费方与 ConnectKit，它们期待 ready-to-use 颜色值而非裸通道"（站得住，正是 D2 桥接方案要保护的面）。理由充分。

## 整体结论
6 维全 PASS（D4 为 N/A，依据充分，不计 FAIL）。整体 **approved**。

设计的两条核心论证（`@theme` 别名指向另一变量仍能生成 `color-mix` 透明度变体、`@utility` 复刻渐变）均标注"empirically confirmed against tailwindcss 4.3.1 + tw-animate-css 1.4.0"，且 Open Questions 为 None——把高风险点前移到设计前的探针验证，是这份方案的强项。双层桥接对 156 raw 消费方 + ConnectKit 的保护、3.2 别名清单对全量 token utility 的覆盖、CSS-diff 对"漏别名→静默不生成"失败模式的兜底，均经本 reviewer 独立 grep 核验通过。

### 非阻塞备注（实现期留意，不影响 approve）
- `tailwind-merge`（项目内 `cn()` helper 广泛使用，~数十文件）与 `class-variance-authority` 的 v4 兼容性未在 proposal 提及。实测项目已装 `tailwind-merge@^3.6.0`（3.x 系正是对齐 Tailwind v4 的版本，2.x 才是 v3 系），故已 v4-ready、非阻塞；建议在 task 6.2/6.3 验证时顺带确认 `cn()` 合并行为无回归。

---

## Code Review (2026-06-27, post-implementation)

**Verdict: Ready to merge — Yes.** Independent senior code-review subagent reviewed the working-tree diff. No Critical, no Important issues.

### Confirmed correct
- Core bug fixed in built CSS (`color-mix` opacity on token classes).
- Two-layer token bridge complete — every utility-referenced token has a `@theme` alias (cross-checked against `src/` grep); `tokens.css` byte-for-byte unchanged; ConnectKit `ckCustomTheme` resolves.
- `--font-mono`→`--font-mono-src` indirection sound; Geist-sans-never-applied is pre-existing & faithfully reproduced (out of scope).
- v4 default-change footguns checked concretely: ring (all explicit `ring-N` + `ring-<color>`), radius (reproduced), divide/space, preflight — none regress.

### Fixed during review
- **Minor**: `mint-card/page.js:325` used dead class `border-border` + bare `border`, whose color fell to the v4 preflight default (`currentColor`) vs v3 (gray-200). Changed to `border-border-subtle` (the intended token) — closes the only real cosmetic shift, makes zero-regression literally true.

### Left as-is (judgment)
- `shadow-glowViolet` unused `@theme` alias — kept for symmetry, harmless.
- Geist sans wiring inert — pre-existing, out of scope (Non-Goals).

### Build note (not a regression)
A flaky `collectBuildTraces` ENOENT (`.next/server/app/_not-found/page.js.nft.json`) appeared once intermittently; 3 consecutive fresh v4 builds + fresh v3 build all exit 0. Known Next 14 build-trace race, unrelated to this change.
