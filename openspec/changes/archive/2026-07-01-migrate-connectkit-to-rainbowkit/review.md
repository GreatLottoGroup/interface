# 方案 Review — migrate-connectkit-to-rainbowkit

status: approved
date: 2026-06-30
reviewer: 独立方案 reviewer（非作者）
verdict: **approved**（6 维全 PASS / N/A，无 FAIL；附 3 条非阻塞 nit）

---

## 6 维小结表

| 维度 | 结论 | 证据 |
|---|---|---|
| D1 Scope 单一 | **PASS** | 全部改动收敛于「connectkit→rainbowkit 钱包库替换」一件事。盘点足迹仅 3 文件 5 符号（layout.js / connectKitButtonCustom.js / transactionBar.js）+ write.js 加一行 recent-tx 登记，无掺入 wagmi 升级、合约、业务逻辑。Non-Goals 明确排除 wagmi 3.x 升级。 |
| D2 Breaking 标注 | **PASS** | 三处 BREAKING 均如实标注且与代码对得上（详见下）。spec delta 全 ADDED 恰当——本仓 `openspec/specs/` 无现存 `wallet-connection-ui` capability，此为新建契约，无既有 REQUIREMENT 被改。破坏面（env var / e2e helper / 单测）均已识别并有处置。 |
| D3 决策覆盖 tasks | **PASS** | D1→2.2 / D2→2.3+6.6 / D3→2.4 / D4→3.x / D5→2.7+3.1 / D6→4.x / D7→5.x / D8→2.5。逐条双向覆盖，无孤儿 task、无未落地决策。 |
| D4 跨仓一致性 | **N/A（已确认无打穿）** | 纯前端钱包库替换。wagmi/viem/react-query 版本不动（task 1.3 显式校验）；20+ 文件的 `useAccount`/`useChainId`/`useConfig`/`writeContract` 全不动；不触任何 ABI / 合约接口 / 后端契约。`writeContract` 唯一调用点 write.js:72 不改。 |
| D5 不可逆/资金风险 | **PASS** | 表现层改动，`git revert` 单分支可完全回退，无资金/数据迁移路径。两个被点名的软风险（recent-tx 误导、本地 wss 报错兜底）均已正面论证 + 留退路（见下）。 |
| D6 替代方案 | **PASS** | D1/D2/D3/D4 均记被否决方案 + 理由；D2 额外保留两条 fallback config 作退路；Open Questions 记录 cyan 辉光与深合并工具二选一。 |

**任一 FAIL → needs-revision；本次无 FAIL，整体 approved。**

---

## 重点事实复核（4 项，全部实测）

### ✅ 事实 1：i18n locale 映射 — **证实，且发现旧代码一处 bug 被本次顺带修正**
- 本站真实 locale 读自 `src/app/hooks/i18nLocale.js:6-14` 的 `locales` 表 = `en / fr / es / pt / ja / zh-CN / zh-HK`，**与提案声称的 7 个完全一致**。
- RainbowKit 2.2.11 `Locale` 联合类型实测自已发布包（`unpkg.com/@rainbow-me/rainbowkit@2.2.11/dist/locales/index.d.ts`，curl 取，非记忆）：
  `'ar'|'ar-AR'|'de'|'de-DE'|'en'|'en-US'|'es'|'es-419'|'fr'|'fr-FR'|'hi'|'hi-IN'|'id'|'id-ID'|'ja'|'ja-JP'|'ko'|'ko-KR'|'ms'|'ms-MY'|'pt'|'pt-BR'|'ru'|'ru-RU'|'th'|'th-TH'|'tr'|'tr-TR'|'ua'|'uk-UA'|'vi'|'vi-VN'|'zh'|'zh'|'zh-CN'|'zh-HK'|'zh-TW'|'zh-Hans'|'zh-Hant'`
- 逐 key 核验提案映射表：`en→en-US`✅ `fr→fr-FR`✅ `es→es`✅（**无 `es-ES`，确有 `es` 与 `es-419`，提案改 `es` 正确**）`pt→pt-BR`✅（无裸 `pt-PT`，有 `pt`/`pt-BR`）`ja→ja`✅（`ja`/`ja-JP` 皆有）`zh-CN→zh-CN`✅ `zh-HK→zh-HK`✅。**全部命中合法 Locale。**
- **额外发现（提案未明说但确实修对了）**：旧 `layout.js:103-111` 的 `connectKitLanguage` 把 `'zh-HK': 'zh-CN'`（繁中错误落简中）。本次映射改为 `zh-HK→zh-HK`，是**修了一个旧的语言错配**，应在 What Changes 里点一句（nit-1）。

