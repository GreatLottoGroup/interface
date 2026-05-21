# 刮刮卡功能集成方案

> **版本**：v1.0 · 2026-05-21
> **作者**：—
> **状态**：草案，待评审
> **关联文档**：
> - 刮刮卡合约仓库说明：[ScratchCard/CLAUDE.md](../../ScratchCard/CLAUDE.md)
> - 基础设施合约仓库说明：[infrastructure/CLAUDE.md](../../infrastructure/CLAUDE.md)
> - 合约设计：[ScratchCard/doc/draw-logic-design.md](../../ScratchCard/doc/draw-logic-design.md)
> - 合约 OpenSpec：[ScratchCard/openspec/changes/implement-draw-logic-with-pyth-entropy/](../../ScratchCard/openspec/changes/implement-draw-logic-with-pyth-entropy/)
> - 现有 UI 重设计：[doc/ui-redesign-plan.md](./ui-redesign-plan.md)

---

## 1. 目标与范围

在现有 `interface/` 仓库（GreatLotto dapp，Next.js 14 App Router + 静态导出）中，**新增刮刮卡（ScratchCard）功能**，使其与既有的彩票（Lottery）功能并列为两个独立产品；同时**复用钱包连接、Channel、DAO、个人余额** 等共用能力。

### 范围

- 路由重组：拆出公共区域 / 彩票区域 / 刮刮卡区域。
- 钱包链路：统一切换到 **Arbitrum One / Base / Arbitrum Sepolia / Base Sepolia**（4 条线上链）+ **Hardhat 本地链（chainId 31337）保留**用于本地开发；废弃 mainnet / sepolia / holesky 默认配置。
- 刮刮卡前端：完整覆盖发行人 + 购买人两条主线。
- 合约对接：直接对接 `ScratchCard.sol` + `ScratchCardNFT.sol`，必要时回填 view 函数与暂停接口。
- 静态导出兼容：所有动态行为都在客户端 / 链上完成，不引入服务端运行时。

### 非目标

- 不做 TS 化（沿用 `.js` / `.jsx`）。
- 不引入应用后端，也不依赖 IPFS / 图床。卡面 SVG 由前端从链上 `Card` 元数据 + tokenId 确定性渲染，合约 `image` 字段 MVP 默认留空。
- 主网 ETH 流（GreatLottoEth）继续保留，但**刮刮卡 MVP 仅支持稳定币（USDT / USDC）**，UI 中隐藏 GLETH 选项。

---

## 2. 现状盘点

### 2.1 interface/ 关键架构

- **链配置**：[src/app/launch/layout.js](../src/app/launch/layout.js) 通过 `getDefaultConfig({ chains })` 决定支持链；当前默认仅 `hardhat`，其余 `mainnet / sepolia / holesky` 注释保留。
- **地址表**：[src/app/launch/address.json](../src/app/launch/address.json) 按 chainId 分桶（`1 / 11155111 / 17000 / 31337`），每桶含 `payToken` + `contracts`。
- **地址解析**：[src/app/launch/hooks/address.js](../src/app/launch/hooks/address.js) 的 `useAddress()` 是所有页面读地址的统一入口。
- **路由**：除根 `/`（落地页）外，所有功能页都挂在 `/launch/*`：`issue / explore / mine / draw / investment / dao / channel / management`。
- **共享能力**：钱包连接（ConnectKit）、写交易（`useWrite`）、permit 签名、交易栏、全局 Toast、i18n、Owner 守卫、媒体查询，全部在 `/launch/*` 子树内复用。

### 2.2 ScratchCard 合约能力盘点

`ScratchCard.sol` 已提供：

| 功能 | 函数 | 备注 |
|---|---|---|
| 发行 | `issueScratchCard(IssueParam)` / `issueScratchCardWithSign` | 发行人预缴全部奖金到合约 |
| 购买 | `buyScratchCard(BuyParam)` / `buyScratchCardWithSign` | 渠道分润 / DAO 分润已内嵌 |
| 异步开奖 | `draw(tokenId, quantity, userRandomNumber, deadline)` | quantity ∈ [1,10]，需付 entropy fee |
| 买并开奖 | `buyAndDraw(BuyParam, userRandomNumber)` | 一笔交易完成购买 + 开奖 |
| 超时退款 | `claimTimedOutDraw(seq)` | entropy 超过 timeout 未回调 |
| 失败退款 | `claimFailedDraw(seq)` | callback CALLBACK_FAILED |
| 兜底提取 | `claimPayout(isEth)` | 付奖失败时的待提余额 |
| 停止发行 | `stopCard(tokenId, deadline)` | 仅 creator；卡片必须 `isPaused == true`（§7.1.4 改动）；已售卡片必须全部兑奖 |
| 视图 | `getEntropyFee()` / `pendingDraw(seq)` / `awardRemaining(tokenId)` / `remainingCards(tokenId)` / `pendingCount(tokenId)` / `pendingPayoutOf(user, isEth)` | — |

`ScratchCardNFT.sol` 已提供：

| 功能 | 函数 |
|---|---|
| Card 元数据 | `getCard(tokenId)`（含 `isPaused / isStopped`） |
| 暂停 / 恢复 | `pauseCard(tokenId, deadline)` / `unpauseCard(tokenId, deadline)`（仅 creator） |
| 枚举 | `tokenOfOwnerByIndexOfCards / Tickets`、`tokenByIndexOfCards / Tickets`、`balanceOfCards / Tickets`、`totalSupplyOfCards / Tickets` |
| Ticket 元数据 | `getTicket(tokenId)`（含 `bonus`） |

### 2.3 合约对前端**已经够用**的部分

- 全部发行 / 购买 / 开奖 / 兑奖路径。
- 全部停止 / 暂停 / 恢复路径。
- 枚举（"我的卡"、"我的票"、"全部在售"）。
- pending 状态查询（异步开奖中态展示）。

### 2.4 合约**需要补全**（见 §7 详述）

- `ScratchCardNFT` 缺少 **按 creator 枚举**：发行人想看"我发行的所有卡"目前需要遍历全 cards。
- `getCard` 不返回**已售数量 / 剩余数量 / 已开奖数量**，需在前端用 `totalSupply(tokenId)` + `awardRemaining` + `remainingCards` 拼装。
- `Card` 结构体没有暴露 **创建时间戳**，前端需要时间序时只能依赖事件日志。
- `getCard` 暴露的 `image / name / description` 是字符串字段，建议明确 `image` 为 URI（卡面元数据格式见 §6.4）。

---

## 3. 整体架构方案

### 3.1 路由重组

