# Handoff：完成 C4 + 全局收窄到「只支持 USDC + GLC」

> 新会话第一步：读本文件 + `tasks.md` + 协调文档 `../../../../.claude-workspace/coordination/2026Q2-async-draw-frontend.md`。
> 仓：`interface`（Next.js 静态导出 / pnpm / 纯 JS / wagmi2+viem2 / vitest）。分支 `feature/async-draw-frontend`。
> 别动 commit，除非用户明确要求（见内存 [[no-commit-each-step]]）。

## 用户拍板的两个决策（已锁定）

1. **币种全清（USDT/DAI + GLETH/WETH 全删）**：CoinList 共享元数据目录只保留 **GLC + USDC**，连 ETH 轨（GLETH/WETH）一并从共享层删除。这等于把协调文档里那个「独立全局去 ETH 币种跨产品 change」一起做了，**会打到 scratchcard / balance / 共享 hooks，不止 lottery**。
2. **i18n（任务 7.1）仍暂缓**：本轮不做 7 语言 lottery.* 重写。做完下面 2.2 + 8.2 后，把 7.1 挪到协调文档「待办（部署期/收尾）」，**然后归档 C4**（用户原话「仍暂缓，先归档其余」）。

## 关键事实（已核实，省去重新摸索）

- `address.json` 已是 **payToken 每链只剩 USDC**（无需再动 address.json 的 payToken）。
- `address.js` 的有效币列表 = `CoinList` 的 key ∩（GLC/GLETH 固定项 + payToken）。所以收窄 CoinList 是关键开关。
- **`PayCoin` 组件的 `setIsEth` 没有任何调用方**（全仓 grep 只命中定义处）→ ETH tab 整段是死代码，直接删。`isEth` 仅被传 `false`（issue/page.js、deposit.js）。
- **`greatCoin.js` 只被 `<GreatCoin isEth={false}>` 调用**（explore/page.js）→ 其 ETH 分支（fetchEthPool / GreatEthContractAddress / gleth / eth）全是死代码。
- **`mine/page.js:49` 仍有 `<MyInvestmentCoin isEth={true}>`**（投资 ETH 轨残留）→ 需删这一行/这一块。
- 测试基线：当前 **210 绿**，21 个 describe 文件。组件测试在 `*/__tests__/*.{test.js,jsx}`；lottery 的 issue/mine 还没有组件测试（8.2 要补）。

## 改动清单（按「共享层 → 消费端 → 测试」顺序做）

### A. 共享层
1. **`src/app/launch/hooks/globalVars.js`**
   - `CoinList`：删 `GLETH/DAI/USDT/WETH`，只留 `GLC`（isPermit）+ `USDC`（decimals 6, isPermit, icon）。
   - `ScratchCardPayCoins` → `['USDC']`。
   - `getCoinListByIsEth`：保留即可（无 isEth 币后 `(true)→[]`、`(false)→['GLC','USDC']`，调用方自然退化）。可选：若想更干净，删该 helper 并把 3 个调用方改成 `Object.keys(CoinList)`。
   - 可选清理（非阻塞）：`GreatEthDecimals` / `InvestmentMinDepositAssetsByEth`（ETH 投资残留，未被 lottery 用）。
2. **`src/app/launch/hooks/address.js`**
   - `_coinList` 删 `GLETH` 项。
   - 删 `isGreatEth`、`getIsEthCoin`、`getApproveSpender` 里的 WETH/GLETH/GreatEth 分支（GLC→PrizePool，其余→GreatCoin）。`getTokenName/getTokenDecimals` 里删 isGreatEth 分支。
   - ⚠ `getIsEthCoin` 被 `payCoin.js` 引用 → 同步改 payCoin.js（见 B1），否则报错。
3. **`src/app/launch/components/coinShow.js`**
   - 删 `dai/usdt/weth/gleth/eth/glieth` 工厂 + `coinShow` switch 里 DAI/USDT/WETH/GLETH 分支；同步改 export 列表。保留 `glc/usdc/gldc/glic`（gldc=DAO、glic=投资份额，属别的产品，留着）。
   - 改完同步其 importer：`balance/page.js`（删 gleth import）、`greatCoin.js`（删 eth/gleth import）。
4. **`src/app/launch/hooks/permit.js`**：删 `isDAI` 分支（DAI 已不存在），permit 统一走标准 EIP-2612 路径。

