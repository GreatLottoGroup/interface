# 前端合约同步改造方案（投资仓位 / 金库 / 渠道 / 管理员收敛 / 刮刮卡链上 SVG）

> 状态：设计草案（待 review）
> 日期：2026-06-25
> 范围：**跨仓**——主改 `interface`（前端 DApp）+ 一处 `GreatLottoCore` 合约改动（`InvestmentPosition` 加 `ERC721Enumerable`）。
> 合约侧已实现并部署、ABI/地址已同步到前端（`src/app/abi/*.json` 已含新合约、`address.json` 已补地址）。本次只做前端同步 + 上述一处合约枚举视图补充。
> 上游合约方案参考：
> - [GreatLottoCore/doc/investment-pool-nft-redesign.md](../../GreatLottoCore/doc/investment-pool-nft-redesign.md)（投资奖池即 NFT 仓位池）
> - [infrastructure/doc/sales-vault-redesign-design.md](../../infrastructure/doc/sales-vault-redesign-design.md)（DAO → ERC4626 金库）
> - [infrastructure/doc/sales-channel-optimization-design.md](../../infrastructure/doc/sales-channel-optimization-design.md)（渠道自提优化）

---

## 0. 一句话概括

把三仓的合约改动同步到前端：① 彩票投资从 ERC4626 份额改为**仓位 NFT**（创建 / 画廊 / 详情 / 领分润 / 退出，PC only）；② DAO 分红整体删除，替换为 **SalesVault（ERC4626 金库）申购 / 赎回**（PC only）；③ 销售渠道改为**分页列表 + 渠道方自提收益**（PC only）；④ 管理员可操作面收敛，**全面重写管理员面板**（PC only，owner 可见）；⑤ 刮刮卡卡面改为**读链上 `tokenURI` SVG**；⑥ 导航重构（移动端 3 tab、PC 加金库/渠道/管理员独立入口）。

唯一的合约改动：`GreatLottoCore` 的 `InvestmentPosition` 加 `ERC721Enumerable` + `listPositionsByOwner` 分页视图（前端「我的仓位画廊」枚举所需）。

---

## 1. 导航重构（骨架）

### 1.1 移动端底部导航：5 tab → 3 tab

现有 5 tab（彩票 / 刮刮卡 / 余额 / DAO / 渠道）收敛为 **3 tab**：

| tab | 内容 | 变化 |
|---|---|---|
| 彩票 | 现有彩票域 | 保留 |
| 刮刮卡 | 现有刮刮卡域 | 保留 |
| **我的** | 本次 = 余额 / 资产（现 `balance` 内容，迁到 `/launch/mine`） | **新**（替代「余额」tab，路由用 `/launch/mine`，未来所有个人相关功能收敛于此） |

删除：DAO tab、渠道 tab。

> **「我的」页本次范围**：仅 余额 / 资产（GLC/USDC 余额、充提）。彩票票 / 刮刮卡仍在各自 tab；投资仓位**不**进「我的」（PC only）。「我的」是未来个人功能的收敛容器，本次只搬入 balance。

> **路由 = `/launch/mine`**：现 [src/app/launch/mine/page.js](../src/app/launch/mine/page.js) 是个 redirect stub（跳 `/launch/lottery/mine/`），本次**替换为真实「我的」页**——把现 [balance/page.js](../src/app/launch/balance/page.js) 的余额/资产逻辑迁过来，并**去掉其对 `DaoBenefitPool` hook（`getPoolBalance`/`daoPool`）的引用**（DAO 已删，那段 DAO 池余额展示一并移除）。旧 `/launch/balance` 路由可删或改为 redirect 到 `/launch/mine`（保留旧链接不死）。

修改文件：[src/app/launch/components/bottomNav.js](../src/app/launch/components/bottomNav.js)（5 tab → 3 tab，第三个改「我的」指向 `/launch/mine`）。

### 1.2 PC 端 Header 菜单

| 菜单项 | 路由 | 可见性 | 变化 |
|---|---|---|---|
| 彩票 | `/launch/lottery` | 所有人 | 保留 |
| 刮刮卡 | `/launch/scratchcard` | 所有人 | 保留 |
| 我的 | `/launch/mine` | 所有人 | 余额/资产迁到此路由（移动端同源） |
| **金库** | `/launch/vault` | 连接用户 | **新**（SalesVault） |
| **渠道** | `/launch/channel` | 连接用户 | 重写 |
| **管理员** | `/launch/management` | **仅 owner** | 全面重写（沿用现有 `ownerNav` 注入） |

