# E2E 测试审查与完善方案（v2）

> 目的：把现有 13 个 Playwright E2E 用例**详细归档**，审查缺口、**补充用例**，重点强化**金额校验**（把"只断言变多了"升级为"精确到 wei 的前后差值"），并覆盖**多币种（GLC/USDC）× 多授权方式（approve/permit）**、**中奖/未中奖**、**多仓位**、以及刮刮卡/彩票的**收益提取/暂停/停止/退出**全生命周期。
>
> 本文是 [v1 计划] 的修订版，已并入维护者提出的 13 项修改要求（见下方"变更映射"）。**本轮只改本 md，经确认后再动 e2e 代码。**
>
> 阅读顺序：**变更映射** → Part A（基础设施 + 金额语义总表 + 付款矩阵机制 + 中奖可复现机制，全篇最重要）→ Part B 现有用例归档 → Part C 审查缺口（含解决状态）→ Part D 逐条强化/新增用例（含可落地断言）→ 附录（锁定决策 + helper 清单）。
>
> 关联：[doc/e2e-core-flows-plan.md](../doc/e2e-core-flows-plan.md)（最初两条核心流程方案）。

---

## 变更映射（维护者 13 项要求 → 本文落点）

| # | 要求 | 落点 |
|---|---|---|
| 1 | A.2 不预授权两个 PrizePool，付款时再 approve | [A.2](#a2-账户--合约--资金修订) + [A.6 付款矩阵](#a6-付款方式矩阵机制关键) |
| 2 | 提供 USDC 以测 USDC 付款 | [A.2](#a2-账户--合约--资金修订) **fork Arbitrum@480348820 + anvil_setStorageAt 覆写余额**（真 USDC，非 mock） |
| 1/2 | 补缺失的 permit 支付 UI（复选框） | [Part E](#part-e--前置-ui-工作本轮先落地的-app-代码) |
| 3 | 新增用例：验证 mine 页余额显示为整数枚（非 wei） | [D.0.a 用例 M0](#d0-新增基础设施用例) |
| 4 | 02 彩票买用 4 种付款方式；新增"单独开奖"用例，验证中奖/未中奖 | [D.2](#d2-强化-02--买彩票不开奖--4-付款矩阵--分润精确) + [D.3b 新增](#d3b-新增--彩票单独开奖draw-held-中奖未中奖) |
| 5 | 03 验证中奖/未中奖；多买号码提概率，未中就再开；验证合约池+仓位池付款与中奖人金额（含**页面展示金额**） | [D.3](#d3-强化-03--买彩票立即开奖--中奖未中奖--全账本精确) + [A.7 可复现机制](#a7-中奖未中奖可复现机制关键) |
| 6 | 05 加投资人退出（redeem），验证各方精确金额 | [D.5](#d5-强化-05--领分润--新增投资人退出redeem) |
| 7 | 00 开仓 4 种付款方式 | [D.1](#d1-强化-00--多仓位--4-付款矩阵--开仓金额精确) |
| 8 | 06 铸卡 4 种付款方式；铸后 manage-cards + **buy-card** 均可见 | [D.6](#d6-强化-06--铸卡--4-付款矩阵--buy-card-可见--奖池精确) |
| 9 | 07 买卡 4 种付款方式；买后 my-cards 可见 | [D.7](#d7-强化-07--买卡--4-付款矩阵--my-cards-可见--分润精确) |
| 10 | 08 验证中奖/未中奖；提升中奖面，未中继续开，中奖后验证各方金额（含**页面金额**） | [D.8](#d8-强化-08--开已持卡--中奖未中奖--各方金额精确) |
| 11 | 09 同样验证中奖/未中奖（参照 10） | [D.9](#d9-强化-09--建卡买开--中奖未中奖--全额清算) |
| 12 | 新增：刮刮卡提取收益 / 暂停 / 停止 / 退出 | [D.12 新增](#d12-新增--刮刮卡生命周期提收益--暂停--停止--退出) |
| 13 | checklist 全确认；仓位验证多仓 | [附录·锁定决策](#附录--锁定决策已确认) + [D.1 多仓](#d1-强化-00--多仓位--4-付款矩阵--开仓金额精确) |
| — | 修复 v1 全部红/黄灯 + Part C/D 所有问题 | Part C（标 ✅ 已解决）+ Part D 全面精确断言 |

---

## 实现状态（已落地 · full `pnpm e2e` 全绿 25/25）

> 第三轮补齐 D.14 全部三项：
> - **retryRequest** → [16-retry-recovery.spec.js](16-retry-recovery.spec.js)：用 `MockEntropy.markCallbackFailed` 模拟回调失败（→ UI 'recoverable' + 合约允许重试，**无需时钟 mock**），经 UI "Re-draw" 重试，reveal 新 seq → 开奖完成。
> - **claimDebt** → [00-c-lottery-debt.spec.js](00-c-lottery-debt.spec.js)：fresh 态（跑在 00 开仓之前）用 viem 造 2-front 中奖票（奖>池）→ 记 debt → 补池 → **UI claimDebt** 精确付清。
> - **claimPayout** → [17-scratch-payout-wiring.spec.js](17-scratch-payout-wiring.spec.js)：GLC 无 transfer hook/blacklist → payBonus soft-fail **不可经正常流程触发**（soft-fail 分支由 PrizePool Foundry 单测覆盖）；E2E 验证 happy path（中奖直付、pendingPayout 恒 0）+ claim UI 空态 wiring，并注明不可触发原因。
>
> 第二轮：03b（彩票单独开奖，viem 确定性 win/no-win）、D.13 边界、D.14 非 owner 守卫、buy-card 未售卡展示（合约 create-time 全局枚举 + `getCardOverviewsByStatus` → 06 "铸后即可见"）。fork 冷启动偶发慢 → `startAnvil` 3 次重试。
>
> **全部 25 用例绿**；D.14 三项均已落地（claimPayout 以 wiring+文档形式，因其 soft-fail 对 GLC 本质不可触发）。

### 第一轮实现状态（保留）

> 方案已实现并跑通。以下为落地结果，供对照方案验收。

### 已完成的 app 代码（Part E + 实现期发现的真实 bug 修复）
| 文件 | 改动 |
|---|---|
| `components/permitToggle.jsx` | 新增共享"使用 permit"复选框（复用 7 语言 `usePermit`） |
| `scratchcard/mint-card`·`scratchcard/card`·`open-position/deposit` | 接入 permit 开关；deposit 接线 `investmentDepositWithSign` |
| `components/coinPicker.js` | 加 `data-testid="coin-picker"`（稳定选择器） |
| `scratchcard/my-tickets/page.js` | **修 live 展示 bug**：奖票 bonus 整数枚→整数枚格式化（原按 wei 显示尘埃） |
| `lottery/buy-ticket/components/issue.js` | **修真实 bug**：permit 路径签名值传整数枚→wei（原 `ERC2612InvalidSigner`） |
| `lottery/buy-ticket/components/payCoin.js` | **修真实 bug**：`usePayCoin` approve spender 可注入；scratch 用 `getScratchCardApproveSpender`（原 approve 打错奖池 → `ERC20InsufficientAllowance`） |
| `hooks/contracts/PrizePool.js` | 修 `investmentDepositWithSign` 签名值用 wei；deposit approve spender 按币种分（USDC→GLC 合约） |

**3 个真实合约/前端 bug 由本次 e2e 发现并修复**（都因"旧预授权 + scratch 默认 permit"而长期隐藏，去预授权 + 测 approve/permit 双路径后暴露）：① 彩票 permit 传整数枚 ② scratch approve 打错奖池 ③ my-tickets 奖额按 wei 显示成尘埃。合约侧 `payBonus` 尘埃 bug 已确认**早已修复**（回归网转绿）。

### 已完成的 e2e 骨架（Part A/D.0）
fork Arbitrum@480348820（真 USDC，`anvil_setStorageAt` 铸币，槽 9）+ 清 EIP-7702 委托码（否则 ERC721 `_safeMint` revert）+ 双账户（#0 owner / #1 独立买家）+ 去预授权 + helpers（onchain 精确读 / pay 矩阵 / seed 镜像已用余额差法替代）。

### 用例落地（15 文件 / 17 test，全绿）
| 用例 | 覆盖 | 状态 |
|---|---|---|
| 00-balance-display (M0) | mine 页 GLC/USDC 整数枚展示（#3） | ✅ |
| 00-lottery-position | 多仓 + 4 付款矩阵 + principal/cap/扣款精确（#7#13） | ✅ |
| 02-lottery-buy-no-draw | 4 付款矩阵 + channel/vault 精确 + 投资人守恒 + 独立买家（#4） | ✅ |
| 03-lottery-buy-and-draw | 中奖/未中奖 + winner==池减少 + 整枚 GLC（#5） | ✅ |
| 04 / 05 | 渠道提现 1:1 精确 / 领分润 + 退出 redeem 精确（#6） | ✅ |
| 06-scratch-mint | 4 付款矩阵 + 奖池 9e18 精确 + card.price 整枚（#8） | ✅ |
| 07-scratch-buy-no-draw | 4 付款矩阵 + 分润精确 + my-cards/buy-card 可见（#9） | ✅ |
| 08-scratch-draw-held | 开奖中奖 + 整枚派奖（尘埃守卫）+ 展示无尘埃（#10） | ✅ |
| 09-scratch-buy-and-draw | 中奖(9/10 净-1)/未中奖(1/10) 精确（#11） | ✅ |
| 11-vault / 13-scratch-lifecycle | 赎回精确（wei 主战场）/ 暂停→停止退池精确（#12） | ✅ |

### 第二轮已补齐 ✅
- **03b** 彩票"单独开奖"(`requestDraw` held ticket)：中奖/未中奖，精确金额 → [03b-lottery-draw-held.spec.js](03b-lottery-draw-held.spec.js)。
- **D.13** 前端边界（price 0/空、小数 strip、qty 空、vault 超额/0）→ [14-validation-boundaries.spec.js](14-validation-boundaries.spec.js)（+ 既有 10 的 awards 边界）。
- **D.14 非 owner 守卫** → [15-access-guard.spec.js](15-access-guard.spec.js)。
- **#8 buy-card 展示未售卡** ✅：合约已加 create-time 全局登记 + `getCardOverviewsByStatus`，interface 已切换 → **06 恢复"铸后即可见"断言**（不再依赖购买）。

### 第三轮已补齐 ✅（D.14 全部）
- **retryRequest** → [16-retry-recovery.spec.js](16-retry-recovery.spec.js)（`markCallbackFailed` → UI Re-draw → reveal 新 seq）。
- **claimDebt** → [00-c-lottery-debt.spec.js](00-c-lottery-debt.spec.js)（viem 造 debt → UI 领取，精确）。
- **claimPayout** → [17-scratch-payout-wiring.spec.js](17-scratch-payout-wiring.spec.js)（GLC soft-fail 不可触发 → happy path + 空态 wiring + 文档）。

### 第四轮已补齐 ✅（未连接钱包购买页）
- **未连接可浏览购买页 + 支付区换连接按钮** → [21-disconnected-buy-pages.spec.js](21-disconnected-buy-pages.spec.js)：新 [fixtures/disconnected.js](fixtures/disconnected.js)（不注入钱包、pin 链 31337 + 地址覆盖）；断言彩票 `buy-ticket` 与刮刮卡 `buy-card`→`card` 详情在未连接下**照常打开**、支付区（coin-picker / Buy&Draw / Pay with）**不渲染**、代之以「Connect Wallet」CTA + 提示文案；并含 **hydration 回归守卫**（无 "Hydration failed" pageerror，护住 mounted 门控修复）。

### 仅剩（极小，非核心）
- **manual reveal**（PendingDrawList onReveal，gas-only）——与 retry 同界面、同 recoverable 态；未单列用例。

---

## 审查记录（v2 review pass · 已修正）

对方案做了一轮对照合约的批判性 review，发现并**已修正**以下问题（均已回写进对应小节）：

| ID | 问题 | 严重度 | 修正 |
|---|---|---|---|
| R1 | D.9 若 creator==buyer==同账户，中奖净变含 creator 90% 回流，`w0-1·E18` 不成立（实为 `+8·E18`） | 高（断言会错） | D.9 强制 **buyer=acct2 独立账户**、creator=owner |
| R2 | D.3 派奖来源分解断言未核实 | 中 | 回读 `_pay`+确认 `getContractPool/getTotalPoolRemaining` 返回原始字段 → 断言**在池充足时成立**，加 debt 分支 |
| R3 | 断言"USDC+permit 域无需改"过于武断（fork 后 chainid 变） | 中（可能阻塞该格） | 改为"极可能可用 + impl 时实测 + 回退 xfail" |
| R8 | D.2 投资人 680‰ 写成"仓位独吞/按 poolRemaining 分"——实为**按 principal 分给仓位+contractPool** | 中（断言会错） | A.4 补细则 + D.2 改"首个 buy(cp=0)全落仓位"或"仓位增+cp 增守恒 6.8e17" |
| R5 | 疑虑：`CoinList.USDC.address` 是否随 fork 接线 | —（核实通过） | 已确认 [address.js](../src/app/launch/hooks/address.js) 用 `payToken[name]` 填 address，fixtures 注入即生效 |
| R2b | 疑虑：投资人分摊/派奖是否丢 floor dust | —（核实通过） | dust 归 contractPool（不丢币）；100k/50k/20k 恰整除无 dust |

其余（M0 断言宜定位具体行而非松散正则、fork 使离线/CI 需 RPC、round 越界 uint8 极端情形）为实现期细节，已在对应处标注，不影响方案成立。**结论：修正后方案可进入实现阶段。**

---

## Part A · 测试基础设施与金额语义

### A.1 运行模型

| 维度 | 事实 | 来源 |
|---|---|---|
| 引擎 | Playwright（chromium）；`fullyParallel:false, workers:1`（串行）；`retries:0` | [playwright.config.js](../playwright.config.js) |
| 链 | 单条 anvil `:8545` chainId 31337，共享一条链、用例间有状态依赖 | [setup/chain.js](setup/chain.js) |
| 部署 | 三仓 Ignition 部署→dump 快照 `state/anvil-state.json` + `state/addresses.json`；fingerprint 命中秒加载，未命中重部署 | [setup/deploy.js](setup/deploy.js) / [setup/global-setup.js](setup/global-setup.js) |
| 钱包 | 注入式 EIP-1193/6963 provider，转发 RPC 给解锁的 anvil 账户；无真实 MetaMask | [fixtures/wallet.js](fixtures/wallet.js) |
| 开奖 | `MockEntropy.mockReveal(a, seq, randomNumber)` 手动触发 Pyth 回调；**randomNumber 由测试完全控制**（见 A.7） | [helpers/mockReveal.js](helpers/mockReveal.js) |
| 链上断言 | 经 viem 直接 `readContract`（精确、无竞态、十进制安全） | [helpers/onchain.js](helpers/onchain.js) |
| 页面断言 | 部分金额需**同时校验页面展示文本**（要求 #5/#10）——见 [A.8](#a8-页面金额展示断言机制) | — |

### A.2 账户 / 合约 / 资金（修订）

**账户（新增第二账户以隔离多角色，解决 C.4）**
- `TEST_ACCOUNT`（anvil #0 = `0xf39F…2266`，pk `0xac09…`）= 部署者/owner/发行人/渠道 owner/投资人。
- **新增 `TEST_ACCOUNT_2`（anvil #1 = `0x7099…79C8`，pk `0x59c6…690d`）= 独立买家**。买家付款/持卡/中奖与 owner 的分润收款分离，余额断言才能干净隔离。fixtures 需支持"切账户"（见 D.0）。
- 两账户 anvil 原生各有 10000 ETH（付 gas + entropy fee）。

**币种（修订 #1 #2）**
- **不再预授权**：删除 deploy.js 里对 core/scratch 两个 PrizePool 的 `approve(maxUint256)` 循环。授权改在**每个付款流程内按需 approve/permit** —— 这是让 E2E 真正覆盖 approve/permit 路径的前提（否则 allowance 恒为 max，payExecute 永远走 direct 分支，permit/approve 代码零覆盖）。
- **提供本地 USDC（真实合约，经 fork Arbitrum 主网）**——放弃 MockUSDC，改用与生产一致的真实 USDC（真 proxy / 真 6 decimals / 真 blacklist / 真 EIP-2612 permit），杜绝 mock 与真币的行为差异：
  1. **fork**：`chain.js` 的 `startAnvil` 改为 `anvil --fork-url $ARB_RPC --fork-block-number 480348820 --chain-id 31337 --silent`。`$ARB_RPC` 走 `.env` 的 `ALCHEMY_API_KEY`（Arbitrum RPC）。**保留 `--chain-id 31337`**（前端地址簿 + 注入钱包都认 31337），只借 fork 把真实 USDC 的存储原样加载进来。
  2. **USDC 地址** = 本地启动参数白名单里的 `0xaf88d065e77c8cC2239327C5EDb3A432268e5831`（Arbitrum 原生 USDC）。GLC(`GreatLottoCoinTest`) 仍以 `supportedTokens=[0xaf88…5831]` 部署（localhost.json 已如此）；fork 后该地址是真 USDC → `checkToken` 通过、`GLC.mint(USDC,…)` 可拉真 USDC。**无需 MockUSDC / infraLocal 模块**。
  3. **铸 USDC（方式 B：直接覆写余额槽，不找 whale）**：前端连的是**独立 anvil 节点**，forge-std 的 `deal` 够不着（cheatcode 只作用于 forge 自身 EVM、不发真实 tx）；须用 RPC `anvil_setStorageAt(USDC, slot, value)`。USDC 是 proxy，余额在 `balanceAndBlacklistStates` mapping（FiatTokenV2_2，**槽位 9**，低 255 位为余额、最高位为 blacklist）：`slot = keccak256(abi.encode(holder, 9n))`，`value = amount`（blacklist 位 0）。给两账户各写 USDC `10_000_000·E6`；GLC 仍用 `mintFor` `10_000_000·E18`。
  4. **健壮性（用户点名的 proxy 踩坑）**：新增 helper `dealUsdc(holder, amount)`——先按槽 9 写入并 `balanceOf(holder)` 校验；不符则在 `slot 0..20` 内自动探测正确 balance 槽（写→读→比对）后写回。把"槽位算错"变成自愈而非静默 0 余额。
  5. **addresses.json**：`payToken.USDC = 0xaf88…5831`（fixtures `window.__E2E_ADDRESSES__.payToken` 覆盖 → 前端 `CoinList.USDC.address` 解析，`ScratchCardPayCoins=['USDC','GLC']` 才真的可用 USDC）。
  6. **快照交互**：fork 模式下 `anvil_dumpState/loadState` 的快照必须在**同样带 fork 参数**的 anvil 上加载（否则真 USDC 不在）。方案：把 `fork-url/block` 纳入 fingerprint，且 `global-setup` 的"快照命中"快路径也以 fork 参数 `startAnvil` 后再 `loadState`；或 fork 模式先禁用快照快路径、每次重部署（先求正确、后优化）。
- 说明：USDC 付款时 **GLC 合约**作 spender（`GLC.mint(USDC, amount, payer)` 从 payer 拉真 USDC）；GLC 付款时对应 **PrizePool** 作 spender。二者不同（[address.js:65](../src/app/launch/hooks/address.js#L65)），付款矩阵专门校验这条分叉。USDC 的 EIP-2612 permit：[permit.js](../src/app/launch/hooks/permit.js) 按 token **动态读** name/version/nonce，域 = 这些 + `chainId(31337)` + verifyingContract。真 USDC 是 FiatTokenV2_2、**域分隔符随 `block.chainid` 动态计算**（fork 后 = 31337），故极可能与 app 签名匹配 → USDC+permit 可用。⚠️ **R3（审查）**：Circle 具体版本/缓存行为需 **impl 时实测一笔 USDC+permit**；若该实现缓存了部署链(42161)域分隔符导致 permit revert，回退：该组合标 `test.fixme`/xfail 或仅覆盖 USDC+approve（不阻塞其余三格矩阵）。

### A.3 用例依赖链（串行顺序）

```
[基础] M0 balance-display(GLC+USDC 显示校验, 依赖 A.2 铸币)
00 多仓位(2~3 仓, 4 付款方式)  ─┐
01 register-channel            ─┼─► 02 lottery-buy(4 付款×不开, via chn)  ──► 04 channel-withdraw
                               │        (累积 channel/vault/多仓分润)          05 position-claim + redeem 退出
03 lottery-buy&draw(中奖/未中奖) ┘        03b lottery-draw-held(中奖/未中奖)
06 scratch-mint(4 付款, 高中奖面) ──► 07 scratch-buy(4 付款) ──► 08 scratch-draw-held(中奖/未中奖)
09 scratch mint+buy&draw(中奖/未中奖, 自足)
10 scratch validation(纯前端)
12(旧) tx-bar pending/success
[生命周期] SC-LC scratch 提收益/暂停/停止/退出
11 vault redeem+deposit(最后, 扰动 vault)
```

### A.4 金额语义总表 —— 全篇最重要的参照物

**两种计价口径**（混用即 bug）：
- **整数枚（whole token）**：`ScratchCard.price/awards`、`GreatLotto` ticket `amount`、`PrizePool.investmentDeposit.amount`、`mintCoinBase` 的输入 —— 合约/UI 经 `getAmount(x)=x·10^decimals` 放大。误传 wei → 二次放大 → `ERC20InsufficientBalance` revert。
- **wei（已放大）**：ERC20 `approve/balanceOf`、`SalesVault` 的 ERC4626 `deposit/redeem`、所有链上账本读数（`_prizePool`、position.principal、channel accrued、prize 派奖 `PRIZE_LEVEL_BASE=1e18`…）。

> **用户核心关切的 bug 类**："输入 100 却按 wei 传 → 实际是极小数"。对"只断言 `>0`/`增减`/`>=`"完全隐身（存 100 wei 也让余额增加）。**唯一防线：断言精确到 `人类输入 × 10^decimals` 的前后差值。**

**精确期望值**（`E18=10n**18n`，`E6=10n**6n`；GLC=18，USDC=6）。**USDC 付款时链上池/分润仍以 GLC 计价（`amountByCoin=amount·E18`），只有买家侧扣的是 USDC `amount·E6`**：

| # | 流程 | 人类输入 | 合约实参（口径） | 精确链上效果（wei） |
|---|---|---|---|---|
| 00 | 开仓 | principal=`P` | `investmentDeposit(amount=P` 整数枚`)` | `principal=poolRemaining=P·E18`；`benefitCap=P·E18·1300/1000`；付 GLC `-P·E18` **或** 付 USDC `-P·E6` |
| 06/09 | 铸卡 | price=`1`, qty=`Q`, tier`[prize=X,count=N]`(N<Q) | `issueScratchCard(price=1, awards=[[X,N]]` 整数枚`)` | `_prizePool=getAmount(X·N)=X·N·E18`；creator 付 GLC `-X·N·E18` 或 USDC `-X·N·E6`；`card.price=1`(整数枚存储) |
| 07 | 买卡(不开) | qty=`q`（price=1） | `buyScratchCard(quantity=q)`, `totalAmount=q` 整数枚 | `amountByCoin=q·E18`；channel `+q·E18·50/1000`；SalesVault `+q·E18·50/1000`；creator net `+q·E18·900/1000`；买家付 GLC `-q·E18` 或 USDC `-q·E6`；持卡 `+q` |
| 02 | 买彩票(不开) | `g` 组合, multiple=`m` | `issueTicket`, `amount=totalCount·PricePerCount` 整数枚 | `amountByCoin=amount·E18`；investor(680‰)、channel(50‰)、SalesVault(50‰)、contractPool(220‰) 按比例；买家付 GLC `-amount·E18` 或 USDC `-amount·E6` |
| 03/03b | 开奖派奖 | — | 回调 `fulfillDraw` | 中奖 → winner GLC `+ prizeTier·E18`（见 A.7 奖级表）；派奖来源：position `poolRemaining` + `contractPool`（不足记 debt） |
| 05 | 领分润/退出 | — | `claimBenefit(id)` / `investmentRedeem(id)` | claim：`accrued→0`, GLC `+acc0`；redeem：GLC `+poolRemaining0`, `alive→false`, NFT burn |
| 11 | 赎回/存 | shares=`s` / assets=`a` | `redeem(s·E18)` / `deposit(a·E18)` | `shares -= s·E18`；收 assets=`previewRedeem(s·E18)` |
| 04 | 提渠道 | — | `withdraw()` | `pending→0`, `withdrawn+=pending0`, GLC `+pending0` |
| M0 | 余额显示 | mint `bGlc` GLC / `bUsdc` USDC | helper 直铸 | mine 页显示 GLC=`bGlc`、USDC=`bUsdc`（**整数枚**，非 wei） |

常量：core `INVESTOR_BENEFIT_RATE=680`、`BENEFIT_CAP_RATE=1300`；channel/sell 各 `50‰`（core+scratch）；奖级表 `PRIZE_LEVEL_BASE=1e18`。

> **投资人档细则（审查回读 core PrizePool 修正）**：ticket 的 680‰ 经 `_accrueInvestorBenefit` 按 **principal 占比** 分给各 alive 仓 **+ contractPool**（分母 `D = Σprincipal + contractPool`，floor 余数归 contractPool）；**仅当 `contractPool==0`（第一笔 buy）时 680‰ 全部落到仓位**。派奖 `_pay` 同样从 `contractPool + 各仓 poolRemaining` 按 share 扣，池不足记 debt。`getContractPool()`/`getTotalPoolRemaining()` 返回原始 `_contractPool`/`_totalPoolRemaining`。D.2/D.3 的断言据此设计（非"仓位独吞 680‰"）。channel/sell 各 50‰ 是简单百分比、无 share 分摊 → 恒精确。

### A.5 helpers/onchain.js 现有读函数

`glcBalance` · `readChannelPending/Accrued/Withdrawn` · `readVaultAssets/TotalSupply/Shares/Value` · `readPositionBenefit`(getAccruedBenefit) · `readPosition`(principal/poolRemaining/benefitCap/alive) · `readCardBalance` · `readTicketsCount` · `waitFor`.

需新增（见 D.0）：`usdcBalance`、`readScratchPrizePool(tokenId)`、`readCard(tokenId)`、`readContractPool`、`readPreviewRedeem`、`readDrawState(tokenId)`/`readTicketPrize`、`drawNumbersFromSeed`(A.7)、精确差值断言 helper、页面文本金额解析 helper（A.8）。

### A.6 付款方式矩阵机制（关键）

4 组合 = `{GLC, USDC} × {approve, permit}`。选路由 `payExecute`（[payCoin.js:50](../src/app/launch/lottery/buy-ticket/components/payCoin.js#L50)）：
- `allowance >= amount` → 直接 `payAction`（direct transfer）
- 否则 `payCoin.isPermit` → `payPermitAction`（WithSign/permit）
- 否则 → `increaseAllowance` 后再 `payAction`（approve 路径）

**驱动方式（无预授权后）：**
- **permit**：`payCoin.isPermit=true`（CoinList 默认 true）+ 无 allowance → 走 permit。lottery 买票页有"use permit"复选框（`canTogglePermit`）默认勾选。
- **approve**：需 `isPermit=false`。lottery 页取消勾选"use permit" → payExecute 走 `increaseAllowance + payAction`。
- **spender 校验**：GLC → approve/permit 目标是对应 PrizePool；USDC → 目标是 GLC 合约地址（[address.js:65](../src/app/launch/hooks/address.js#L65)）。测试各组合时顺带断言授权确实打到正确 spender（读 `allowance(payer, expectedSpender)`）。

> ✅ **决策（用户 #1/#2）：凡缺 permit 支付 UI 的页面，一律补齐**——加一个"使用 permit"复选框让用户选择 approve 还是 permit。没有 UI 入口就先做 UI 入口，再写测试。具体待补页面 + 落地方式见 **[Part E · 前置 UI 工作](#part-e--前置-ui-工作本轮先落地的-app-代码)**。补齐后，四付款矩阵在所有页面都经**真实 UI 复选框**驱动（不再用"预授权代偿"绕过）。
> 现状盘点：`lottery/buy-ticket` 的 `PayCoin` **已有** permit 开关（`canTogglePermit`）；`scratchcard/mint-card`、`scratchcard/card` 用 `CoinPicker` **无开关**（需补）；`open-position` 的 `InvestmentDeposit` 自管 approve、**无 permit**（需补 + 接线 `investmentDepositWithSign`）。

### A.7 中奖/未中奖可复现机制（关键）

因 `mockReveal` 的 `randomNumber` 由测试给定，中奖**完全可复现**，无需靠概率碰运气。

**彩票（03/03b）**——开奖号码由种子确定推导（[DrawUtils.getDrawNumberByEntropy](../../GreatLottoCore/contracts/libraries/DrawUtils.sol#L36)）：6 前区(1-46) + 1 后区(1-16)。奖级表（`[前区命中][后区命中]→整数枚`，`×1e18` 为 wei）：

| 前区命中 | 后区0 | 后区1 |
|---|---|---|
| 0/1 | 0 | 2 |
| 2 | 1 | 5 |
| 3 | 2 | 50 |
| 4 | 50 | 500 |
| 5 | 1000 | 5000 |
| 6 | 50000 | 头奖(888 flag) |

在 JS 中镜像推导（helper `drawNumbersFromSeed`，见 D.0），得到该种子的开奖号后：
- **未中奖用例**：买号码后，选一个使 `getRewardByList(numbers, draw(seed))==0` 的种子（约 78% 概率随手命中；或直接构造与开奖号零交集的票）→ 断言 winner GLC 不变、drawState=Drawn、prize=0。
- **中奖用例（精确金额）**：法一（推荐，可控档位）：**买票用手动选号**匹配某种子开奖号至指定档（如命中后区 → 奖 2；命中 2 前区 → 奖 1），mockReveal 用该种子 → 断言 winner GLC `+ prizeTier·E18` 精确。法二（贴合"多买+重试"原话）：买 Random 多组（提高任一组中奖概率），从链上读回票号，**遍历种子**直到 `getRewardByList>0`，用该种子 mockReveal，断言 winner GLC 增量 == 计算出的 bonus·E18。两法都给出**可断言的确定金额**。
- 若一次没中就再 mockReveal 另一种子/再买（法二循环），有界重试（≤20 次种子）。

**刮刮卡（08/09）**——每次抽 `keccak256(randomNumber,i)` 经 DrawAlgo 加权采样命中某槽。为可断言，卡设**统一奖额**（如 `tier[prize=X, count=N]`，N=Q-1，仅 1 空槽 → 中奖面 (Q-1)/Q）：任一中奖槽都赔 `X·E18`，无需在 JS 复刻加权采样。
- **中奖**：单抽 (Q-1)/Q 概率中；未中就换种子再 mockReveal，直到中 → 断言 winner GLC `+ X·E18`（若买后全开 Q 张则 N 个中奖槽必现，见 09）。
- **未中奖**：1/Q 概率命中空槽；遍历种子直到命中空槽 → 断言 winner GLC 不变、该 ticket bonus=0。

> ✅ **合约派奖侧已修（回读确认）**：`PrizePool.payBonus`（[PrizePool.sol:140](../contracts/PrizePool.sol#L140)）现已 `getAmount(amount)` 把整数枚放大为 wei 再付款；ScratchCard 回调传的 `totalBonus` 是整数枚（`drawOne` 返回卡面整数枚奖额之和），二者对齐 → **winner 实际收到 `prize·E18`（正确，非 dust）**。故 D.8/D.9 的"winner GLC `+X·E18`"链上断言在当前合约上**预期【绿】**（是回归网，非暴露 bug）。这修正了 v1 里"预期红"的说法。
>
> ⚠️ **但发现一个 live 前端展示 bug（正是 #10 要抓的）**：奖票 `bonus` 存的是**整数枚**（`1`），而 my-tickets 用 **wei 格式化器**渲染——[my-tickets/page.js:219,241](../src/app/launch/scratchcard/my-tickets/page.js#L219) `formatAmount(bonus, decimals)` 把 `1` 当 wei → 显示 `0.000000000000000001 GLC`（尘埃），而链上真实派奖是 1 GLC。**D.8/D.9 的"页面展示金额"断言应断言显示 `1`（整数枚），当前预期【红】= 暴露该展示 bug**（修法：my-tickets 改用整数枚格式化器 `fmtWhole`，即先 `×10^decimals` 再 format，与 card 页一致）。

### A.8 页面金额展示断言机制

要求 #5/#10 明确"除了看合约金额，也要看页面展示金额"。做法：
- 读到链上精确 wei 后，用 `formatAmount(wei, decimals)` 算出期望展示串（GLC 18 / USDC 6），在页面对应位置断言可见。
- 关键陷阱：页面必须以**整数枚**展示。若某处误用 wei 或错 decimals（如用 18 格式化 USDC 的 6-dec 值），展示会变成极大/极小数 —— 断言精确串即可抓到。
- 相关展示组件：[coinShow.js](../src/app/launch/components/coinShow.js)（按 `CoinList[name].decimals` 格式化）、card 页 `fmt`(wei)/`fmtWhole`(整数枚) 两个格式化器、mine 页 `BalanceRow`。
- helper：`parseDisplayedAmount(text)` 去掉千分位/币名后转 Number，与期望比对（容忍末位舍入用 `toFixed`）。

---

## Part B · 现有用例逐条归档

> 记录格式：目的 / 前置 / 步骤 / 当前断言 / 金额校验强度（🔴弱 🟡中 🟢强）。**强化方案见 Part D 对应条目。**

### 00 · [lottery-position](00-lottery-position.spec.js) — 开投资仓位
- 目的：开 100k 大仓（保 02/03 分润不触 `benefitCap=principal×130%`），看详情，管理列表可见。
- 前置：无（链首个有状态用例）。
- 步骤：填 `100000`→Open→轮询新 posId→读链→打开详情卡→管理列表按 owner 加载。
- 当前断言：`posId!=null`；`principal>0n`；`alive`；详情 Claim/Redeem 按钮；管理列表 `#posId`。
- 金额校验：🔴 只 `principal>0n`。→ **D.1**（多仓 + 4 付款 + `principal==P·E18` 等精确）。

### 01 · [lottery-channel](01-lottery-channel.spec.js) — 注册渠道
- 目的：注册渠道（幂等），详情 + 管理列表可见。前置：无。当前断言：`chnId>0`；三控件；列表行。金额：N/A。→ 基本保留。

### 02 · [lottery-buy-no-draw](02-lottery-buy-no-draw.spec.js) — 买彩票(不开)+跨面分润
- 目的：`?chn=` 归属渠道买票不开，channel/vault/仓位三路分润累积。前置：00+01。
- 当前断言：`ch1>ch0`、`va1>va0`、`pb1>pb0`（**只方向**）+ 三 UI 存在。
- 金额校验：🔴 只方向。→ **D.2**（4 付款矩阵 + 精确分润 + 独立买家）。

### 03 · [lottery-buy-and-draw](03-lottery-buy-and-draw.spec.js) — 买+立即开奖
- 目的：Issue&Draw→fulfill→my-tickets 显示 drawn。前置：无（自足）。
- 当前断言：`drawn`/`numbers` 文本可见。**无任何链上/金额断言**。
- 金额校验：🔴 无。→ **D.3**（中奖/未中奖 + 合约池/仓位池/winner 精确 + 页面金额）。

### 04 · [lottery-channel-withdraw](04-lottery-channel-withdraw.spec.js) — 渠道提现
- 目的：渠道 owner 提 earnings。前置：02/03 已累积。
- 当前断言：`pend1<pend0`、`withdrawn>wd0`、GLC`>bal0`（只方向）。
- 金额校验：🟡。→ **D.4**（1:1 守恒精确：`pend1==0`、`withdrawn==wd0+pend0`、GLC`==bal0+pend0`）。

### 05 · [lottery-position-claim](05-lottery-position-claim.spec.js) — 投资人领分润
- 目的：仓位领 accrued。前置：02/03 累积。
- 当前断言：`acc1<acc0`、GLC`>bal0`（只方向）。
- 金额校验：🟡。→ **D.5**（精确 `acc1==0`/`GLC==bal0+acc0` + **新增退出 redeem**）。

### 06 · [scratch-mint](06-scratch-mint.spec.js) — 铸刮刮卡
- 目的：铸 qty10 一档中奖(1×9)卡，给 07/08 留库存。前置：无。
- 当前断言：`cardCountOf==before+1`；manage-cards 可见。
- 金额校验：🔴 无金额断言。→ **D.6**（4 付款 + 奖池精确 + **buy-card 也可见** + 高中奖面）。

### 07 · [scratch-buy-no-draw](07-scratch-buy-no-draw.spec.js) — 买卡(不开)+分润
- 目的：`?chn=` 买 3 张不开，channel+vault 增，卡 held/sold。前置：01+06。
- 当前断言：`va1>va0`、`ch1>ch0`（只方向）；`cardBalance>=3`；两 UI。
- 金额校验：🟡（`>=3`）。→ **D.7**（4 付款 + 精确分润 + `cardBalance==held0+3` + my-cards 可见）。

### 08 · [scratch-draw-held](08-scratch-draw-held.spec.js) — 开已持卡
- 目的：my-cards 开卡→my-tickets 出现 drawn。前置：07。
- 当前断言：`tickets1>tickets0`（只方向）；`ticket #`/`winner` 文本。
- 金额校验：🔴。→ **D.8**（中奖/未中奖 + winner 精确金额 + 页面金额）。

### 09 · [scratch-buy-and-draw](09-scratch-buy-and-draw.spec.js) — 建卡+买&开
- 目的：建 qty10 tier[1,9] → Buy&Draw 10 → 9 中奖必现 → Drawn+Bonus。前置：无。
- 当前断言：`drawn`/`bonus:` 文本。**无链上/金额断言**。
- 金额校验：🔴。→ **D.9**（中奖/未中奖 + 全额清算精确 + 页面金额）。

### 10 · [scratch-validation](10-scratch-validation.spec.js) — 铸卡表单校验(纯前端)
- 目的：`sum(counts)<quantity` 边界，按钮禁用/错误/恢复。前置：无（不发链上交易）。金额：N/A。→ 保留，D.13 扩展更多边界。

### 11 · [vault-redeem-deposit](11-vault-redeem-deposit.spec.js) — 金库赎回+再存
- 目的：赎部分份额再存（最后跑）。前置：owner 持份额。
- 当前断言：`sharesAfterRedeem<shares0`、GLC`>=bal0`、(条件)deposit。
- 金额校验：🔴（`>=`/方向，deposit 腿可跳过）。→ **D.11**（精确 `shares0-after==1000·E18`、`GLC==bal0+previewRedeem` + 去掉条件跳过）。

### 12 · [transaction-bar-status](12-transaction-bar-status.spec.js) — 交易栏两相
- 目的：关 automine 钉 pending→断言 pending UI→mine→success。前置：owner。
- 当前断言：两相 UI + 行状态。
- 金额校验：🔴（mint `1`）。**更正 v1 错误**：`mintCoinBase` 确有 `parseAmount`（[mintCoinBase.js:56](../src/app/launch/management/minttestcoin/components/mintCoinBase.js#L56)），输入 `1`=`1·E18`=1 GLC（非 1 wei）。→ 保留 + D.0 M0 顺带覆盖 mint 精确到账。

---

## Part C · 审查缺口（含解决状态）

| 编号 | 缺口 | 解决 |
|---|---|---|
| C.1 | 金额断言普遍"方向/存在"非"精确差值"（用户核心关切） | ✅ Part D 全部升级为精确 `toBe(输入×10^dec)`；含链上+页面双断言 |
| C.2 | 负路径/边界/校验覆盖极低（仅 10 一个） | ✅ 付款矩阵 + qty 边界 + stopCard 守卫 + 库存边界 + 权限，见 D.12/D.13 |
| C.3 | 关键流程零覆盖：retry、claimPayout、position redeem、claimDebt、USDC 路径、scratch stop/pause/withdraw | ✅ USDC(A.2/#2)、position redeem(D.5/#6)、scratch 生命周期(D.12/#12)；retry/claimPayout/claimDebt 列 D.14（P1，本轮补入待办） |
| C.4 | 多角色同账户、单仓分摊不确定、deposit 条件跳过、跨用例耦合、waitFor 静默超时 | ✅ 独立买家账户(A.2)、多仓比例断言(D.1/#13)、去条件跳过(D.11)、waitFor 报错带值(D.0) |
| C.5 | mock 单一种子、随机中奖不可控 | ✅ 种子可控 → 中奖/未中奖可复现(A.7)，08 依赖种子的"至少一个 winner"改为确定断言 |

**并且**（C.1 附）：精确断言是两个已知合约金额 bug 的回归网 ——
- **payBonus 派奖尘埃 bug**（`scratchcard-paybonus-dust-bug`）：D.8/D.9 精确派奖断言在未修合约上预期【红】。
- 全流程 USDC 6-dec 路径若有 decimals 硬编码，付款矩阵会照出。

---

## Part D · 强化 / 新增用例（含可落地断言）

> 约定：`const E18=10n**18n, E6=10n**6n`；差值断言用精确 `toBe`（非 `toBeGreaterThan`）。付款矩阵统一记 `PAYS = [['GLC','approve'],['GLC','permit'],['USDC','approve'],['USDC','permit']]`，用 `test.describe` 参数化或循环。金额校验统一"链上精确 + 页面展示串"双断言。

### D.0 新增基础设施（helpers / fixtures）

**fixtures**：`test` 增加可切换账户能力（注入 provider 的 `account` 可换 `TEST_ACCOUNT_2`）；导出 `asBuyer(page)` 或 `test.use({ account: 2 })`。
**helpers/onchain.js 新增**：
```js
export const usdcBalance = (a) => read(C.payToken?.USDC ?? addresses.payToken.USDC, USDC_ABI, 'balanceOf', [a])
export const readScratchPrizePool = (id) => read(C.ScratchCardContractAddress, SCRATCHCARD_ABI, 'getPrizePool', [id])
export const readCard = (id) => read(C.ScratchCardContractAddress, SCRATCHCARD_ABI, 'getCardOverview', [id]) // {card, prizePool, remainingCards,…}
export const readContractPool = () => read(C.PrizePoolContractAddress, PRIZE_POOL_ABI, 'getContractPool')
export const readTotalPoolRemaining = () => read(C.PrizePoolContractAddress, PRIZE_POOL_ABI, 'getTotalPoolRemaining')
export const readTotalDebt = () => read(C.PrizePoolContractAddress, PRIZE_POOL_ABI, 'getTotalDebt')
export const readPreviewRedeem = (shares) => read(C.SalesVaultContractAddress, SALES_VAULT_ABI, 'previewRedeem', [shares])
export const readTicketPrize = (tokenId) => /* 读 GreatLottoNFT 的 drawState + prizeAmount */ …
```
**helpers/draw.js 新增（A.7 种子镜像）**：
```js
import { keccak256, encodePacked } from 'viem'
export function drawNumbersFromSeed(randomNumber) {
  let seed = randomNumber, front = [], round = 0
  while (front.length < 6) {
    seed = keccak256(encodePacked(['bytes32','uint8'], [seed, round])); round++
    const n = Number(BigInt(seed) % 46n) + 1
    if (!front.includes(n)) front.push(n)
  }
  const back = Number(BigInt(keccak256(encodePacked(['bytes32','string'], [seed,'back']))) % 16n) + 1
  return { front, back }
}
export function prizeTier(frontHits, backHit) { /* A.7 奖级表 → 整数枚 */ }
export function seedForOutcome(numbers, { win }) { /* 遍历 0x01.. 找命中/不命中的种子, ≤20 次 */ }
```
**helpers/pay.js 新增（付款矩阵驱动）**：封装"选币 / 切 permit 开关 / (approve 分支)预授权 / 断言 spender 授权额"。
**waitFor 改进**：超时把实际值写进报错（`throw new Error(\`waitFor timeout: last=\${last}\`)`），修 C.4。

**用例 M0 · balance-display（新增，#3）**——验证 mine 页余额为整数枚：
```js
// 依赖 A.2 已给 TEST_ACCOUNT mint 已知 GLC/USDC
const glcWei = await glcBalance(acct), usdcWei = await usdcBalance(acct)
await page.goto('/launch/mine'); await connectWallet(page)
// 链上→期望展示串（整数枚）
const glcShown = formatAmount(glcWei, 18)     // 如 "10000000"
const usdcShown = formatAmount(usdcWei, 6)    // 如 "10000000"（若误用 18 → "10"→抓到 bug）
await expect(page.getByText(new RegExp(glcShown.replace('.','\\.')))).toBeVisible()
await expect(page.getByText(new RegExp(usdcShown.replace('.','\\.')))).toBeVisible()
// 反向守卫：USDC 展示不得等于 wei 串（formatUnits(usdcWei,18) 会是极小数）
expect(usdcShown).not.toBe(formatAmount(usdcWei, 18))
```

### D.1 强化 00 — 多仓位 + 4 付款矩阵 + 开仓金额精确
（#7 多付款、#13 多仓）
- **多仓**：开 **3 个仓位**，principal 分别 `100000 / 50000 / 20000`，分别用不同付款方式（GLC+approve、GLC+permit、USDC+approve）覆盖矩阵大部；验证 `getPositionsByOwner` 枚举出 ≥3 且 id/principal 配对正确。
- **精确断言**（每仓）：
```js
const P = 100000n
const bal0 = await glcBalance(acct)             // 或 usdcBalance（USDC 付款）
// …开仓（按矩阵驱动付款）…
const pos = await readPosition(posId)
expect(pos.principal).toBe(P * E18)             // ← 非 >0n
expect(pos.poolRemaining).toBe(P * E18)
expect(pos.benefitCap).toBe(P * E18 * 1300n / 1000n)
// GLC 付款：expect(await glcBalance(acct)).toBe(bal0 - P*E18)
// USDC 付款：expect(await usdcBalance(acct)).toBe(bal0Usdc - P*E6)   // ← 6-dec！
// 授权断言：GLC→spender=PrizePool；USDC→spender=GLC 合约
```
- **页面**：详情卡 principal 展示 == `formatAmount(P*E18,18)`。
> 注：`InvestmentDeposit`（[deposit.js](../src/app/launch/lottery/open-position/components/deposit.js)）当前无 permit → 按 **[Part E](#part-e--前置-ui-工作本轮先落地的-app-代码)** 补 permit 复选框并接线 `investmentDepositWithSign`，四付款矩阵在开仓页全覆盖。

### D.2 强化 02 — 买彩票(不开) · 4 付款矩阵 + 分润精确
（#4 多付款）
- **独立买家**（TEST_ACCOUNT_2）买，owner 收分润，隔离余额。
- 每付款组合买 `g` 组合（先固定 `g=1, m=1` → `amount=1` → `amountByCoin=1·E18`）：
```js
const ch0=await readChannelAccrued(chnId), va0=await readVaultAssets()
const buyerGlc0=await glcBalance(buyer)   // 或 usdcBalance
// …买（矩阵驱动）…
expect((await readChannelAccrued(chnId))-ch0).toBe(5n*10n**16n)   // 50‰ of 1E18（简单百分比，恒精确）
expect((await readVaultAssets())-va0).toBe(5n*10n**16n)           // 50‰（恒精确）
// 投资人 680‰（按 principal 分摊 + contractPool，见 A.4 细则）：
//   02 是首个 buy → 先断言前置 cp0==0（readContractPool()）；此时 680‰ 全落仓位。
//   逐仓精确：读各仓 principal 与 D=Σprincipal(+cp0)，expect(仓_i accrued 增).toBe(6.8e17*principal_i/D)
//   （100k/50k/20k 恰整除 → 4e17 / 2e17 / 0.8e17，Σ=6.8e17）
//   稳健兜底（不依赖 cp0==0）：expect((Σ仓 accrued 增) + (readContractPool()增)).toBe(6.8e17)  // 680‰ 守恒
// 买家扣款：GLC expect(-1·E18)；USDC expect(-1·E6)
// spender 授权断言（同 D.1）
```
- **页面**：channel 页 pending earnings、vault 页 total assets 展示串与链上一致。

### D.3 强化 03 — 买彩票+立即开奖 · 中奖/未中奖 + 全账本精确
（#5）
- **未中奖用例**：买 1 票（手动选与目标种子开奖号零交集，或买后遍历种子取 `bonus==0`）→ fulfill →
```js
const buyerGlc0=await glcBalance(buyer)
// …issue&draw + mockReveal(seedLose)…
expect(await glcBalance(buyer)).toBe(buyerGlc0)          // 未中，余额仅少了票价（已在买时扣）
// drawState==Drawn；页面 my-tickets 显示 "0"/未中
```
- **中奖用例（精确）**：为提概率**多买组合**（如 `g` 组、`m` 大）；买后读回票号，`seedForOutcome(numbers,{win:true})` 取中奖种子（未中则换种子/再买，有界循环，#5"再买一遍")；`bonus=Σ prizeTier·E18`：
```js
const cp0=await readContractPool(), pr0=await readTotalPoolRemaining(), d0=await readTotalDebt(), w0=await glcBalance(buyer)
// …mockReveal(seedWin)…
const won = /* 计算 bonus wei（法一：手动选号命中已知档 → prizeTier·E18） */
expect(await glcBalance(buyer)).toBe(w0 + won)            // winner 精确到账（权威断言）
// 派奖来源（审查回读 _pay/_deductByShare + getContractPool/getTotalPoolRemaining 返回原始字段）：
// 池充足（无 shortfall）时，contractPool + Σ仓位 poolRemaining 合计精确减少 == won：
expect((cp0 - await readContractPool()) + (pr0 - await readTotalPoolRemaining())).toBe(won)
// 若池不足记 debt：改断言 (池减少额) + (readTotalDebt()-d0) == won（本用例仓位大、prize 小 → 预期无 debt）
```
- **页面金额**（#5 要求）：my-tickets 该票展示的中奖额 == `formatAmount(won,18)`；NFT 卡面 prizeAmount 同值。

### D.3b 新增 — 彩票"单独开奖"(draw held) · 中奖/未中奖
（#4："单独给卡片进行开奖"）
- 先 `issueTicket`(不开)持票 → 再 `requestDraw(tokenId)` 单独开奖 → mockReveal。
- 复用 D.3 的中奖/未中奖 + 精确金额 + 页面金额断言。验证"买/开分离"路径（`requestDraw`）与 issueAndDraw 语义一致。

### D.4 强化 04 — 渠道提现 1:1 守恒（精确）
```js
const pend0=await readChannelPending(chnId), wd0=await readChannelWithdrawn(chnId), bal0=await glcBalance(acct)
// …withdraw…
expect(await readChannelPending(chnId)).toBe(0n)
expect(await readChannelWithdrawn(chnId)).toBe(wd0 + pend0)
expect(await glcBalance(acct)).toBe(bal0 + pend0)
// 页面 pending earnings 展示归零
```

### D.5 强化 05 — 领分润 + 新增投资人退出(redeem)
（#6）
- **领分润（精确）**：`accrued→0`、`GLC==bal0+acc0`、页面 accrued 展示归零。
- **新增退出**：对一个仓位 `investmentRedeem(id)`：
```js
const pos0=await readPosition(id), bal0=await glcBalance(acct)
// …redeem…
expect(await glcBalance(acct)).toBe(bal0 + pos0.poolRemaining)   // 剩余奖池全额返还
const pos1=await readPosition(id)
expect(pos1.alive).toBe(false)                                    // 仓位关闭
// NFT 已 burn：getPositionsByOwner 不再含该 id；页面卡片消失
// 多仓：退出 1 仓后其余仓 principal/poolRemaining 不受影响（精确不变）
```
- **各方精确**：退出使 `_totalPoolRemaining` 精确减 `poolRemaining`；contractPool 不变。

### D.6 强化 06 — 铸卡 · 4 付款矩阵 + buy-card 可见 + 奖池精确
（#8）
- 为提中奖面（配合 08），卡设 `price=1, qty=10, tier[prize=1,count=9]`（中奖面 9/10）。
- 每付款组合铸一张：
```js
const bal0=await glcBalance(creator)   // 或 usdcBalance
// …issue（矩阵驱动付款）…
const ov=await readCard(tokenId)
expect(ov.prizePool).toBe(9n*E18)                 // getAmount(1×9)
expect(ov.card.price).toBe(1n)                    // 整数枚存储（非 1E18）
expect(ov.card.quantity).toBe(10n)
// GLC: expect(glc).toBe(bal0-9·E18)；USDC: expect(usdc).toBe(bal0Usdc-9·E6)
```
- **可见性**（#8）：manage-cards **且** buy-card 页均出现 `#tokenId`（buy-card 是全局在售列表）。
> scratch mint/card 无 permit 开关 → 按 **[Part E](#part-e--前置-ui-工作本轮先落地的-app-代码)** 补"使用 permit"复选框（默认勾选=permit，取消=approve），四付款矩阵经真实 UI 驱动。

### D.7 强化 07 — 买卡 · 4 付款矩阵 + my-cards 可见 + 分润精确
（#9）
- 独立买家买 `q=3`：
```js
const va0=await readVaultAssets(), ch0=await readChannelAccrued(chnId)
const held0=await readCardBalance(buyer,tokenId), bal0=await glcBalance(buyer) // 或 usdc
// …买（矩阵驱动）…
expect((await readVaultAssets())-va0).toBe(15n*10n**16n)       // 3·E18·50‰
expect((await readChannelAccrued(chnId))-ch0).toBe(15n*10n**16n)
expect(await readCardBalance(buyer,tokenId)).toBe(held0+3n)    // 精确 ==
// GLC: expect(-3·E18)；USDC: expect(-3·E6)
```
- **可见性**（#9）：my-cards 出现 `#tokenId`（且数量 3）。

### D.8 强化 08 — 开已持卡 · 中奖/未中奖 + 各方金额精确
（#10）
- **中奖**：单抽 9/10 概率中；未中换种子再 mockReveal 直到中（A.7）：
```js
const w0=await glcBalance(buyer), pool0=await readScratchPrizePool(tokenId)
// …draw + mockReveal(seedWin)…（seed 使命中中奖槽）
expect(await glcBalance(buyer)).toBe(w0 + 1n*E18)     // prize 1 → 1 GLC（链上派奖已修，预期【绿】）
expect(pool0 - await readScratchPrizePool(tokenId)).toBe(1n*E18)  // 奖池精确扣减
// 页面 my-tickets 该票 bonus 展示应为整数枚 "1"；当前用 wei 格式化器 → 显示 "0.000…001"，
// 此断言【预期红】= 暴露 A.7 的展示 bug（修 my-tickets 用 fmtWhole 后转绿）
await expect(page.getByText(/(^|\s)1(\s|$)/)).toBeVisible()  // 期望 "1 GLC"，非尘埃串
```
- **未中奖**：换种子命中空槽 → `winner GLC 不变`、该 ticket bonus=0、奖池不变、页面显示未中。
- ticket 数：`ticketsCount==tickets0+drawQty`；持卡 `held0-drawQty`（精确）。

### D.9 强化 09 — 建卡+买&开 · 中奖/未中奖 + 全额清算
（#11，参照 #10）
- **⚠️ R1（审查）角色隔离**：**creator=owner 铸卡**（预存奖池 `9·E18`），**buyer=独立账户 acct2 买&开**。必须隔离——否则同账户既是 creator（买卡时拿回 `900‰` 净额回流）又是 buyer，净变会含 creator 回流，`w0 - 1·E18` 不成立（同账户实为 `w0 + 8·E18`）。用 acct2 买时其无 creator 回流，`-10 买 + 9 中奖 = -1` 成立。
- **中奖（必现）**：owner 建 `qty=10 tier[1,9]` → acct2 Buy&Draw 10 → 9 中奖槽全命中：
```js
const w0=await glcBalance(buyer)   // buyer=acct2（≠creator）
// …acct2 buy&draw 10 + fulfill…
expect(await readScratchPrizePool(tokenId)).toBe(0n)   // 9 中奖槽全清 → 奖池归零
// buyer(acct2) 净变 = -10·E18(买) + 9·E18(派奖) = -1·E18（链上派奖已修，预期【绿】）
expect(await glcBalance(buyer)).toBe(w0 - 1n*E18)
// 页面：DrawProgress/my-tickets 的 bonus 展示应为整数枚 "9"；当前 my-tickets wei 格式化器
// 会显示尘埃 → 该"页面金额"断言【预期红】= 暴露展示 bug（同 D.8）
```
- **未中奖**：另建一张中奖面很低的卡（如 `qty=10 tier[1,1]`，仅 1 中奖槽），只抽少量 + 换种子命中空槽 → winner 无派奖、bonus=0。

### D.11 强化 11 — 金库赎回/存 精确（wei 口径主战场）
```js
const REDEEM=1000n, shares0=await readVaultShares(acct), bal0=await glcBalance(acct)
const out=await readPreviewRedeem(REDEEM*E18)
// …redeem 1000…
expect(shares0 - await readVaultShares(acct)).toBe(REDEEM*E18)   // ← 精确 1000·E18，非 <shares0
expect(await glcBalance(acct)).toBe(bal0 + out)
// deposit 腿：不再条件 skip —— 前置确保 vault 有资产（跑全套或先造一笔 buy）；
// 存 N → deposit(N·E18) → shares += convertToShares(N·E18)（精确）
// 页面：my shares / total assets 展示串一致
```
> 这是"输入 1000 却按 wei 传成极小数"最直接的用例：漏 parseAmount → `shares0-after==1000n`（非 `1000·E18`），精确断言立刻抓到。

### D.12 新增 — 刮刮卡生命周期：提收益 / 暂停 / 停止 / 退出
（#12）
- **提收益（已回读合约确认）**：刮刮卡 creator **无独立"提取"动作**——买卡时 `_afterCollectForBuy` 直接 `_transferTo(coin, creator, netAmount)`（[PrizePool.sol:111](../contracts/PrizePool.sol#L111)）把净额**即时打给 creator**。故"提收益"= 断言**买时 creator GLC 精确 `+netAmount`**（`= q·E18·900/1000`，独立买家买 q 张）。另：若该卡经渠道售出，渠道从刮刮卡销售累积的分润可提取（与 04 同 `withdraw()` 路径，但资金源自 scratch buy）——加一条"scratch 供血的渠道提现"精确断言。
- **暂停 pauseCard**：creator `pauseCard(tokenId)` → `card.isPaused==true`；断言暂停后 buy 被前端拦截 / 合约 revert（`status!='active'`）。`unpauseCard` 复原。
- **停止 stopCard**（守卫链）：要求 `isPaused==true && totalSupply==0 && pendingCount==0`（[ScratchCard.sol:352](../contracts/ScratchCard.sol#L352)）：
  - 负例：未 pause 直接 stop → revert `IScratchCardNFT.ErrorCardNotPaused`；
  - 负例：有已售未开卡（`totalSupply>0` → `ErrorCardHasSupply` / `pendingCount>0` → `ErrorCardHasPendingDraws`）→ 拒绝；
  - 正例：新铸未售卡 → pause → stop 成功。
- **奖池回收精确公式（已回读合约确认，#3）**：`stopCard` 内 `remainingPool = pool.getPrizePool(tokenId)`（**wei**），经 `payBonusStrict(tokenId, creator, remainingPool)` **把整卡剩余奖池全额退还 creator**（不放大、不留尘埃、失败即 revert）：
```js
const pool0 = await readScratchPrizePool(tokenId)   // 未售新卡 → == 铸造预存的整池（如 9·E18）
const bal0  = await glcBalance(creator)
// pause → stopCard
expect(await glcBalance(creator)).toBe(bal0 + pool0)          // 全额退回 creator
expect(await readScratchPrizePool(tokenId)).toBe(0n)          // 池清零
// 卡进入 stopped：getCardStatus=stopped；buy/draw 全禁（前端拦截或合约 revert）
```
- **退出** = 以 pause→stop 作为发行人"退出并回收"的终态：断言拿回未派奖奖池余额（上式精确 wei）+ 卡 stopped + buy/draw 全禁。

### D.13 扩展 10 — 更多前端/边界校验（补 C.2）
- 金额边界：0 / 负 / 小数（scratch 整数枚，输入 `1.5` 应被 strip 或拦截）/ 超余额 / 科学计数 `1e3` / 千分位 `1,000`（deposit.js 注释声称容错，加测试）。
- draw 数量：qty=0 / qty=11(>MAX=10) 前端拦截或合约 revert。
- 库存：买 > remaining；开 > 持有。
- entropy fee 不足：value < getEntropyFee → revert。

### D.14 待办清单（P1，本轮补入 C.3 剩余）
- **retryRequest**：造 pending（draw 后不 reveal）→ PendingDrawList retry → 新 seq 生成、老 seq delete、付第二笔 fee（精确）。
- **claimPayout**：构造付奖 soft-fail（奖池不足）→ `pendingPayoutOf>0` → claimPayout 精确到账。
- **claimDebt（彩票）**：奖池不足记 debt → claimDebt 精确领取。
- **manual reveal**（onReveal，gas-only）。
- **非 owner 权限守卫**：换非 owner 访问 management/* → 拒绝。

---

## Part E · 前置 UI 工作（本轮先落地的 app 代码）

> 用户 #1/#2：缺 permit 支付 UI 的页面一律补齐（复选框选 approve/permit）；没有 UI 入口就先做入口再测。以下 app 代码需先落地，E2E 矩阵/页面断言才有真实 UI 可驱动/可断言。**这些是 app 代码改动（非 e2e），按工作流在本 md 确认后进入实现阶段。**

### E.1 补 "使用 permit" 复选框（3 处，统一交互）
- **open-position** [deposit.js](../src/app/launch/lottery/open-position/components/deposit.js)：加复选框；勾选 → 走 `usePrizePool.investmentDepositWithSign(token, wholeAmount)`（其内部 `permit.getSignMessage(token, getApproveSpender(token), wantAmountWei, deadline)`，spender 已正确：GLC→PrizePool、USDC→GLC），不勾选 → 现有 approve+`investmentDeposit`。
- **scratchcard/mint-card** [page.js](../src/app/launch/scratchcard/mint-card/page.js) + **scratchcard/card** [page.js](../src/app/launch/scratchcard/card/page.js)：加复选框绑定 `payCoin.isPermit`（`setPayCoin({...payCoin, isPermit})`）。二者已经 `usePayCoin.payExecute` 路由（`isPermit` → WithSign 分支已接线），**仅需 UI 开关**即可解锁 approve/permit 两态。
- **建议**：抽一个共享 `<PermitToggle payCoin setPayCoin />`（复刻 `PayCoin` 的 `canTogglePermit` 逻辑：仅在选了币且 `allowance<balance` 时显示），三处复用，避免各写各的漂移。lottery 买票页已有开关，可一并切到共享组件。

### E.2 修 my-tickets 奖额展示（暴露的 live bug）
- **scratchcard/my-tickets** [page.js:219,241](../src/app/launch/scratchcard/my-tickets/page.js#L219)：奖票 `bonus` 存**整数枚**，当前 `formatAmount(bonus, decimals)` 当 wei 渲染 → 尘埃显示。改为**整数枚格式化器**（先 `×10^decimals` 再 `formatAmount`，与 card 页 `fmtWhole` 一致）。修完 D.8/D.9 的"页面金额"断言转绿。
- 顺带核对：ticket 详情弹层的 `formatAmount(amount, 18)`（同文件 L135）是否同类问题，一并校正。

### E.3 落地顺序
1. 先做 E.1/E.2 app 改动 → `pnpm test:run` 保原有单测/组件测不回归。
2. 再改 e2e（helpers/deploy fork/新用例）→ `pnpm e2e`。
3. E.2 修复前，D.8/D.9 页面断言【预期红】；修复后应全绿——可用它作为 E.2 的验收信号。

---

## 附录 · 锁定决策（已确认，#13）

| 决策点 | 结论 |
|---|---|
| 预授权 | **删除** deploy 的 PrizePool 预授权；付款流程内 approve/permit（#1） |
| USDC 来源 | **fork Arbitrum@480348820**，真 USDC `0xaf88…5831`；`anvil_setStorageAt` 覆写余额槽（`dealUsdc` 自愈探测槽位）给双账户铸 USDC（#2，弃 MockUSDC） |
| 缺失 permit UI | **补齐**（Part E）：open-position / scratch mint / scratch card 加"使用 permit"复选框；共享 `<PermitToggle>`（#1/#2） |
| mine 余额展示 | **新增 M0 用例**，断言整数枚展示（GLC 18/USDC 6），反向守卫防 wei 误显（#3） |
| 付款矩阵 | 00/02/06/07 覆盖 GLC/USDC × approve/permit（#4/#7/#8/#9），补 UI 后**全经真实复选框**驱动 |
| 中奖/未中奖 | 种子可复现（A.7）；03/03b/08/09 均含两态 + 精确金额 + **页面金额**（#4/#5/#10/#11） |
| 投资人退出 | 05 加 `investmentRedeem`，各方精确（#6） |
| 刮刮卡生命周期 | 新增 D.12：提收益/暂停/停止/退出（#12） |
| 多仓位 | 00 开 3 仓 + 枚举校验；分润按份额分摊断言（#13，修 C.4） |
| 独立买家 | 引入 anvil #1 作 buyer，隔离余额断言（C.4） |
| payBonus 派奖 | **链上已修**（`getAmount` 放大，[PrizePool.sol:140](../contracts/PrizePool.sol#L140)）→ 派奖断言预期【绿】。另发现 **my-tickets 展示 bug**（整数枚当 wei 显示尘埃）→ Part E.2 修 + D.8/D.9 页面断言暴露（#4 解答） |
| stopCard 退池 | **已回读确认**：`payBonusStrict(tokenId, creator, getPrizePool(tokenId))` 全额退剩余奖池给 creator（#3） |
| scratch 提收益 | **已回读确认**：无独立提取，买时直转 creator（`+netAmount`）；渠道侧走 04 同路径（D.12） |
| 金额断言口径 | 全部 `>0`/`increased`/`>=` → 精确 `toBe(输入×10^dec)` + 页面展示串双断言 |

**#4 "payBonus 尘埃 bug 是啥"解答**：早期版本 `payBonus` 把奖额**当 wei 直接转**（如中奖档 `prize=1` 只转 1 wei ≈ 1e-18 GLC），赢家实际几乎拿不到钱——记忆库 `scratchcard-paybonus-dust-bug` 记录的就是它。**现已修**（合约里 `getAmount(amount)` 先把整数枚放大 1e18 再付，赢家正确拿 1 GLC）。**但**同一"整数枚当 wei"的错误还残留在**前端 my-tickets 的展示**上（奖票存整数枚、页面按 wei 格式化 → 显示尘埃），Part E.2 修、D.8/D.9 页面断言抓。

**实现期核对（均已有自愈/兜底，非 md 阻塞项）：**
- [ ] USDC balance 槽位（Arbitrum FiatTokenV2_2 预期槽 9）——`dealUsdc` 自动探测+校验兜底
- [ ] fork RPC 可用性（`.env` `ALCHEMY_API_KEY` 的 Arbitrum 端点）+ 快照与 fork 参数一致性（A.2 步骤 6）