```
src/app/
├── page.js                       # 营销落地页（保留，加入 ScratchCard 板块）
├── layout.js                     # 全局 Locale / Mobile Provider（保留）
└── launch/                       # Web3 应用主壳
    ├── layout.js                 # Wagmi / ConnectKit Provider（仅修改链清单）
    ├── template.js               # Header / 导航 / Toast / TransactionBar（仅修改导航逻辑）
    ├── address.json              # 地址表（重组，见 §3.3）
    │
    ├── (shared)/                 # 共享区（Route Group，不影响 URL 路径）
    │   ├── dao/                  # DAO（不变）
    │   ├── channel/              # 销售渠道（不变）
    │   ├── balance/              # 我的余额（新增聚合页 — 见 §4）
    │   └── management/           # 仅 Owner（不变）
    │
    ├── lottery/                  # 彩票产品（迁移自现有 issue / explore / mine / draw / investment）
    │   ├── layout.js             # 彩票子壳（可选：彩票特有的 Provider / 副导航）
    │   ├── issue/page.js         # = 旧 /launch/issue
    │   ├── explore/page.js       # = 旧 /launch/explore
    │   ├── mine/page.js          # = 旧 /launch/mine
    │   ├── draw/page.js          # = 旧 /launch/draw
    │   └── investment/page.js    # = 旧 /launch/investment（彩票专属，InvestmentCoin/Eth 围绕 PrizePool 运作）
    │
    └── scratchcard/              # 刮刮卡产品（新增）
        ├── layout.js             # 刮刮卡子壳（副导航：发行 / 浏览 / 我的）
        ├── issue/                # 发行人：发行新卡片 + 预览
        │   ├── page.js
        │   └── components/
        ├── manage/               # 发行人：我发行的卡片管理（暂停 / 恢复 / 停止）
        │   ├── page.js
        │   └── [tokenId]/page.js # 卡片详情：奖金池 / 进度 / 收益
        ├── explore/              # 购买人：浏览所有在售卡
        │   └── page.js
        ├── card/[tokenId]/       # 购买人：单卡详情 + 购买 + 立即开奖
        │   └── page.js
        ├── mine/                 # 购买人：我的卡 / 我的票 / 待领取
        │   ├── page.js
        │   └── components/
        └── components/           # 刮刮卡专用 UI（卡面渲染、概率表、奖项编辑器…）
```

### 3.2 导航策略

`template.js` 中的 `_navList` 改为**两组主导航 + 公共导航**：

```js
const productNav = [
    { title: 'Lottery',     name: 'lottery',     href: '/launch/lottery/issue' },
    { title: 'ScratchCard', name: 'scratchcard', href: '/launch/scratchcard/explore' },
];
const sharedNav = [
    { title: 'Balance',     name: 'balance',     href: '/launch/balance' },
    { title: 'DAO',         name: 'dao',         href: '/launch/dao' },
    { title: 'Channel',     name: 'channel',     href: '/launch/channel' },
];
```

> **注**：Investment（投资）紧耦合彩票的 `PrizePool` / `InvestmentCoin` / `InvestmentEth`，业务上是彩票产品的一部分（投资人为彩票奖池"垫付"流动性并分润），因此放进 `lottery/` 子树。彩票副导航中需保留 Investment 入口。DAO 跨产品（刮刮卡的购买分润也注入 `DaoBenefitPool`），保留为共享。

进入彩票或刮刮卡区域后，**子区域内显示自己的副导航**（在各自的 `layout.js` 中），主导航在视觉上保留但收窄。

> Next.js Route Group `(shared)` 让我们把共享页面的源码组织到一起但 **不改变 URL** —— `/launch/investment` 仍然是 `/launch/investment`。这避免了"为了重构改 URL"的破坏性变更。

### 3.3 链配置统一切换

`launch/layout.js` 修改为：

```js
import { arbitrum, arbitrumSepolia, base, baseSepolia, hardhat } from 'wagmi/chains'

hardhat.name = 'Localhost 8545';

arbitrum.rpcUrls.default.http = [
    'https://arb-mainnet.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
arbitrumSepolia.rpcUrls.default.http = [
    'https://arb-sepolia.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
base.rpcUrls.default.http = [
    'https://base-mainnet.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
baseSepolia.rpcUrls.default.http = [
    'https://base-sepolia.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];

// 本地链由 NEXT_PUBLIC_ENABLE_HARDHAT 控制，仅 dev 启用，避免上线产物里出现 31337
const enableHardhat = process.env.NEXT_PUBLIC_ENABLE_HARDHAT === 'true';

const cnf = getDefaultConfig({
    appName: 'GreatLotto',
    chains: [
        arbitrum,
        arbitrumSepolia,
        base,
        baseSepolia,
        ...(enableHardhat ? [hardhat] : []),
    ],
    walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID,
})
```

**chainId 映射**：

| 网络 | chainId | 用途 |
|---|---|---|
| Arbitrum One | 42161 | 主网（暂缓启动，等审计） |
| Arbitrum Sepolia | 421614 | 测试网 |
| Base | 8453 | 主网（暂缓启动，等审计） |
| Base Sepolia | 84532 | 测试网 |
| Hardhat / Localhost | 31337 | **本地开发**（dev 默认启用，prod 默认隐藏） |

> **本地链合约地址**：合约本地部署用 `npx hardhat ignition deploy ... --network localhost` 后写入 `address.json` 的 `31337` 桶；`infrastructure/` 与 `ScratchCard/` 都有 ignition modules，可一并部署到同一个 hardhat 节点。本地链不需要 Pyth Entropy 真实地址，使用 `MockEntropy`（见 [ScratchCard CLAUDE.md](../../ScratchCard/CLAUDE.md)）。

`address.json` 重组为以下 chainId 桶，每桶下 **同时包含彩票 + 刮刮卡的全部合约地址**：

```jsonc
{
  "421614": {
    "payToken": {
      "USDT": "0x...",
      "USDC": "0x..."
    },
    "contracts": {
      // 共享 / 彩票合约
      "GreatLottoContractAddress": "0x...",
      "PrizePoolContractAddress": "0x...",
      "GuaranteePoolContractAddress": "0x...",
      "GreatCoinContractAddress": "0x...",
      "GreatEthContractAddress": "0x...",
      "GreatNftContractAddress": "0x...",
      "InvestmentCoinContractAddress": "0x...",
      "InvestmentEthContractAddress": "0x...",
      "InvestmentBenefitPoolContractAddress": "0x...",
      "DaoCoinContractAddress": "0x...",
      "DaoBenefitPoolContractAddress": "0x...",
      "SalesChannelContractAddress": "0x...",
      // 刮刮卡新增
      "ScratchCardContractAddress": "0x...",
      "ScratchCardNFTContractAddress": "0x..."
    },
    "entropy": {
      "entropyAddress": "0x...",       // Pyth Entropy V2，部署当日取
      "entropyProvider": "0x..."
    }
  },
  "84532":  { /* Base Sepolia */ },
  "42161":  { /* Arbitrum One — 留空待主网部署 */ },
  "8453":   { /* Base — 留空待主网部署 */ },
  "31337":  { /* Hardhat / Localhost — 本地部署后写入；entropy 用 MockEntropy 地址 */ }
}
```

`useAddress` 增加导出：`ScratchCardContractAddress` / `ScratchCardNFTContractAddress` / `entropyAddress` / `entropyProvider`。

### 3.4 globalVars.js 增补