- 投资仓位入口：彩票域下 `/launch/lottery/investment`（PC only，重写）。移动端无入口。
- owner-only 菜单沿用 [src/app/launch/template.js](../src/app/launch/template.js) 的 `ownerNav` 注入机制（`isConnected && isOwner(accountAddress)` 才 push）。

修改文件：[src/app/launch/template.js](../src/app/launch/template.js)（navList 增减）、[src/app/components/header.js](../src/app/components/header.js)（如菜单项硬编码需同步）。

### 1.3 功能块 → 入口映射总表

| # | 功能 | 改动类型 | 入口 |
|---|---|---|---|
| 1+2 | 彩票投资 / 仓位管理 | 重写 `lottery/investment/` | PC only |
| 3 | DAO → 金库 | 删 `dao/`，新建 `vault/` | PC only |
| 4 | 管理员收敛 | 全面重写 `management/` | PC only（owner） |
| 5 | 销售渠道 | 重写 `channel/` | PC only |
| 6 | 刮刮卡 NFT SVG | 改读链上 `tokenURI` | 刮刮卡域内 |
| — | 导航 | 移动端 3 tab + PC 菜单 | 见 §1.1/§1.2 |

---

## 2. 投资仓位管理（功能块 1+2，PC only）

### 2.1 合约现状（GreatLottoCore，已实现）

- `InvestmentPosition`（`ERC721Permit`，**当前非 Enumerable**——见 §2.5 合约改动）：每笔投资一个独立 NFT，带链上 SVG（`InvestmentPositionSVG`）。
- `Position` 结构：`principal` / `poolRemaining` / `accruedBenefit` / `paidBenefit` / `benefitCap`(=本金×130%) / `createdAt`(uint64) / `alive`(bool)。
- 入口在 `PrizePool`（GreatLottoCore）：
  - `investmentDeposit(address token, uint256 amount, uint256 deadline) → positionId`
  - `investmentDepositWithSign(address token, uint256 amount, uint256 deadline, uint8 v, bytes32 r, bytes32 s) → positionId`（EIP-2612 permit）
  - `claimBenefit(uint256 positionId) → amount`
  - `investmentRedeem(uint256 positionId, uint256 deadline) → returned`
  - 视图：`getContractPool()` / `getTotalPoolRemaining()` / `getPositionPool(id)` / `getAccruedBenefit(id)` / `INVESTOR_BENEFIT_RATE()`(=680)
- NFT 视图：`InvestmentPosition.getPosition(id) → Position` / `getPositions(ids[]) → Position[]` / `tokenURI(id)`（base64 JSON + 内嵌 SVG）。
- 事件（`IPrizePool`）：`PositionOpened(holder, positionId, principal)` / `PositionClosed(holder, positionId, returned)` / `PositionZeroed(positionId)` / `BenefitClaimed(holder, positionId, amount)`。

### 2.2 创建仓位（Deposit）

重写 [src/app/launch/lottery/investment/components/deposit.js](../src/app/launch/lottery/investment/components/deposit.js)：

- 选币种（GLC / USDC）+ 输入金额。
- 调 `investmentDeposit(token, amount, deadline)`；若走 permit 则 `investmentDepositWithSign(...)`（spender 为 PrizePool）。金额单位：`parseAmount(str, decimals)`（GLC=18 / USDC=6），与现有 buy 流一致。
- 展示当前全局池信息：`getContractPool()` + `getTotalPoolRemaining()`，辅助判断入场时机。
- 风险提示：不保本（奖池即用来赔付）、68% 分润净利封 130%、退出只拿回 `poolRemaining + accruedBenefit`。

### 2.3 我的仓位画廊（Gallery）

重写 [src/app/launch/lottery/investment/components/myInvestment.js](../src/app/launch/lottery/investment/components/myInvestment.js)：