### B. 消费端
1. **`src/app/launch/lottery/issue/components/payCoin.js`**
   - 删 `usdtIncreaseAllowance` + `usdt_abi` import + 两处 `payCoin.name === 'USDT'` quirk。
   - 删 ETH tab 整块（`setIsEth &&` 的 JSX + `changeCoin` 里 `if (setIsEth) setIsEth(...)`）。
   - `payExecute` 里 `getIsEthCoin` 去掉，`_isEth` 恒 false：直接 `if (!options.asUnits) payAmount = parseAmount(...)`。
2. **`src/app/launch/scratchcard/issue/page.js`**：`getIsEthCoin` 不再解构；`STABLE_DECIMALS` 注释 `USDT/USDC`→`USDC`；`stableCoinList` 逻辑不变（ScratchCardPayCoins 已 ['USDC']）。
3. **`src/app/launch/scratchcard/explore/page.js`**：`card.isEth ? 'ETH'` 兜底可留（无害）；ScratchCardPayCoins 收窄后 coin filter 自然只剩 USDC。
4. **`src/app/launch/lottery/explore/components/greatCoin.js`**：删 isEth 分支，简化为单轨 GLC（删 fetchEthPool / GreatEthContractAddress / ethPool / gleth / eth）。explore/page.js 的 `<GreatCoin isEth={false} />` 可去掉 isEth prop。
5. **`src/app/launch/lottery/mine/components/myCoinBase.js`**：`coinList` 过滤 `'GLETH'` 的判断可留（无害）或简化；已是单轨 GLC。
6. **`src/app/launch/lottery/mine/page.js`**：删 `<MyInvestmentCoin isEth={true}>` 那块（投资 ETH 轨）。
7. **`src/app/launch/balance/page.js`**：删「DAO benefit pool · GLETH」Metric + `gleth` import + `getPoolBalance(true)` 的 eth 读取（DAO pool 只显示 GLC/erc20）。

### C. 测试
1. **`src/app/launch/hooks/__tests__/globalVars.test.js`**：重写 `CoinList / getCoinListByIsEth` 套件——断言 CoinList 只有 GLC+USDC（`expect(Object.keys(CoinList).sort()).toEqual(['GLC','USDC'])`）、`getCoinListByIsEth(false)→含 GLC/USDC`、`(true)→[]`。删 DAI/USDT/GLETH/WETH 断言。`formatAmount USDT decimals=6` 文案改 USDC（数值不变）。
2. **`src/app/launch/hooks/__tests__/address.test.jsx`**：删 `getApproveSpender('WETH')`、`getIsEthCoin GLETH/WETH true`、`getApproveSpender('USDT')`、`getTokenDecimals USDT` 等；`getIsEthCoin` 若删则相关用例移除。`arbitrumSepolia 空桶` 用例里去掉 getIsEthCoin('GLETH') 断言。
3. **新增组件测试（任务 8.2）**：
   - lottery `issue`：立即开奖开关分支（drawImmediately true→issueTicketAndDraw、false→issueTicket）。
   - lottery `mine/tickets`：按 drawState 渲染（Request Draw / recoverable / Claim Debt / Claim Payout）。
   - `PayCoin`：选项不暴露 DAI/WETH/GLETH（只 GLC/USDC）。
   - 用 `renderWithProviders` / `renderHookWithProviders`（见现有 `test/renderWithProviders`）。

## 验收
- `pnpm test:run` 全绿（基线 210，删旧断言+加组件测试后数字会变，确认无 fail）。
- `pnpm build` 通过（静态导出，确认无 import 报错）。
- grep 确认无残留：`grep -rn "GLETH\|WETH\|'USDT'\|'DAI'\|getIsEthCoin\|getCoinListByIsEth" src/app`（getCoinListByIsEth 若保留则允许）。

## 收尾（做完 A/B/C 后）
1. `tasks.md`：勾 2.2、8.2；7.1 标注移交协调文档。
2. 协调文档 `2026Q2-async-draw-frontend.md`：C4 状态 active→archived；把 i18n 7.1 写入「待办（部署期/收尾）」。
3. 归档 C4：`/openspec-archive-change` 或 `npx openspec archive async-draw-frontend-lottery -y`（delta spec 为 `## ADDED` 新能力，sync 时 create canonical spec）。
4. 询问用户是否 `git push` / commit（默认不提交）。

## 范围边界提醒
- 这是横切改动，碰 scratchcard / balance / 共享 hooks。CLAUDE.md 合约仓要走 `/security-review`，但**本仓是前端 interface，无合约改动**，不需安全门；只需 test + build 绿。
- 别碰合约 ABI / address.json 的 contracts 段。投资份额币 GLIC/GLDC（DAO）不在收窄范围，保留。