| 常量 | 含义 | 默认 |
|---|---|---|
| `MaxAwardLevels` | 奖项等级上限（与合约 `AwardUtils` 一致） | 32 |
| `MaxDrawQuantity` | 单次开奖最大张数（合约 `MAX_DRAW_QUANTITY`） | 10 |
| `ScratchCardPayCoins` | 刮刮卡可选支付币（限定稳定币） | `['USDT', 'USDC']` |
| `EntropyFeeBufferRate` | UI 显示 entropy fee 时的缓冲倍数 | 1.2 |
| `CardArtAspectRatio` | 卡面渲染长宽比（SVG viewBox） | `'5:3'`（标准刮刮卡比例） |

---

## 4. 公共部分复用

### 4.1 钱包连接

完全复用 ConnectKit + `useAccount` + `useChainId`，只切换 §3.3 的链清单。`management` 页的 Owner 守卫沿用 `NEXT_PUBLIC_OWNER_ADDRESS`。

### 4.2 Channel

- 购买刮刮卡时复用 `BuyParam.channelId`（`ScratchCard.buyScratchCard` 已支持）。
- 复用现有的 `Channel` 组件（[launch/issue/components/channel.js](../src/app/launch/issue/components/channel.js)）作为渠道选择器。

### 4.3 DAO

- 复用 `DaoCoin` / `DaoBenefitPool` 合约 hooks。
- 刮刮卡的购买分润已通过合约自动注入到 `DaoBenefitPool`，前端无需特殊处理。
- DAO 页面（提案 / 投票）路径不变。

### 4.4 个人余额（新增聚合页）

`/launch/balance` 是一个**新页面**，把分散的余额信息聚合：

- 钱包余额：USDT / USDC / GLC / GLETH（仅显示当前链支持的）。
- **DAO** 收益（汇总入口）。
- **Channel** 收益（汇总入口）。

> 彩票 / 刮刮卡 / Investment 的待领与收益放在各自产品页内（彩票 `mine` / 刮刮卡 `mine` / Investment 自己页面），余额页只承担"钱包资产 + 跨产品共享池（DAO / Channel）"的总览职责。

---

## 5. 刮刮卡 — 发行人功能

### 5.1 发行表单（`/launch/scratchcard/issue`）

按"分步表单"组织（参考现有 [issue/page.js](../src/app/launch/issue/page.js) 的 STEP 模式）：

#### STEP 01 · Basic info
- `name`（卡名，必填，1-32 字符）
- `description`（描述，0-200 字符）
- `payToken`：仅 `USDT` / `USDC`（从 §3.4 `ScratchCardPayCoins` 取）
- `price`：单张价格，最小 1 USDC（决定最低收益颗粒度）
- `quantity`：发行总量（建议 100–10000）

#### STEP 02 · Awards table
奖项编辑器，对应合约的 `awards: uint256[2][]`（`[奖金, 数量]`）：

| Tier | Prize (USDT) | Count | Probability | EV |
|---|---|---|---|---|
| 1 | 1000 | 1 | 0.10% | 1.00 |
| 2 | 100  | 5 | 0.50% | 0.50 |
| 3 | 10   | 50 | 5.00% | 0.50 |
| ... | ... | ... | ... | ... |
| _Empty (合约不存)_ | _0_ | _944_ | _94.40%_ | _0.00_ |

> **空奖不写入合约**：[`AwardUtils.validateAwards`](../../ScratchCard/contracts/libraries/AwardUtils.sol) 禁止 `prize == 0 || count == 0` 的条目；空奖数 = `quantity - sum(counts)`，由 [`DrawAlgo.drawOne`](../../ScratchCard/contracts/libraries/DrawAlgo.sol) 在采样未命中任何等级时返回 0 隐式实现。前端表格里的 "Empty" 行只是**展示用**的派生信息，提交合约时**不**作为一行 awards 传入。

操作：
- 「+ Add tier」最多 32 行（合约限 `MAX_AWARD_TIERS = 32`，全部行都是中奖等级）。
- 「Empty count」实时显示 = `quantity - sum(counts)`，必须 ≥ 1（即至少有一张是空奖；也可以理解为合约的 `sum(counts) < quantity` 校验）。允许 = 0 是隐患（会导致"必中奖"，理论可行，但不符合刮刮卡产品语义，UI 给 warning 但不阻止）。
- 实时校验（与合约 `AwardUtils.validateAwards` 严格对齐）：
  - 每行 `prize > 0 && count > 0`（合约会 `ErrorAwardEntryInvalid`）。
  - `sum(counts) < quantity`（合约会 `ErrorAwardCountNotLessThanQuantity`）。
  - `awards.length ≤ 32`（合约会 `ErrorAwardLengthExceedsLimit`）。
- 业务校验（合约不管，前端兜底）：
  - `sum(prizes × counts) < price × quantity` → 必须有正收益空间，否则发行无意义。

#### STEP 03 · Probability & Profit preview
**实时计算**（纯前端，不上链）：

- 单等级中奖率：`p_i = count_i / quantity`
- 综合中奖率（任一奖金 > 0）：`P = (quantity - emptyCount) / quantity`
- 期望返奖率（RTP）：`EV / price = sum(prize_i × count_i) / (price × quantity)`
- 发行人毛利率：`(price × quantity - sum(prize_i × count_i)) / (price × quantity)`
- 发行人净利率（扣除分润）：`grossMargin - 0.10`（渠道 3% + 销售 7%；DAO 在销售份额里，不重复扣）
- **预缴成本**：`sum(prize_i × count_i)`（发行人此刻要打到合约的金额）

UI 用 [components/metric.js](../src/app/launch/components/metric.js) 渲染指标卡片矩阵。

#### STEP 04 · Card design

**MVP 仅支持自动生成**（不开放自定义上传，避免 IPFS / 图床依赖、CDN 失效、图片审核等周边问题；后续视产品需要再扩）。

##### 自动生成（确定性 SVG）

发行人不需要做任何"画图"操作 —— 卡面由 `name + description + payToken + chainId + tokenId` 派生的种子在前端**确定性**生成 SVG，每次渲染结果一致。

视觉构成：
- **背景**：渐变 + 噪点纹理（Canvas / CSS）。
- **底纹（防伪感）**：guilloché / 同心环 / 细密斜线网格 —— 取自传统纸质刮刮券与钞票的视觉语言，由种子哈希派生频率与相位，每张卡独一无二。
- **装饰元素**（从下面这套"刮刮卡视觉词典"中按种子伪随机抽 1–2 类，避免堆砌）：
  - **金币 / 硬币堆**（最经典）
  - **闪光 / 星芒 / 火花**（sparkle，点缀在边角）
  - **彩带 / 缎带横幅**（用来包裹卡名）
  - **货币符号**（按 `payToken` 显示 USDC / USDT 字样或 $ 符）
  - **幸运符**（四叶草、马蹄铁、骰子，三选一）
  - **奖杯 / 礼盒 / 宝箱**（点题"开奖"）
  - **箔片 / 全息渐变贴片**（CSS `conic-gradient` + `mix-blend-mode` 模拟金属箔反光）