- 枚举我持有的仓位：`InvestmentPosition.listPositionsByOwner(me, offset, limit)`（§2.5 新增）→ 拿到 `positionId[]`。
- 批量读 `getPositions(ids)` → `Position[]`。
- 每个仓位渲染链上 SVG 缩略图：解 `tokenURI(id)` base64 JSON 取 `image`（SVG data URI），复用现有彩票 [getNftSVG](../src/app/launch/hooks/contracts/GreatLottoNft.js) 解码模式。
- 卡片角标：ALIVE / FROZEN、ROI（`(paidBenefit + poolRemaining) / principal`）、principal。
- RPC fan-out 用现有 [rpcChunk.chunkedAll](../src/app/launch/scratchcard/lib/rpcChunk.js) 控制并发（≤20 cps）。

### 2.4 仓位详情 + 操作

替代 [src/app/launch/lottery/investment/components/redeem.js](../src/app/launch/lottery/investment/components/redeem.js)，做成详情视图（页 / 弹窗）：

- 完整字段：本金、剩余池（`poolRemaining`）、可领分润（`accruedBenefit`）、累计分润进度（`paidBenefit` / `benefitCap` 进度条）、持有天数（`(now - createdAt)/86400`）、ROI、alive 状态。
- 大图链上 SVG（`tokenURI` image）。
- 操作：
  - **claimBenefit**：`claimBenefit(positionId)` 领取 `accruedBenefit`。
  - **redeem**：`investmentRedeem(positionId, deadline)` 退出，返还 `poolRemaining + accruedBenefit`，NFT 销毁。

### 2.5 合约改动（GreatLottoCore，跨仓部分）

**问题**：`InvestmentPosition` 当前只继承 `ERC721Permit`，**不是 `ERC721Enumerable`**，没有「列出某 owner 所有仓位」的链上方法。前端「我的仓位画廊」必须能枚举。

**改动**（对齐现有 `GreatLottoNFT` 的 Enumerable 模式）：

- `InvestmentPosition` 加继承 `ERC721Enumerable`（连带 `_update` / `_increaseBalance` / `supportsInterface` 的 `override` 解决，参照 [GreatLottoNFT.sol](../../GreatLottoCore/contracts/GreatLottoNFT.sol)）。
- 新增分页视图（镜像 `GreatLottoNFT.listTicketsByOwner`）：
  ```solidity
  function listPositionsByOwner(address owner, uint256 offset, uint256 limit)
      external view returns (uint256[] memory ids);
  // 或直接返回 Position[]（与 getPositions 合并）——实现时二选一，前端按返回值适配
  ```
- 连带：GreatLottoCore `forge test` 全绿、合约体积仍在 EIP-170 内、`InvestmentPosition.json` ABI 重新同步到前端。

> 这是本次**唯一**的合约源码改动；属上游打穿（改 NFT ABI），须过 GreatLottoCore 仓的 `forge test` + 重新同步 ABI。**合约仓必跑 `/security-review`**（Enumerable 的 `_update` 钩子涉及转移路径）。

### 2.6 前端 hooks 增删

- **删除**：[InvestmentCoin.js](../src/app/launch/hooks/contracts/InvestmentCoin.js) / [InvestmentBenefitPool.js](../src/app/launch/hooks/contracts/InvestmentBenefitPool.js) / [base/InvestmentCoinBase.js](../src/app/launch/hooks/contracts/base/InvestmentCoinBase.js)（旧 ERC4626 投资模型）。
- **新建**：`hooks/contracts/InvestmentPosition.js`（NFT 枚举 `listPositionsByOwner` + `getPositions` + `tokenURI` SVG 解码）。
- **修改**：[PrizePool.js](../src/app/launch/hooks/contracts/PrizePool.js) 补 `investmentDeposit` / `investmentDepositWithSign` / `claimBenefit` / `investmentRedeem` + 视图 getter。

---

## 3. 金库（SalesVault，替代 DAO，PC only）

### 3.1 合约现状（infrastructure，已实现）