### ✅ 事实 2：ChainIcon 语义偏移 — **证实，等价论证成立**
- `transactionBar.js:89-90`：`const config = useConfig(); const chainId = config.state.chainId;` —— 传给 `<ChainIcon id={chainId}>`（line 114）的 chainId 来源确为 **wagmi config 的当前链** `config.state.chainId`。
- design D6 把它换成 RainbowKit `ConnectButton.Custom` 的「当前连接链」`chain`。二者同源（都是当前已连接链），**等价论证成立**。且该组件紧挨同源的 `chainName`（line 117，`chains[chainId]`），语义一致，不丢识别。

### ✅ 事实 3：write.js:84 是全站唯一写交易登记点 — **证实，并排加一行安全**
- 全仓 `writeContract(` 生产调用点唯一：`write.js:72`。所有合约写都经 `useWrite()`（消费方 10 个 hook 文件，均走此 hook）。
- `write.js` 内 `setTransaction` 两处：line 84（拿到 hash → 登记 pending，**唯一的「新交易入账」点**）、line 106（receipt 回来 → 更新终态）。`transactions.js:92` 是 hook 内部 `checkTransactions` 重查回写，非新交易入账。
- 故在 line 84 `if(tx){...}` 块内、`setTransaction(...)` 旁并排 `addRecentTransaction({hash:tx, description:req.functionName})` **安全且位置正确**；D7「不在 confirmed 后再调 RainbowKit」与 RainbowKit 内部自动监听 receipt 的事实一致，line 106 保持原样无冲突。

### ✅ 事实 4：blo 全站仅 layout.js 使用 — **证实**
- `grep -rn "from 'blo'|blo("` src/ 命中且仅命中 `layout.js:12`（import）与 `layout.js:96`（`MyAvatar` 内 `blo(address)`）。`connectKitButtonCustom.js` 用的是 connectkit 的 `Avatar`，不直接引 `blo`。删头像后 `blo` 无残留，安全移除依赖。（注：design D5 写「`blo` 全站仅 layout.js **两处**」，精确说是「一个文件两行」，措辞无误。）

---

## 非阻塞 nits（不影响 approved，实施期顺手处理）

- **nit-1（建议补一句）**：旧 `connectKitLanguage` 的 `zh-HK→zh-CN`（繁中误落简中）本次被修为 `zh-HK→zh-HK`。这是一个真实的旧 bug 修复，建议在 proposal 的 i18n 条目或 D8 里点明「顺带修正繁中错配」，避免 review 者误读为无意义变更。
- **nit-2（env 文档已覆盖但 .env.example 待改）**：task 7.2 已列「更新 `.env.example`：projectId 始终必填、废弃 `NEXT_PUBLIC_ENABLE_WALLETCONNECT`」。现状 `.env.example:11-14` 仍把 projectId 标注为「仅当 ENABLE_WALLETCONNECT=true 时生效」且默认 `false` —— 这正是 D2 BREAKING 的落点，确认 task 7.2 必须执行（否则本地拿到空 projectId 会让 RainbowKit `getDefaultConfig` 报错，因 `projectId` 必填）。建议把「`.env.example` 同步」从 7.2 收尾上移为实施硬性步骤，否则本地起不来。
- **nit-3（D5 兜底已足够，记录确认）**：统一真实 projectId 后本地注册 WC connector 的 wss 兜底——D2 退路（`wallets` 剔除 WC / 按 env 两套 config）+ task 6.6 验收门已构成充分兜底。recent-tx 与 transactionBar 双轨可能令用户对同一笔交易看到两处记录：D7 已论证两套独立各自正确推进、description 同源 functionName，R4 留「文案区分入口」退路，判定为低风险可接受，不构成资金/状态误判（两套都只读 receipt，不影响链上）。

---

## 整体结论

**approved。** 提案如实反映原始方案文档（`doc/rainbowkit-migration-plan.md`）与现状代码，4 项重点事实全部实测证实、零偏差（locale 映射甚至顺带修了旧繁中错配）。Scope 单一、BREAKING 标注到位、spec delta 用 ADDED 恰当、决策与 tasks 双向覆盖、无跨仓打穿、回退路径清晰。仅 3 条非阻塞 nit（最该落实的是 nit-2：`.env.example` 同步必须随实施完成，否则本地因 `projectId` 必填而起不来）。可进入实施。