- **刮开提示区**（占据卡面中下方约 40% 面积）：标注 "SCRATCH HERE" 字样 + 可视化的"待刮蒙层"占位（实际刮开动效在购买后单卡详情页生效）。
- **文案层**：卡名（大字）、价格 / 总量 / 顶级奖金（小字）、最高奖金角标。

##### 上链字段约定

合约 `IssueParam.image` 字段在 MVP 阶段约定为以下两种之一：

1. **空字符串 `""`**（默认 / 推荐）—— 前端在所有展示位置都从 `Card` 元数据（`name / description / payToken`）+ `tokenId` 重新派生种子并即时渲染 SVG。**无需上传任何文件，发行 gas 最优，无外部依赖。**
2. **`"v1:<seedHex>"`**（可选 / 后续）—— 如果未来要让发行人微调（换配色 / 换装饰组合），把用户敲定的种子（8 字节 hex）上链，前端按 `v1:` 前缀解析。MVP 不实现，预留协议号便于扩展。

> 关键决策：**SVG 本身永远不上链**（gas 不可承受），**也不外传到 IPFS / 图床**。完全靠确定性渲染解决"哪里都能看到一致的卡面"。

> 设计原则：刮刮卡是"实体券"的链上化，视觉上应让人**一眼识别为刮刮卡**而不是泛用 NFT。优先借鉴线下彩票券 / 即开票的视觉传统（箔片、guilloché 底纹、奖杯），不要复用彩票产品的"球号"语言（球号是数字彩票的语义，与刮刮卡机制无关）。

#### STEP 05 · Confirm & issue
- 显示**预缴金额** + **gas 估算** + **EIP-2612 permit 选项**（如代币支持）。
- 调 `issueScratchCard(IssueParam)` 或 `issueScratchCardWithSign`。
- 写交易状态走全局 [TransactionBar](../src/app/launch/components/transactionBar.js)。
- 成功后跳转 `/launch/scratchcard/manage/[tokenId]`。

### 5.2 我的发行管理（`/launch/scratchcard/manage`）

列表页：发行人发行的所有卡片（见 §7.1 关于枚举的合约改动）。每张卡显示：

- 卡面缩略图、卡名、状态（**Active / Paused / Stopped**）。
- 价格、总量、已售（`totalSupply(tokenId)`）、已开奖（`quantity - remainingCards - totalSupplyAlive`，按需计算）。
- 奖金池余额（`getPrizePool(tokenId)`）。
- 销售收益累计（链下从事件聚合，可选；MVP 可只显示"已售 × 单价 × (1 - 10%)"估算）。
- pending draw 数（`pendingCount(tokenId)`）。

详情页 `/launch/scratchcard/manage/[tokenId]`：

- 全部上述指标的详细版。
- **奖项剩余表**：把 `awardRemaining(tokenId)` × `awards` 拼成"还剩多少 N 等奖"。
- 操作按钮：
  - **Pause**（调 `ScratchCardNFT.pauseCard(tokenId, deadline)`）：仅状态 `Active` 可见。
  - **Unpause**（调 `unpauseCard(tokenId, deadline)`）：仅状态 `Paused` 可见。
  - **Stop & withdraw**（调 `ScratchCard.stopCard(tokenId, deadline)`）：**仅状态 `Paused` 时可见**；进一步要求 `totalSupply(tokenId) == 0 && pendingCount(tokenId) == 0` 才启用，按钮 tooltip 解释条件。Active 状态下"Stop"按钮根本不出现，引导发行人先 Pause（关闭销售入口 → 等待存量卡兑奖完毕 → 再 Stop）。

### 5.3 状态机（发行人视角）

```
                 issueScratchCard
                       │
                       ▼
                   ┌───────┐                ┌────────┐
                   │Active │ ──pauseCard──▶ │ Paused │
                   └───────┘ ◀─unpauseCard─ └───┬────┘
                                                │
                                                │ stopCard
                                                │ （要求 isPaused == true
                                                │   && totalSupply == 0
                                                │   && pendingCount == 0）
                                                ▼
                                          ┌─────────┐
                                          │ Stopped │（终态：奖池余额 ↩ 发行人）
                                          └─────────┘
```

**业务硬规则：必须先 Pause 才能 Stop。** Active 不能直接 → Stopped。

理由：
- `Active → Stopped` 的语义不连贯 —— 卡片正在售卖中却突然终止，对未购的潜在买家是不可见的"前置条件"，且 stopCard 还要求 `totalSupply == 0`（已售卡片必须全部兑奖），实际从 Active 一步走到 Stop 几乎不可能（用户总在买）。
- 强制 Pause-first 让流程线性化：**Pause（关销售）→ 等存量出清 → Stop（退款 + 终态）**。
- 防止误操作：双步骤天然带"二次确认"语义。

UI 必须在按钮 disabled 时给出明确原因（"还有 X 张卡未兑奖"、"还有 Y 笔 pending 开奖"）。

---

## 6. 刮刮卡 — 购买人功能

### 6.1 浏览（`/launch/scratchcard/explore`）

- 网格 / 列表两种视图。
- 卡面渲染：MVP 永远走 `<CardArtwork>` 确定性 SVG（种子 = `Card.name + Card.description + Card.payToken + tokenId`）；`Card.image` 字段 MVP 默认留空，后续若启用 `v1:<seedHex>` 协议时由该组件解析。
- 筛选：状态（默认仅 `Active` 可买）、币种、价格区间、最高奖金、综合中奖率。
- 排序：新发行、价格升降、最高奖金、综合中奖率。
- 单卡卡片显示：卡面、卡名、价格、最高奖金、综合中奖率、剩余可买数。
- 点击 → `/launch/scratchcard/card/[tokenId]`。

### 6.2 单卡详情 + 购买 + 开奖（`/launch/scratchcard/card/[tokenId]`）

布局：左卡面渲染（带刮刮交互动效），右操作面板，下方信息区。

#### 信息区（必显，购买决策依据）

##### 奖项等级与中奖率表

完整列出该卡所有奖项等级 + 中奖率，让购买人在下单前看清"我有多大概率中多少钱"。数据来源：

- 静态部分（不变）：`Card.awards: uint256[2][]` —— 奖项金额与初始数量。
- 动态部分（实时）：`ScratchCard.awardRemaining(tokenId)` —— 各等级**剩余数量**；`ScratchCard.remainingCards(tokenId)` —— 卡片**剩余可抽张数**。

展示形态：

| Tier | Prize | Initial count | Remaining | Initial probability | **Live probability** |
|---|---|---|---|---|---|
| 1 | 1000 USDC | 1 | 1 | 0.10% | **0.12%** |
| 2 | 100 USDC  | 5 | 3 | 0.50% | **0.36%** |
| 3 | 10 USDC   | 50 | 40 | 5.00% | **4.85%** |
| ... | ... | ... | ... | ... | ... |
| _Empty_ | _0_ | _944_ | _780_ | _94.40%_ | _94.55%_ |
| **总中奖率** | — | — | — | **5.60%** | **5.45%** |