- `SalesVault is ERC4626`，份额币 `GLSV`（"GreatLotto Sales Vault"），资产币 GLC，硬上限 `MAX_SHARES = 100_000_000 * 1e18`，`_decimalsOffset() = 6`（防 inflation attack）。
- 销售分润直接 `safeTransfer` GLC 进金库 → 抬高 `totalAssets`、不动 `totalSupply` → 每份额按比例自动增值（无需主动 `executeBenefit`）。
- 纯无特权 ERC4626：`deposit` / `mint` / `redeem` / `withdraw` 全公开；份额可 ERC20 二级流转。
- `maxMint(addr) = MAX_SHARES - totalSupply()`（顶满返 0）；`maxDeposit(addr) = convertToAssets(maxMint)`。
- `adminMint(shares, receiver)`（`DEFAULT_ADMIN_ROLE`，见 §5 管理员面板）。

### 3.2 前端页面（新建 `src/app/launch/vault/`，PC only）

Header「金库」入口（所有连接用户可见）。页面含：

- **我的份额价值**：`balanceOf(me)`（GLSV 份额）+ `convertToAssets(balanceOf(me))`（折算 GLC）；`previewRedeem(shares)` 预览赎回所得。
- **金库总览**：`totalAssets()`（累积销售分润 = 金库 GLC 余额）、`totalSupply()`、单份额价值（= totalAssets / totalSupply）。
- **申购（deposit / mint）**——**受剩余份额硬约束（用户明确要求）**：
  - 先查 `maxMint(me)`（= 剩余可铸份额 = `MAX_SHARES - totalSupply`）。
  - **`maxMint == 0`（无剩余份额）→ 申购入口禁用**（按钮置灰 + 提示「金库份额已满，须先有人赎回腾出额度」）。
  - **输入上限 = 剩余可申购量**：最大可输入的申购数量等于剩余份额对应的额度（按份额 `mint` 则 ≤ `maxMint`；按资产 `deposit` 则 ≤ `maxDeposit`）。输入框 clamp 到该上限，超出禁止提交。
  - UI 显式展示「剩余可申购份额：X」「剩余可申购 GLC：Y」。
  - 申购需先 approve GLC 给金库（ERC4626 标准）。
- **赎回（redeem / withdraw）**：按份额取回 GLC（`redeem(shares, me, me)`）。赎回会 `_burn` 减 supply、腾出申购额度。
- 机制说明：转入即增值、无需主动领取、初始铸满 1 亿份的预期行为（deposit 须先有 redeem 才有额度）。

### 3.3 删除 / 新建

- **删除**：[src/app/launch/dao/](../src/app/launch/dao/) 整目录（`page.js` / `components/myDao.js` / `beneficiaryList.js` / `benefitPool.js`）。
- **删除 hooks**：[DaoCoin.js](../src/app/launch/hooks/contracts/DaoCoin.js) / [DaoBenefitPool.js](../src/app/launch/hooks/contracts/DaoBenefitPool.js) / [base/BeneficiaryBase.js](../src/app/launch/hooks/contracts/base/BeneficiaryBase.js) / [base/BenefitPoolBase.js](../src/app/launch/hooks/contracts/base/BenefitPoolBase.js)。
  - ⚠️ `BeneficiaryBase.js` 被旧投资模型 `InvestmentCoinBase.js` 复用——后者也删（§2.6），确认无其它引用后一并清除（参见记忆 `interface-abi-drift-dao-benefit.md`）。
- **新建 hook**：`hooks/contracts/SalesVault.js`（`balanceOf` / `convertToAssets` / `previewRedeem` / `totalAssets` / `totalSupply` / `maxMint` / `maxDeposit` / `deposit` / `mint` / `redeem` / `withdraw`）。
- ABI `SalesVault.json` 已同步、`address.json` 已含 `SalesVaultContractAddress`。

---

## 4. 销售渠道（SalesChannel 重写，PC only）

### 4.1 合约现状（infrastructure，已实现）

- 去 `status` / `disableChannel` / `enableChannel`。`ChannelInfo { uint256 id; address chn; string name; }`。
- 分页：`getChannelsPaged(uint256 startId, uint256 count) → ChannelInfo[]`（`count ≤ 20`，超出 revert）。
- 渠道分润改记账 + 自提：
  - `creditChannel(chnId, amount)`（PARTNER，PrizePool 调，前端不调）
  - `withdraw()`（渠道方自提，强制提到 `msg.sender` 自己；待提为 0 revert）
  - `pendingOf(chnId)` / `accruedOf(chnId)` / `withdrawnOf(chnId)`
  - `totalAccrued()` / `totalWithdrawn()`（全局口径）
