# Tasks

> 每个任务的逐步代码与命令见实现计划 [doc/contract-sync-renovation-plan.md](../../../doc/contract-sync-renovation-plan.md)（阶段 A–I 一一对应）。
> 验证命令：前端 `cd interface && pnpm build && pnpm test:run && pnpm lint`；合约 `cd GreatLottoCore && forge test`。
> **不主动 commit**（用户偏好）——提交由用户显式触发。

## 1. 合约前置（GreatLottoCore，阶段 A）

- [x] 1.1 `InvestmentPosition` 加 `ERC721Enumerable` + `listPositionsByOwner`/`getPositionsByOwner` 分页视图 + override 消歧（`_update`/`_increaseBalance`/`supportsInterface`）；`IInvestmentPosition` 声明新视图 + `InvestmentPositionBatchTooLarge` + `MAX_OWNER_QUERY_LIMIT`
- [x] 1.2 写枚举 + 转让正确性测试（枚举铸出仓位 / 转让后归属迁移 / 超 limit revert）
- [x] 1.3 `forge test` 全绿 + `npx hardhat compile` 体积检查（EIP-170 内）
- [x] 1.4 从 artifacts 重新同步 `InvestmentPosition.json` 到 interface，验证含 `listPositionsByOwner`/`getPositionsByOwner`/`tokenOfOwnerByIndex`

## 2. 导航骨架（阶段 B）

- [x] 2.1 移动端 `bottomNav.js` 5 tab → 3 tab（彩票/刮刮卡/我的→`/launch/mine`），删 DAO/渠道/未用 icon
- [x] 2.2 PC `template.js` 菜单：productNav 不变；sharedNav 改 Mine/Vault/Channel；ownerNav 注入不变
- [x] 2.3 `mine/page.js` redirect stub → 真实页（迁 balance 逻辑、删 `DaoBenefitPool` 引用）；`balance/page.js` 改 redirect 到 `/launch/mine`
- [x] 2.4 `pnpm build` 通过，grep 确认 mine/balance 无 DAO 引用残留

## 3. 删除旧 DAO + 旧投资机制（阶段 C）

- [x] 3.1 grep 列出 `DaoCoin`/`DaoBenefitPool`/`InvestmentCoin`/`InvestmentBenefitPool`/`BeneficiaryBase`/`BenefitPoolBase`/`launch/dao` 全部消费方
- [x] 3.2 删 `launch/dao/` + 7 个旧 hooks（DaoCoin/DaoBenefitPool/InvestmentCoin/InvestmentBenefitPool + base/BeneficiaryBase/BenefitPoolBase/InvestmentCoinBase）
- [x] 3.3 `lottery/investment/` 临时桩化（page redirect + 删旧组件，阶段 6 重建），删 DAO/旧投资相关 vitest
- [x] 3.4 `pnpm build && pnpm test:run` 全绿（无悬空 import）

## 4. 金库（SalesVault，阶段 D）

- [x] 4.1 新建 `hooks/contracts/SalesVault.js`（视图 sharesOf/totalSupply/totalAssets/convertToAssets/previewRedeem/maxMint/maxDeposit/assetAddress + 写 deposit/mintShares/redeem）
- [x] 4.2 `vault/components/vaultOverview.js`（总资产/总份额/单份额价值/我的份额+折算）
- [x] 4.3 `vault/components/deposit.js`（**核心：maxMint==0 禁用、输入 clamp 到 maxDeposit、approve GLC**）
- [x] 4.4 `vault/components/redeem.js`（previewRedeem 预览 + redeem）
- [x] 4.5 `vault/page.js` 组合 + 机制说明文案
- [x] 4.6 `pnpm build` 通过；本地连测试链验证申购上限与赎回

## 5. 销售渠道（阶段 E）

- [x] 5.1 重写 `hooks/contracts/SalesChannel.js`（去 status/disable/enable；加 getChannelsPaged/withdraw/pendingOf/accruedOf/withdrawnOf/totalAccrued/totalWithdrawn；getChannelByAddr/ById 去 status 解构；getDeadline 须 await）
- [x] 5.2 重写 `channel/components/myChannel.js`（注册/改名/待提/自提 withdraw）
- [x] 5.3 重写 `channel/components/channelList.js`（getChannelsPaged 分页 + 全局口径 totalAccrued/totalWithdrawn）
- [x] 5.4 `pnpm build` 通过；本地验证注册/改名/分页/全局口径/自提