- **Initial probability** = `count_i / quantity`（合约首发时的设计概率）。
- **Live probability** = `remaining_i / remainingCards`（**实际下一张卡的真实命中率**，因为合约用不放回抽样，已抽过的等级数量减少会改变后续概率）。
- 用 `<details>` 折叠，默认展开 top 3 等级 + 总中奖率，点击展开全部。
- 中奖率以百分比展示（保留 2 位小数），金额走 `coinShow.usd()`。

> **为什么要展示 Live probability**：刮刮卡的卖点是"剩下的奖还在池子里"。当一张大奖即将被抽完时，剩余概率会显著变化（例如 1 张头奖 / 1000 张 = 0.10%，但当卡片只剩 100 张时仍未中头奖，剩余 = 1/100 = 1.00%）。这是合约 `DrawAlgo` 槽位追踪算法天然提供的信息优势，UI 必须暴露给购买人。

##### 卡片元信息

- 状态徽章（Active / Paused / Stopped；非 Active 禁用购买按钮 + 提示原因）。
- 单价、剩余可买（`remainingCards - totalSupplyAlive`，或简化为 `remainingCards`）、已售（`totalSupply`）、奖池余额（`getPrizePool`）、发行人地址（短地址 + 区块浏览器链接）、发行时间（`Card.createdAt`，§7.1.2 改动后可读）。
- 期望返奖率（RTP）= `sum(prize × remaining) / (price × remainingCards)` —— 同样基于 live 数据计算。

#### 操作面板