- `getChannelByAddr(addr) → (uint id, string name)` / `getChannelById(id) → (address chn, string name)`（均去 status）。
- `registerChannel(name, deadline)` / `changeChannelName(name, deadline)` / `getChannelCount()`。

### 4.2 前端页面（重写 `src/app/launch/channel/`，PC only）

Header「渠道」入口（所有连接用户可见）。

- **我的渠道**（重写 [components/myChannel.js](../src/app/launch/channel/components/myChannel.js)）：
  - `getChannelByAddr(me)` → 已注册则显示 id / name + **待提收益 `pendingOf(id)` + 提取按钮 `withdraw()`** + 累计入账 `accruedOf(id)` / 累计已提 `withdrawnOf(id)`。
  - 未注册 → `registerChannel(name, deadline)`。
  - 已注册 → 可 `changeChannelName(name, deadline)`。
- **渠道列表**（重写 [components/channelList.js](../src/app/launch/channel/components/channelList.js)）：
  - 改用 `getChannelsPaged(startId, count)` 分页遍历（startId 从 1，count ≤ 20）。
  - 去掉启用 / 禁用 UI、去 status 解构。
- **全局口径**（展示，用户确认要展示）：`totalAccrued()` / `totalWithdrawn()` + 派生「全局待提 = totalAccrued − totalWithdrawn」。

### 4.3 hooks 修改

修改 [hooks/contracts/SalesChannel.js](../src/app/launch/hooks/contracts/SalesChannel.js)：

- **删**：`disableChannel` / `enableChannel` / `statusEl`（及任何 status 字段解构）。
- **加**：`getChannelsPaged` / `withdraw` / `pendingOf` / `accruedOf` / `withdrawnOf` / `totalAccrued` / `totalWithdrawn`。
- **改**：`getChannelByAddr` / `getChannelById` 返回值去 status 解构（新签名 2 返回值）。
- ABI `SalesChannel.json` 已同步。

移动端渠道 tab 删除（§1.1）。

---

## 5. 管理员面板（全面重写，PC only，owner 可见）

### 5.1 原则

全面重写 [src/app/launch/management/](../src/app/launch/management/)，只保留实际存在的 `onlyRole(DEFAULT_ADMIN_ROLE)` 函数（已全工作区 grep 核实）。删除旧 DAO / 治理币面板（`daoM.js` / `govCoinM.js`）。真权限由合约 `onlyRole` 强制，前端 `isOwner` 仅 UI 守卫（沿用 [management/template.js](../src/app/launch/management/template.js) 路由门 + [template.js](../src/app/launch/template.js) 的 `ownerNav` 注入）。

### 5.2 admin 函数清单（按合约分组）

| 分组 | 合约 | 函数 | 来源 |
|---|---|---|---|
| **分润率** | ScratchCard PrizePool + GreatLottoCore PrizePool（经 PrizePoolBase） | `setSellBenefitRate(uint16 rate)`（≤50‰） | infrastructure PrizePoolBase |
| **NFT SVG 升级** | ScratchCardNFT | `changeNFTSVGAddress(address)` | ScratchCard |
| | GreatLottoNFT | `changeNFTSVGAddress(address)` | GreatLottoCore |
| | InvestmentPosition | `changeSVGAddress(address)` | GreatLottoCore |
| **Entropy 治理** | ScratchCard + GreatLotto（经 EntropyConsumerBase） | `setEntropyProvider(address)` / `setCallbackGasLimit(uint32)` / `setEntropyTimeout(uint64)` | infrastructure EntropyConsumerBase |
| **金库补铸** | SalesVault | `adminMint(uint256 shares, address receiver)`（≤1 亿上限） | infrastructure SalesVault |
| **GLC 维护** | GreatLottoCoin | `recover()`（铸 token 余额与 GLC 供应量差额） | infrastructure GreatLottoCoin |
| **PARTNER 角色接线** | 各 `AccessControlPartnerContract` 合约 | `grantRole(PARTNER_CONTRACT_ROLE, contractAddr)` / `revokeRole(...)`（即现 `setcaller` 能力） | infrastructure AccessControlPartnerContract |
| **测试链 GLC（保留）** | GreatLottoCoinTest | `mintFor(address recipient, uint256 amount)` / `burnFrom(address account, uint256 amount)` | infrastructure（现 `minttestcoin`） |