## 6. 投资仓位管理（阶段 F，PC only）

- [x] 6.1 `hooks/contracts/PrizePool.js` 补投资入口（investmentDeposit/claimBenefit/investmentRedeem + getContractPool/getTotalPoolRemaining；getDeadline 须 await）
- [x] 6.2 新建 `hooks/contracts/InvestmentPosition.js`（listPositionsByOwner/getPositionsByOwner/getPosition/getPositions/getPositionSVG）
- [x] 6.3 `lottery/investment/components/deposit.js`（选币种+金额+approve+investmentDeposit+全局池展示+风险提示）
- [x] 6.4 `lottery/investment/components/myInvestment.js`（画廊：枚举+批量账本+链上 SVG 缩略图+ALIVE/FROZEN/ROI 角标，chunkedAll 控并发）
- [x] 6.5 `lottery/investment/components/positionDetail.js`（完整字段+大图 SVG+claimBenefit+redeem）
- [x] 6.6 `lottery/investment/page.js` 组合（覆写阶段 3 placeholder）
- [x] 6.7 `pnpm build` 通过；本地验证创建→画廊→详情→claim/redeem

## 7. 管理员面板（阶段 G，PC only owner 可见）

- [x] 7.1 各 hook 补 admin 写方法（SalesVault.adminMint / PrizePool+ScratchCardPrizePool.setSellBenefitRate / ScratchCardNFT.changeNFTSVGAddress / InvestmentPosition.changeSVGAddress / GreatLotto+ScratchCard entropy setters / GreatLottoCoin.recover / grantRole+revokeRole）
- [x] 7.2 删 `management/components/daoM.js`/`govCoinM.js`
- [x] 7.3 写分组面板组件（benefitRateM/nftSvgM/entropyM/vaultM/glcM/partnerRoleM）
- [x] 7.4 `management/page.js` 组合 + 测试链守卫（minttestcoin 仅 31337/84532/421614 显示，主网隐藏）
- [x] 7.5 `pnpm build` 通过；本地 owner 验证各面板、非 owner 拦截、主网隐藏 mint/burn

## 8. 刮刮卡链上 SVG（阶段 H）

- [x] 8.1 `hooks/contracts/ScratchCardNFT.js` 加 `getNftSVG(tokenId)`（读 tokenURI + base64 解码）
- [x] 8.2 grep CardArtwork/cardArt 消费方；新建 `CardSvgImage.jsx`，各消费方改渲染链上 SVG（列表用 chunkedAll）
- [x] 8.3 **保留** `CardArtwork.jsx` + `lib/cardArt.js`（发行草稿预览 cardDraft 仍需，无 tokenId 无法读链上 SVG）；仅 5 个已铸卡消费方改链上 SVG，issue 草稿不动。cardArt.test.js 保留。（spec REMOVED 已据此软化）
- [x] 8.4 `pnpm build && pnpm test:run` 全绿；本地验证卡面链上 SVG 渲染

## 9. i18n + 验收（阶段 I）

- [x] 9.1 `messages/en.json` 加 Vault/Investment/Channel/Management 命名空间串（共 139 keys）。注：本仓无既有 Dao i18n 串（DAO 从未 i18n 化），无串可删
- [x] 9.2 同步其余 6 语言（es/fr/ja/pt/zh-CN/zh-HK）key 齐全（4 命名空间 key-parity 已校验一致）；en/zh-CN/zh-HK 真译，es/fr/ja/pt 英文占位（key 齐全，next-intl deep-merge 兜底）
- [x] 9.3 全量验收：interface `pnpm build && pnpm test:run && pnpm lint` 全绿 + GreatLottoCore `forge test` 全绿
- [x] 9.4 三道 review 门：`/flow-review-spec` → `requesting-code-review` → `/security-review`（GreatLottoCore 合约改动必跑）