- **数量选择器**：1–10（受合约 `MAX_DRAW_QUANTITY` 限制；纯购买可不限，但 MVP 统一按 10 算够用）。
- **Channel** 选择（复用现有组件）。
- **两个 CTA**：
  1. **Buy & Draw**（推荐 / 默认）→ `buyAndDraw(BuyParam, userRandomNumber)` 或 `buyAndDrawWithSign`。一笔交易完成购买 + 开奖，省一次 gas，开奖结果当下揭晓。
  2. **Buy only**（仅购买，之后再开奖）→ `buyScratchCard` / `buyScratchCardWithSign`。买完后卡 ERC6909 转入用户余额，可在 [`/launch/scratchcard/mine`](#63-我的launchscratchcardmine) 任意时间点 `draw`。
- **费用明细**：单价 × 数量 + entropy fee（`getEntropyFee()` × 1.2 缓冲，仅 Buy & Draw 路径需要）+ gas 估算。
- **userRandomNumber 生成**：客户端 `crypto.getRandomValues(new Uint8Array(32))`，**永远不复用**，提交前再校验非零（仅 Buy & Draw 路径需要）。
- **持有未开奖提示**（条件渲染，仅当 `IScratchCardNFT.balanceOf(user, tokenId) > 0`）：在 CTA 上方插一行轻提示，例如"你持有 3 张此卡未开奖 → [前往我的卡开奖](/launch/scratchcard/mine)"。详情页本身**不**承担 draw existing 的入口（避免与 Buy & Draw 表单状态混淆——开奖数量、entropy fee 应基于"我已持有"而不是"我即将买"）；统一在我的卡页处理。

#### 异步开奖体验（核心）

提交 `draw` / `buyAndDraw` 后，UI 进入"等待开奖"态：

```
[STEP 1] 交易已上链 ✓
[STEP 2] 等待 Pyth Entropy 回调 ⏳ (~10-30s, max 1h)
[STEP 3] 开奖完成 → 显示中奖结果
```

实现：

- 拿到 `sequenceNumber` 后，前端轮询：
  - `pendingDraw(seq).exists == true` → 仍在 pending。
  - `exists == false` 且 `entropy.getRequestV2(provider, seq).callbackStatus == CALLBACK_FAILED` → 失败，提示用户调 `claimFailedDraw(seq)` 退款。
  - 监听 `ScratchCardDrawn(tokenId, owner, quantity, bonus)` 事件（`useWatchContractEvent` + 回退 `getLogs`）→ 成功，跳转结果页。
- 超过 `entropyTimeout`（默认 1h）仍 pending → 引导用户调 `claimTimedOutDraw(seq)`。
- 关闭 / 刷新页面不影响：sequenceNumber 持久化到 localStorage（key: `scratchcard:pending:${chainId}:${address}`），重进时自动恢复 pending UI。

#### 结果页（弹层 / 跳转）

- 逐张展示中奖卡（用刮刮动画揭开）：`getTicket(ticketTokenId).bonus`。
- 总收益、是否已自动到账（成功路径）、若 `pendingPayoutOf > 0` 显示"领取"按钮。

### 6.3 我的（`/launch/scratchcard/mine`）

三个 tab：

1. **My Cards**（未开奖的）—— 用 `tokenOfOwnerByIndexOfCards`，按 cardTokenId 分组聚合（balanceOf 显示数量）。每组一行 + 「Draw」按钮（直接调 `draw(tokenId, quantity, ...)`）。
2. **My Tickets**（已开奖的，含空奖）—— 用 `tokenOfOwnerByIndexOfTickets` + `getTicket`。可筛选"仅中奖"。
3. **Pending payouts**（兜底待领）—— `pendingPayoutOf(user, false)` 与 `pendingPayoutOf(user, true)`，显示金额 + 「Claim」（调 `claimPayout(isEth)`）。

   > **这是什么**：合约付奖 / 退款时是 push 转账（合约主动打钱给你）。如果你的钱包是智能合约（Safe / 多签 / 自定义 hook 钱包），push 可能失败，合约把欠款记账到 `_pendingPayouts`，等你来 pull。普通 EOA 钱包**几乎永远不会**进这里，tab 默认为空。
   >
   > **何时会出现**：(a) 异步开奖回调里 [ScratchCard.sol:351-356](../../ScratchCard/contracts/ScratchCard.sol#L351-L356) 付奖失败；(b) `claimTimedOutDraw` / `claimFailedDraw` 退款失败 [ScratchCard.sol:434-440](../../ScratchCard/contracts/ScratchCard.sol#L434-L440)。
   >
   > **UI 行为**：金额 = 0 时整个 tab 折叠；> 0 时一键 claim，并在 Mine 页头部加红点提示。

### 6.4 卡面 / 票面元数据

为了让 ticket 也有视觉表达，约定 `Card.image` 字段为以下任一形式：

- 直接 URL：`https://...` / `ipfs://...` —— 直接当图片用。
- JSON URI：`{"image":"ipfs://...","theme":{"primary":"#...","secondary":"#..."}}` —— 解析后取 `image`，`theme` 用于动效配色。

> 合约不解析 `image` 字段，前端容错地两种格式都支持即可。

---

## 7. 合约层调整建议

按"必须 / 建议 / 可选"三档分类。

### 7.1 必须（阻塞 MVP）

#### 7.1.1 ScratchCardNFT：按 creator 枚举

发行人管理页需要列出"我发行的所有卡"。当前接口只能：

```
for i in 0..totalSupplyOfCards():
    cardTokenId = tokenByIndexOfCards(i)
    if getCard(cardTokenId).creator == me: ...
```

复杂度 O(n)，n 很大时前端不可行。

**建议新增：**

```solidity
function balanceOfCardsByCreator(address creator) external view returns (uint256);
function tokenOfCreatorByIndex(address creator, uint256 index) external view returns (uint256);
```

实现方式：在 `createCard` 时把 `cardTokenId` push 到 `_creatorCards[creator]` 数组，`stopCard` 时不删（停止后仍在管理列表里以"Stopped"展示）。新增字段 `mapping(address => uint256[]) private _creatorCards`。

#### 7.1.2 ScratchCardNFT：getCard 返回更多状态

把 `getCard` 返回的 `Card` 结构体增加：

```solidity
struct Card {
    // 已有字段...
    uint256 totalSupply;     // = totalSupply(tokenId) — 已售但未开奖
    uint256 createdAt;       // block.timestamp at createCard
}
```

> `remainingCards` / `pendingCount` 已在 ScratchCard.sol 暴露，不重复加。
> 不增加 `awardRemaining`（数组太大），仍走 `ScratchCard.awardRemaining(tokenId)`。

#### 7.1.3 ScratchCard：批量查询入口（可选但强烈建议）

```solidity
struct CardOverview {
    IScratchCardNFT.Card card;
    uint256 prizePool;
    uint256 remainingCards;
    uint256 pendingCount;
    uint256[] awardRemaining;
}
function getCardOverview(uint256 tokenId) external view returns (CardOverview memory);
function getCardOverviewBatch(uint256[] calldata tokenIds) external view returns (CardOverview[] memory);
```

避免列表页 N×6 次 RPC（n 张卡 × 6 个调用）。

#### 7.1.4 ScratchCard.stopCard：强制要求 `isPaused == true`

当前 [ScratchCard.sol:530-554](../../ScratchCard/contracts/ScratchCard.sol#L530-L554) 的 `stopCard` 只校验 `creator + totalSupply == 0 + pendingCount == 0`，**没有强制卡片处于 Paused 状态**。这与 §5.3 的业务硬规则冲突。

**改动**：在 `stopCard` 入口增加一行：

```solidity
if (!card.isPaused) {
    revert IScratchCardNFT.ErrorCardNotPaused(tokenId);
}
```

`IScratchCardNFT` 增加对应 error：

```solidity
error ErrorCardNotPaused(uint256 tokenId);
```

理由：
- 业务规则与 UI 一致，**合约层兜底**，避免有人绕开前端直接调 `stopCard` 跳过 Pause。
- 流程线性化（Pause → 出清 → Stop），降低误操作风险。
- 改动极小（1 行 if + 1 个 error 定义），向后兼容（不破坏既有 `pauseCard` / `unpauseCard` 接口）。

### 7.2 建议（提升体验，可后置）—— ✅ 已确认采纳，纳入 M2 合约改动范围

- **给现有事件参数加 `indexed` 修饰符**（事件已存在，缺的是 indexed）：当前 [IScratchCard.sol:9-15](../../ScratchCard/contracts/interfaces/IScratchCard.sol#L9-L15) 4 个事件**所有参数都没标 `indexed`**，前端无法用 `eth_getLogs` 按 topic 过滤，只能拉全量再客户端过滤——发行人 / 买家多了不可行。建议改：
  ```solidity
  event ScratchCardCreated(address indexed creator, uint256 indexed tokenId, uint256 totalBonus);
  event ScratchCardMinted(uint256 indexed tokenId, address indexed buyer, uint256 quantity);
  event ScratchCardDrawn(uint256 indexed tokenId, address indexed owner, uint256 quantity, uint256 bonus);
  event ScratchCardStopped(uint256 indexed tokenId);
  ```
  受益场景：发行人管理页按 creator 拉发行历史；购买人 mine 页按 buyer 拉购买记录；某张卡按 tokenId 拉所有事件。
- **`pendingPayoutOf` 同时返回 ERC20 地址**：当前隐含合并到 GreatLottoCoin，前端展示币种时要查 `_getCoin`，加一个 `pendingPayoutCoinOf(user, isEth) returns (address)` 更显式。

### 7.3 可选（phase 2+）—— ⏸ 暂不实施，留待后续

- 发行收益累计字段：每次 `_collectForBuy` 累加 `_creatorRevenue[creator][coin]`，避免前端从事件聚合。
  - **MVP 替代方案**：前端基于 §7.2 加 `indexed` 后的 `ScratchCardMinted` 事件用 `getLogs` 聚合"已售数量 × 单价"作为收益估算（不算精确分润后净收益，但足以做卡片管理页的"售卖收益"指标）。

---

## 8. 前端实现细则

### 8.1 新增 hooks 清单

```
src/app/launch/hooks/contracts/
├── ScratchCard.js              # 包装所有 ScratchCard.sol 写 / 读
├── ScratchCardNFT.js           # 包装 ScratchCardNFT.sol（Card / Ticket 枚举）
└── ...
src/app/abi/
├── ScratchCard.json            # 从 ScratchCard repo 的 artifacts 复制
└── ScratchCardNFT.json
src/app/launch/scratchcard/hooks/
├── useEntropyFee.js            # 缓存 fee + 自动 refresh
├── useDrawWatcher.js           # 异步开奖状态轮询 + localStorage 持久化
├── useCardArtSeed.js           # 由 Card 元数据 + tokenId 派生确定性种子
├── useAwardForm.js             # 奖项表单状态 + 实时概率计算
└── useScratchCardList.js       # 我发行的 / 全部在售 列表（含批量调用）
```

### 8.2 通用组件清单

```
src/app/launch/scratchcard/components/
├── CardArtwork.jsx             # 卡面渲染入口（按 image 字段协议分发，MVP 永远走确定性 SVG）
├── CardArtworkSvg.jsx          # 确定性 SVG 卡面（由种子渲染：底纹 + 装饰 + 文案）
├── ScratchOverlay.jsx          # 刮开动效（鼠标 / 触屏，揭开 ticket.bonus）
├── AwardEditor.jsx             # 奖项编辑表格（增删行 + 校验）
├── ProbabilityTable.jsx        # 概率 / EV 展示（发行预览 = 仅 initial；购买详情 = initial + live 双列）
├── ProfitSummary.jsx           # 收益率指标卡
├── CardStatusBadge.jsx         # Active / Paused / Stopped
├── DrawProgress.jsx            # 异步开奖进度条
├── PendingDrawList.jsx         # 我的 pending 开奖列表（含超时 / 失败操作）
└── EntropyFeeHint.jsx          # 显示 entropy fee 与缓冲说明
```

### 8.3 关键工具函数

```
src/app/launch/scratchcard/lib/
├── awards.js                   # validateAwards / totalBonus / probability / EV — 与合约 AwardUtils 对齐
├── cardArt.js                  # 种子派生 + SVG 生成（纯函数，无 IO，无网络）
├── userRandom.js               # 生成 / 校验 userRandomNumber（CSPRNG）
└── feeMath.js                  # entropyFee × buffer / gas 估算合并
```

`awards.js` 必须有单元测试（vitest），测例与合约 `AwardUtils.validateAwards` 的边界（`sum < quantity`、`length <= 32`、零奖项过滤）严格对齐 —— 测试改 1 处，合约改 1 处，不能漂移。

### 8.4 i18n

新增 `messages/{locale}.json` 顶层 key `scratchcard`，覆盖：
- 名词：Card / Ticket / Award tier / Prize pool / Probability / Entropy fee / Pending draw / Timed out / Callback failed
- 动作：Issue / Buy / Draw / Buy & Draw / Pause / Unpause / Stop / Claim refund / Claim payout
- 状态：Active / Paused / Stopped / Drawing / Drawn

7 种语言（en/fr/es/pt/ja/zh-CN/zh-HK）逐一翻译。

### 8.5 测试体系

| 层 | 范围 |
|---|---|
| 1 单元 | `awards.js`（概率 / 校验）、`cardArt.js`（种子派生确定性快照）、`userRandom.js`（非零检查） |
| 2 组件 | `AwardEditor`（增删行 + 校验联动）、`DrawProgress`（pending → success → failed 三态） |
| 3 合约集成 | 在 anvil fork Arbitrum Sepolia 上跑：发行 → 购买 → 开奖（mock entropy 直接回调）→ 兑奖；停止 → 退款 |

---

## 9. 关键算法

### 9.1 概率与 EV 计算（前端）

```js
// awards: [[prize_wei, count], ...]   ← 不含空奖；与传给合约的数组完全一致
// quantity: 总发行量
function calcStats(awards, quantity, price) {
    let winningCount = 0n;
    let totalBonus = 0n;
    const tiers = awards.map(([prize, count]) => {
        const p = Number(count) / Number(quantity);
        const ev = (Number(prize) * Number(count)) / Number(quantity);
        winningCount += count;          // awards 中每行都是中奖等级（prize > 0）
        totalBonus += prize * count;
        return { prize, count, probability: p, ev };
    });
    const emptyCount = quantity - winningCount;          // 派生：空奖数
    const overallWinRate = Number(winningCount) / Number(quantity);
    const rtp = Number(totalBonus) / (Number(price) * Number(quantity));
    const grossMargin = 1 - rtp;
    const netMargin = grossMargin - 0.10;  // 10% 分润
    return { tiers, emptyCount, overallWinRate, rtp, grossMargin, netMargin, totalBonus };
}
```

> 全部用 `bigint` 算金额，`Number()` 仅在最终展示时转换为概率（百分比）。

### 9.2 卡面自动生成（确定性）

```js
import { keccak256, toUtf8Bytes } from 'ethers';

function seedFromCard({ name, payToken, price }) {
    const h = keccak256(toUtf8Bytes(`${name}|${payToken}|${price}`));
    return BigInt(h);
}
// seed → 配色 / 几何元素位置 / 装饰球号编号
```

确定性意味着同一张卡在所有客户端渲染一致，且**用户预览即所得**。

### 9.3 异步开奖状态机（前端）

```
        submit tx
            │
            ▼
       [Submitting] ── tx fail ──▶ [Failed: tx]
            │
            ▼ (得到 sequenceNumber)
       [Pending]
       │       │            │
       │       │            ├─ poll: pendingDraw.exists=false + getRequestV2.CALLBACK_FAILED
       │       │            │    └─▶ [CallbackFailed] ──▶ [claimFailedDraw]
       │       │            │
       │       │            ├─ poll: now > requestedAt + entropyTimeout
       │       │            │    └─▶ [TimedOut] ──▶ [claimTimedOutDraw]
       │       │            │
       │       └────────────┴─ event ScratchCardDrawn 命中
       │                          └─▶ [Drawn]（揭奖动画）
       │
       └─ 关闭浏览器：sequenceNumber 已存 localStorage，重进自动恢复
```

---

## 10. 实施路线图

按 4 个里程碑推进。每个里程碑结束都跑得起来、可演示。

### M1 · 基础设施切换（约 3-5 天）

- 链清单切换为 Arbitrum / Base + 测试网，更新 RPC、`address.json` schema。
- 路由 Route Group 重构（`(shared)` 包裹 dao / channel / management），`lottery` 子树迁入（含 investment）；URL 兼容层（旧 `/launch/issue` → `/launch/lottery/issue`、`/launch/investment` → `/launch/lottery/investment` 等）。
- 导航改造（产品组 + 共享组）。
- `/launch/balance` 聚合页雏形。
- ✅ 验收：现有彩票功能在测试网完全可用，URL 兼容旧路径。

### M2 · 刮刮卡发行人闭环（约 1 周）

- 合约改动 §7.1.1 + §7.1.2 + §7.1.3，落到 ScratchCard repo（独立 OpenSpec change），重新部署到测试网。
- ABI / hooks 接入：`ScratchCard.js` / `ScratchCardNFT.js`。
- `/launch/scratchcard/issue` 全流程（含奖项编辑 / 概率预览 / 自动卡面）。
- `/launch/scratchcard/manage` + `[tokenId]` 详情（暂停 / 恢复 / 停止）。
- 单元测试 `awards.js` + 组件测试 `AwardEditor`。
- ✅ 验收：在测试网用真实账号发行 → 暂停 → 恢复 → 停止退款，全链路通。

### M3 · 刮刮卡购买人闭环（约 1 周）

- `/launch/scratchcard/explore`（列表 + 筛选）。
- `/launch/scratchcard/card/[tokenId]`（购买 + 立即开奖 + 异步状态机）。
- `/launch/scratchcard/mine`（我的卡 / 我的票 / pending payouts）。
- `useDrawWatcher` 持久化 + 超时 / 失败退款分支。
- 合约集成测试（anvil fork + MockEntropy）。
- ✅ 验收：购买 → 开奖（成功 / 超时 / 失败 / 兜底兑付）四种路径全部可演示。

### M4 · 抛光（约 3-5 天）

- 卡面装饰元素扩充（更多视觉词典、配色方案、季节性主题）。
- 刮开动效（Canvas 蒙层 + 鼠标 / 触屏轨迹擦除）。
- i18n 7 语翻译收口。
- 落地页 [page.js](../src/app/page.js) 把刮刮卡与彩票**合并介绍**（依据 §11 D3）：hero 双 CTA、features 并列、flow / tokenomics 板块覆盖两个产品，不为刮刮卡另起独立板块。
- 全量 e2e 走查。
- ✅ 验收：可邀请测试用户在测试网完整使用。

> 主网部署不在路线图内，等合约审计 + 业务方决策，但所有代码已为 Arbitrum One / Base mainnet 留好 `address.json` 桶。

---

## 11. 风险与开放问题

| # | 项 | 风险 | 缓解 |
|---|---|---|---|
| R1 | Pyth Entropy fee 不退还 | 用户超时 / 失败时损失 fee | UI 显著提示；fee 缓冲 1.2× 减少 OOG 失败概率 |
| R2 | 卡面 SVG 渲染逻辑变更导致历史卡视觉漂移 | 同一张卡前后看到的样子不一样 | `cardArt.js` 用版本号（v1）；新版本另起组件，老卡仍按 v1 渲染 |
| R3 | 单合约 `image` 字段被填入超长字符串 | gas 浪费 / 异常 | 前端约定 MVP 留空；后续如启用 `v1:<seedHex>` 协议，前端硬限 ≤ 64 字符 |
| R4 | 异步开奖中用户切换钱包 / 链 | localStorage key 错位 | key 含 `${chainId}:${address}`，切换后 pending 列表被隔离 |
| R5 | 发行人误操作 stop | Stop 是终态、奖池退回、不可逆 | §7.1.4 强制 `isPaused == true` 才能 stop（合约层）；UI 仅在 Paused 状态显示 Stop 按钮；二次确认弹窗 |
| R6 | 多链 entropy 地址变更 | Pyth 周期性更新 | `entropyAddress` 写入 `address.json`，部署当日刷新 |
| R7 | "已开奖数量"无单一来源 | 需要前端拼装 | 由 §7.1.3 `getCardOverview` 一次返回所有；备选事件聚合 |

### 已决策

- **D1 · 自定义卡面**：⏸ **MVP 不支持**。卡面统一走确定性 SVG 渲染，零外部依赖。后续如要开放，优先走 `v1:<seedHex>` 参数化路线（不引 IPFS / 图床）。
- **D2 · 发行后调整 awards / 数量**：⏸ **MVP 不支持**。与合约现状一致（发行后 awards 不可改），不在前端伪装可改。如发行人想调整，引导其 Pause → 出清 → Stop → 重新发行新一期。
- **D3 · 落地页营销**：✅ **刮刮卡与彩票合并介绍**，纳入根 [page.js](../src/app/page.js) 现有营销 7 屏的相应板块（hero / features / flow / tokenomics 等），**不另设独立板块**。两个产品共享品牌叙事："GreatLotto = 链上彩票 + 刮刮卡 + DAO 协议"。在 hero 区双 CTA（"Try Lottery" / "Try ScratchCard"），在 features 区并列展示两个产品差异。M4 范围。
- **D4 · 发行白名单**：⏸ **不需要**。任何人可发行，垃圾发行由前端的 explore 页通过排序 / 筛选 / "verified creator" 标签缓解（链下白名单），合约层不加准入。

---

## 12. 附录

### 12.1 合约调用速查

| 用户动作 | 合约调用 | 备注 |
|---|---|---|
| 发行 | `ScratchCard.issueScratchCard(IssueParam)` | permit 版本 `issueScratchCardWithSign` |
| 购买 | `ScratchCard.buyScratchCard(BuyParam)` | permit 版本 `buyScratchCardWithSign` |
| 立即开奖（有卡） | `ScratchCard.draw(tokenId, quantity, userRandom, deadline)` `payable` | 需付 entropy fee |
| 购买 + 开奖 | `ScratchCard.buyAndDraw(BuyParam, userRandom)` `payable` | permit 版本 `buyAndDrawWithSign` |
| 超时退款 | `ScratchCard.claimTimedOutDraw(seq)` | 需 `now > requestedAt + entropyTimeout` |
| 失败退款 | `ScratchCard.claimFailedDraw(seq)` | 需 `getRequestV2.callbackStatus == CALLBACK_FAILED` |
| 兜底领取 | `ScratchCard.claimPayout(isEth)` | 当付奖失败被记账时 |
| 暂停 / 恢复 | `ScratchCardNFT.pauseCard(tokenId, deadline)` / `unpauseCard` | 仅 creator |
| 停止 + 退奖 | `ScratchCard.stopCard(tokenId, deadline)` | 仅 creator；要求 `isPaused == true` 且 `totalSupply == 0` 且 `pendingCount == 0` |

### 12.2 .env 变量补充

```env
# 已有
NEXT_PUBLIC_ALCHEMY_API_KEY=
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=
NEXT_PUBLIC_OWNER_ADDRESS=
NEXT_PUBLIC_BENEFIT_ADDRESS=

# 新增
NEXT_PUBLIC_ENABLE_HARDHAT=true  # 本地开发开启 31337 链（生产构建不要设为 true）
```

### 12.3 文件改动 / 新增清单（M1-M4 汇总）

```
M  src/app/launch/layout.js                        # 链清单切换
M  src/app/launch/template.js                      # 双产品导航
M  src/app/launch/address.json                     # 4 链 schema + 刮刮卡地址
M  src/app/launch/hooks/address.js                 # 导出 ScratchCard 地址 + entropy
M  src/app/launch/hooks/globalVars.js              # 新增刮刮卡常量
M  messages/*.json                                 # 新增 scratchcard.* 翻译

A  src/app/launch/(shared)/                        # Route Group 重组（不改 URL）
A  src/app/launch/lottery/                         # 旧 issue/explore/mine/draw 迁入
A  src/app/launch/scratchcard/                     # 新增整个产品树
A  src/app/launch/balance/                         # 全局余额聚合页

A  src/app/abi/ScratchCard.json
A  src/app/abi/ScratchCardNFT.json
A  src/app/launch/hooks/contracts/ScratchCard.js
A  src/app/launch/hooks/contracts/ScratchCardNFT.js
```

合约侧（ScratchCard repo，独立 OpenSpec change）：

```
M  contracts/ScratchCardNFT.sol                    # 加 _creatorCards + getCard 扩字段
M  contracts/interfaces/IScratchCardNFT.sol        # 同步 ABI
M  contracts/ScratchCard.sol                       # 新增 getCardOverview / batch 视图
A  test/runTest/CardEnumeration.test.js
```

### 12.4 测试网验收脚本（草案）

```bash
# 0. 部署（按 ScratchCard CLAUDE.md）
cd ScratchCard && npx hardhat ignition deploy ignition/modules/ScratchCard.js \
  --network arbitrumSepolia --parameters ignition/parameters/arbitrumSepolia.json --verify

# 1. 同步地址到 interface
# 编辑 interface/src/app/launch/address.json 的 421614 桶

# 2. 启动 dapp
cd interface && npx next dev --experimental-https

# 3. 端到端走查（人工）
# - 钱包连接 Arbitrum Sepolia
# - 发行卡片：5 USDC × 100 张，3 个奖项等级
# - 暂停 → 恢复 → 再次暂停（验证 Active 状态下 Stop 按钮不可见 / 合约 revert ErrorCardNotPaused）
# - 切换账号购买 1 张并立即开奖 → 等待 Pyth 回调 → 验证中奖 / 空奖
# - 切回发行人账号 → 售出归零后 → stopCard → 验证奖池退还
```

---

> **下一步**：评审本方案 → 在 ScratchCard repo 提 OpenSpec change（合约改动 §7.1）→ M1 启动。