### 5.3 面板结构

- 按上表分组渲染面板组件（替代现有 `components/*M.js`）。每组一个卡片，列出该组 admin 操作的表单。
- **`grantRole`** 注意：`AccessControlPartnerContract.grantRole` 被 override 成**只允许授给合约地址（非 EOA）**——前端表单提示「须填合约地址」。
- **测试链 mint/burn（`minttestcoin`）保留**，但**仅在测试网络 chainId 显示**（31337 / 84532 / 421614 等），主网（8453 / 42161）隐藏该面板。保留现有 [minttestcoin/abi/GreatLottoCoinTest.json](../src/app/launch/management/minttestcoin/abi/GreatLottoCoinTest.json)。
- `setcaller`（PARTNER grantRole）整合进「PARTNER 角色接线」分组。

### 5.4 删除

- 旧面板：`management/components/daoM.js` / `govCoinM.js`（DAO/治理币已删）。
- `nftM.js` 改写为「NFT SVG 升级」分组（3 个 NFT 的 changeSVGAddress）。

---

## 6. 刮刮卡 NFT 链上 SVG（功能块 6）

### 6.1 合约现状（ScratchCard，已实现）

- `ScratchCardNFT.tokenURI(uint256 tokenId)` → 经 `IScratchCardNFTSVG(NFTSVGAddress).tokenURI(card, ctx)` 返回 base64 JSON + 内嵌 SVG。
- 按 tokenId 是 Card 还是 Ticket 分支组装 SVG 上下文。
- `changeNFTSVGAddress`（admin，热替换渲染逻辑，见 §5）。

### 6.2 前端改造

- 刮刮卡卡面 / 列表（现 [scratchcard/components/CardArtwork.jsx](../src/app/launch/scratchcard/components/CardArtwork.jsx) 的消费方）改为**读链上 `tokenURI(tokenId)`**，解 base64 JSON 取 `image`（SVG data URI），复用彩票 `getNftSVG` 解码模式。
- [hooks/contracts/ScratchCardNFT.js](../src/app/launch/hooks/contracts/ScratchCardNFT.js) 加 `getNftSVG(tokenId)`（读 `tokenURI` + base64 解码）。
- 渲染：链上 SVG 字符串用 `<img src={dataUri}>` 或 `dangerouslySetInnerHTML`（沿用彩票现有方式）。
- **弃用 / 删除**：[scratchcard/lib/cardArt.js](../src/app/launch/scratchcard/lib/cardArt.js) + `CardArtwork.jsx` 的客户端手生成逻辑（确认无其它消费方后删）。

> 与彩票 NFT SVG 渲染统一后，钱包 / 二级市场看到的卡面与站内一致。RPC 读 `tokenURI` 成本：列表场景用 `rpcChunk` 控并发；可按需缓存（卡面在 Card 生命周期内基本不变，Ticket 铸出后固定）。

---

## 7. 改造范围汇总（按文件）

### 7.1 interface（主改）

| 操作 | 路径 |
|---|---|
| 改 | `components/bottomNav.js`（3 tab，「我的」→`/launch/mine`）、`launch/template.js`（PC 菜单，Balance→Mine）、`components/header.js`（如硬编码） |
| 重写 | `launch/mine/page.js`（redirect stub → 真实「我的」页：迁入 balance 逻辑、去 DaoBenefitPool 引用）；`launch/balance/` 删或改 redirect 到 `/launch/mine` |
| 重写 | `launch/lottery/investment/`（deposit / myInvestment / redeem→详情） |
| 新建 | `launch/vault/`（金库页 + 组件） |
| 重写 | `launch/channel/`（myChannel / channelList） |
| 全面重写 | `launch/management/`（按 admin 分组；保留 minttestcoin 限测试链） |
| 改 | `launch/scratchcard/`（卡面改读链上 tokenURI） |
| 删 | `launch/dao/` 整目录 |
| 新建 hook | `hooks/contracts/InvestmentPosition.js` / `SalesVault.js` |
| 改 hook | `hooks/contracts/PrizePool.js`（投资入口）/ `SalesChannel.js`（自提 + 分页）/ `ScratchCardNFT.js`（getNftSVG） |
| 删 hook | `InvestmentCoin.js` / `InvestmentBenefitPool.js` / `DaoCoin.js` / `DaoBenefitPool.js` / `base/InvestmentCoinBase.js` / `base/BeneficiaryBase.js` / `base/BenefitPoolBase.js` |
| 删 | `scratchcard/lib/cardArt.js`（确认无消费方后） |
| i18n | `messages/*.json`（7 语言）补金库 / 仓位 / 渠道自提 / 管理员新串；删 DAO 串 |

