# 合约依赖关系

整个协议横跨三个代码仓库——**基础设施**（infrastructure）、**彩票**（GreatLottoCore）、**刮刮卡**（ScratchCard）——合约之间按分层互相调用。下图展示各主合约的调用 / 依赖关系（箭头方向 = 调用方 → 被调方）。

![合约调用依赖关系图](/docs-assets/contract-deps.svg)

> 图与下文聚焦核心调用与资金流；只读依赖未画出——例如入口合约 `GreatLotto` / `ScratchCard` 会调 `GreatLottoCoin.checkToken` 校验支付币种白名单（不涉及资金，资金统一经 `PrizePool` 走）。

## 分层

- **外部服务**：`Pyth Entropy V2`（链外 VRF 随机数）、`USDC`（底层稳定币，ERC-20）。
- **业务入口**：`GreatLotto` / `ScratchCard`——用户交易入口，请求开奖、驱动结算。
- **奖池**：`PrizePool`（彩票 / 刮刮卡各一个）——持有资金、结算奖金、拆分分润。
- **NFT**：`GreatLottoNFT`（ERC-721）/ `InvestmentPosition`（ERC-721，投资仓位也是 NFT）/ `ScratchCardNFT`（ERC-6909，Card 与 Ticket 共存）。
- **基础设施**：`GreatLottoCoin`（GLC，ERC-20）/ `SalesChannel`（渠道账本）/ `SalesVault`（ERC-4626）——**两个产品共享**。

> 集成了代币标准的合约在图中标注了规范：ERC-20（GLC / USDC）、ERC-721（GreatLottoNFT / InvestmentPosition）、ERC-6909（ScratchCardNFT）、ERC-4626（SalesVault）。

## 彩票（GreatLotto）的调用

- `GreatLotto` → `Pyth Entropy`：请求开奖随机数，回调内自动结算。
- `GreatLotto` → `GreatLottoNFT`：铸造 / 管理彩票 NFT。
- `GreatLotto` → `PrizePool`：收款、结算普通奖 / 头奖、记债权。
- `PrizePool` → `InvestmentPosition`：铸造 / 管理投资仓位 NFT。
- `PrizePool` → `GreatLottoCoin`：收款时按 1:1 铸造 GLC（外币/USDC 支付路径；用户直接用 GLC 支付则走转账、不铸造）。
- `PrizePool` → `SalesChannel`：渠道分润记账（`creditChannel`）。
- `PrizePool` → `SalesVault`：销售利润注入（抬高金库净值）。

## 刮刮卡（ScratchCard）的调用

- `ScratchCard` → `Pyth Entropy`：请求开奖随机数，回调内铸奖票、付奖。
- `ScratchCard` → `ScratchCardNFT`：`createCard` / `mintCard` / `burnCardForDraw` / `mintTickets`。
- `ScratchCard` → `PrizePool`：`collectForIssue` / `collectForBuy` / `payBonus`。
- `PrizePool` → `GreatLottoCoin` / `SalesChannel` / `SalesVault`：与彩票同理（铸 GLC、渠道分润、销售金库）。

## 基础设施

- **GreatLottoCoin (GLC)**：把 `USDC` 按 1:1 价值包装为统一结算币，被各 `PrizePool` 以 PARTNER 身份铸造；任何持有者可随时 1:1 赎回 USDC。
- **SalesChannel**：渠道注册表 + 分润托管账本，`PrizePool` 记账、渠道方自提。
- **SalesVault**：ERC-4626 销售利润金库，`PrizePool` 直接转入 GLC 抬净值，份额持有人按净值提取。

## 权限（PARTNER_CONTRACT_ROLE）

跨合约调用靠 **PARTNER_CONTRACT_ROLE** 授权，**只授合约、不授 EOA**——调用方需持有被调方的该角色：

- `GreatLottoCoin` / `SalesChannel` 把角色授予**两个 `PrizePool`**（使其可铸 GLC、记渠道账）。
- `GreatLottoNFT` 授予 `GreatLotto`；`InvestmentPosition` 授予彩票 `PrizePool`。
- `ScratchCardNFT` 授予 `ScratchCard`；`PrizePool` 授予对应业务入口。
- `SalesVault` **无** PARTNER 角色（仅接收转账 + owner 的 `adminMint`）；`Pyth Entropy` 为外部合约、不属本协议权限体系。

> 各合约对外接口见本组下的各合约页面（仅列该合约**自身声明**的方法；继承自 OpenZeppelin 的标准方法——如 ERC-20 的 `transfer`/`approve`、ERC-4626 的 `deposit`/`redeem`——遵循对应标准，未在页面重复）。