### 7.2 GreatLottoCore（唯一合约改动）

| 操作 | 路径 |
|---|---|
| 改 | `contracts/InvestmentPosition.sol`（加 `ERC721Enumerable` + `listPositionsByOwner`） |
| 改 | `contracts/interfaces/IInvestmentPosition.sol`（声明新视图） |
| 测试 | `forge test` 全绿 + 体积检查 |
| ABI | 重新同步 `InvestmentPosition.json` 到 interface |
| review | 合约改动必跑 `/security-review` |

---

## 8. 风险与边界

| 风险 | 说明 | 缓解 |
|---|---|---|
| **hook 删除波及面** | `BeneficiaryBase.js` / `InvestmentCoinBase.js` 被旧 DAO + 旧投资双引用（记忆 `interface-abi-drift-dao-benefit.md` 记录过静默漂移） | 删前 grep 全部引用；vitest 跑通 |
| **金库初始即满 deposit revert** | `maxMint==0` 时 deposit 必 revert，易误判 bug | §3.2 申购入口禁用 + 明示「须先 redeem 腾额度」；输入 clamp 到 maxMint |
| **仓位枚举依赖合约改动** | 「我的仓位画廊」依赖 `listPositionsByOwner`，合约未改则画不出 | §2.5 合约改动是前置依赖；改 + 重测 + 同步 ABI 后前端才能联调 |
| **链上 tokenURI RPC 成本** | 刮刮卡列表逐张读 tokenURI 增加 RPC | `rpcChunk` 控并发 + 按 token 缓存（卡面基本不变） |
| **测试链 mint/burn 误现主网** | minttestcoin 主网不应可见 | §5.3 仅测试 chainId 显示 |
| **静态导出无服务端** | 事件回扫 / RPC 都在客户端；本次未选事件回扫方案（用合约枚举），减轻此风险 | 仓位 / 渠道 / 金库均用合约视图，不依赖事件回扫 |

---

## 9. 验收

- `pnpm build` 通过（静态导出 `out/`）；`pnpm lint` 干净。
- `pnpm test:run` vitest 全绿（删 DAO/旧投资相关测试，补金库 / 仓位 / 渠道自提测试）。
- GreatLottoCore `forge test` 全绿（InvestmentPosition Enumerable 改动）+ ABI 同步。
- 联调：仓位创建 / 画廊枚举 / 领分润 / 退出；金库申购（受剩余份额限）/ 赎回；渠道注册 / 改名 / 分页列出 / 查待提 / 自提；管理员各 admin 函数；刮刮卡卡面链上 SVG 渲染。
- 移动端 3 tab、PC 菜单（金库 / 渠道 / 管理员 owner-only）显示正确。
- 三道 review 门：`/flow-review-spec`（方案）→ `requesting-code-review`（代码）→ `/security-review`（GreatLottoCore 合约改动必跑）。

---

## 10. 实施顺序（建议）

1. **GreatLottoCore 合约改动**（§2.5）：加 Enumerable + `listPositionsByOwner` → `forge test` 绿 → 同步 `InvestmentPosition.json` ABI。（前置依赖，先行）
2. **导航骨架**（§1）：移动端 3 tab + PC 菜单（含空壳 vault / 重写 channel / management 路由）。
3. **删除旧机制**：`dao/` + 旧投资 hooks + `BeneficiaryBase`/`BenefitPoolBase`（grep 清引用，vitest 绿）。
4. **金库**（§3）→ **渠道**（§4）→ **投资仓位**（§2）→ **管理员**（§5）→ **刮刮卡 SVG**（§6）。
5. **i18n** 补串（7 语言）。
6. 三道 review 门。
