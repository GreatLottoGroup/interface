# 前端合约同步改造 实现计划（投资仓位 / 金库 / 渠道 / 管理员 / 刮刮卡 SVG）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把三仓合约改动同步到 interface 前端：投资 ERC4626→仓位 NFT、DAO→SalesVault 金库、渠道自提优化、管理员面板收敛、刮刮卡链上 SVG，并重构导航。

**Architecture:** 主改 `interface`（Next.js 14 App Router / 纯 JS / pnpm / wagmi2+viem2 / 静态导出）。唯一合约改动在 `GreatLottoCore`（`InvestmentPosition` 加 `ERC721Enumerable` + `listPositionsByOwner`，前端仓位枚举的前置依赖）。按依赖顺序分 8 阶段：合约改动 → 导航骨架 → 删旧机制 → 金库 → 渠道 → 投资仓位 → 管理员 → 刮刮卡 SVG → i18n。

**Tech Stack:** Solidity 0.8.26 + Foundry（GreatLottoCore）；Next.js 14 / React / wagmi 2 / viem 2 / Vitest / next-intl / Tailwind（interface）。

**方案依据:** [contract-sync-renovation-design.md](./contract-sync-renovation-design.md)

---

## 关键约定（所有任务通用）

- **不主动 commit**：用户偏好 —— 每个 Task 末尾的 commit step 仅在用户明确要求时执行；否则跳过 commit，仅完成代码 + 测试。（保留 commit step 文本供需要时用。）
- **前端测试命令**：`cd interface && pnpm test:run`（vitest 单跑）。`pnpm build` 验证静态导出。`pnpm lint` 查 lint。
- **合约测试命令**：`cd GreatLottoCore && forge test`。
- **金额单位**：一律 `bigint`；显示 `formatAmount(amt, decimals)`、输入 `parseAmount(str, decimals)`；GLC=18、USDC=6。
- **hook 范式**：`readContract(config, {address, abi, functionName, args})` 读；`useWrite()` 的 `write({account, address, abi, functionName, args})` 写（见 [GreatLottoNft.js](../src/app/launch/hooks/contracts/GreatLottoNft.js)）。
- **SVG 解码范式**：复用 `getNftSVG`（解 `data:application/json;base64,` → JSON → `image` 的 `data:image/svg+xml;base64,` → SVG 字节）。
- **RPC fan-out 控并发**：枚举多 token 用 [rpcChunk.chunkedAll(items, 20, fn)](../src/app/launch/scratchcard/lib/rpcChunk.js)。

---

## 文件结构（决策锁定）

**GreatLottoCore（合约）**
- 改 `contracts/InvestmentPosition.sol` — 加 `ERC721Enumerable` + `listPositionsByOwner` + `getPositionsByOwner`（多继承 override 消歧）。
- 改 `contracts/interfaces/IInvestmentPosition.sol` — 声明新视图 + `InvestmentPositionBatchTooLarge` error + `MAX_OWNER_QUERY_LIMIT`。
- 改 `test/foundry/*InvestmentPosition*.t.sol` — 加枚举 + 转让后枚举正确性测试。

**interface（前端）**
- 导航：`launch/components/bottomNav.js`、`launch/template.js`。
- 「我的」：`launch/mine/page.js`（stub→真实页）、`launch/balance/`（删或 redirect）。
- 金库：`launch/vault/page.js` + `launch/vault/components/{vaultOverview,deposit,redeem}.js`、`hooks/contracts/SalesVault.js`。
- 渠道：`launch/channel/components/{myChannel,channelList}.js`、`hooks/contracts/SalesChannel.js`。
- 投资仓位：`launch/lottery/investment/components/{deposit,myInvestment,positionDetail}.js`、`hooks/contracts/InvestmentPosition.js`、`hooks/contracts/PrizePool.js`。
- 管理员：`launch/management/page.js` + `launch/management/components/{benefitRateM,nftSvgM,entropyM,vaultM,glcM,partnerRoleM}.js`；测试链 mint/burn 保留现有 `launch/management/minttestcoin/`（仅测试链显示）。
- 刮刮卡 SVG：`hooks/contracts/ScratchCardNFT.js`、刮刮卡卡面组件、删 `scratchcard/lib/cardArt.js`。
- 删：`launch/dao/`、`hooks/contracts/{DaoCoin,DaoBenefitPool,InvestmentCoin,InvestmentBenefitPool}.js`、`hooks/contracts/base/{BeneficiaryBase,BenefitPoolBase,InvestmentCoinBase}.js`。
- i18n：`messages/*.json`（7 语言）。

---

# 阶段 A：GreatLottoCore 合约改动（前置依赖）

> 投资仓位画廊枚举的前置。先行：改合约 → forge test 绿 → 同步 ABI 到前端。

### Task A1：InvestmentPosition 加 ERC721Enumerable

**Files:**
- Modify: `GreatLottoCore/contracts/interfaces/IInvestmentPosition.sol`
- Modify: `GreatLottoCore/contracts/InvestmentPosition.sol`
- Test: `GreatLottoCore/test/foundry/InvestmentPosition.t.sol`（若不存在则新建）

- [ ] **Step 1: 在接口声明新视图 + error + 常量**

在 `IInvestmentPosition.sol` 接口体内加入（紧跟现有 `getPositions` 声明之后）：

```solidity
    error InvestmentPositionBatchTooLarge(uint256 requested, uint256 max);

    /// @notice 分页返回 owner 持有的仓位 tokenId，区间 [offset, offset+limit)。limit ≤ MAX_OWNER_QUERY_LIMIT。
    function listPositionsByOwner(address owner, uint256 offset, uint256 limit)
        external view returns (uint256[] memory ids);

    /// @notice 分页返回 owner 持有仓位的完整 Position，区间 [offset, offset+limit)。limit ≤ MAX_OWNER_QUERY_LIMIT。
    function getPositionsByOwner(address owner, uint256 offset, uint256 limit)
        external view returns (Position[] memory out);
```

- [ ] **Step 2: 改 InvestmentPosition.sol — 加 Enumerable 继承 + 视图 + override 消歧**

在 import 区加：
```solidity
import '@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol';
```

改合约声明（加 `ERC721Enumerable`）：
```solidity
contract InvestmentPosition is ERC721Permit, ERC721Enumerable, IInvestmentPosition, AccessControlPartnerContract, NoDelegateCall, IErrors {
```

在合约内加常量（紧跟 `_nextId` 声明后）：
```solidity
    uint256 public constant MAX_OWNER_QUERY_LIMIT = 32;
```

加两个分页视图（放在 `getPositions` 之后）：
```solidity
    function listPositionsByOwner(address owner, uint256 offset, uint256 limit)
        external view returns (uint256[] memory ids)
    {
        if (limit > MAX_OWNER_QUERY_LIMIT) {
            revert InvestmentPositionBatchTooLarge(limit, MAX_OWNER_QUERY_LIMIT);
        }
        uint256 bal = balanceOf(owner);
        if (offset >= bal) {
            return new uint256[](0);
        }
        uint256 end = offset + limit;
        if (end > bal) {
            end = bal;
        }
        uint256 n = end - offset;
        ids = new uint256[](n);
        for (uint256 i = 0; i < n; i++) {
            ids[i] = tokenOfOwnerByIndex(owner, offset + i);
        }
    }

    function getPositionsByOwner(address owner, uint256 offset, uint256 limit)
        external view returns (Position[] memory out)
    {
        if (limit > MAX_OWNER_QUERY_LIMIT) {
            revert InvestmentPositionBatchTooLarge(limit, MAX_OWNER_QUERY_LIMIT);
        }
        uint256 bal = balanceOf(owner);
        if (offset >= bal) {
            return new Position[](0);
        }
        uint256 end = offset + limit;
        if (end > bal) {
            end = bal;
        }
        uint256 n = end - offset;
        out = new Position[](n);
        for (uint256 i = 0; i < n; i++) {
            out[i] = _positions[tokenOfOwnerByIndex(owner, offset + i)];
        }
    }
```

改现有 `_update` override（加 Enumerable 到 override 列表，保留「不触碰 Position 字段」语义注释）：
```solidity
    /// @dev 转让整仓打包：只换 ownerOf + Enumerable 索引，MUST NOT 重置 / 修改任何 Position 字段。
    function _update(address to, uint256 tokenId, address auth)
        internal
        override(ERC721, ERC721Enumerable)
        returns (address)
    {
        return super._update(to, tokenId, auth);
    }
```

加 `_increaseBalance` override（Enumerable 要求）：
```solidity
    function _increaseBalance(address account, uint128 amount)
        internal
        override(ERC721, ERC721Enumerable)
    {
        super._increaseBalance(account, amount);
    }
```

改现有 `supportsInterface` override 列表（加 `ERC721Enumerable`）：
```solidity
    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(AccessControl, ERC721, ERC721Enumerable, IERC165)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
```

- [ ] **Step 3: 写枚举 + 转让正确性测试**

在 `InvestmentPosition.t.sol` 加（用合约现有测试夹具的 partner 角色铸仓位；若文件无夹具，参照同仓 `GreatLottoNFT` 测试的 setUp）：

```solidity
function test_listPositionsByOwner_enumeratesMintedPositions() public {
    // partner mint 3 positions to alice
    vm.startPrank(partner);
    uint256 id1 = position.mint(alice);
    uint256 id2 = position.mint(alice);
    uint256 id3 = position.mint(alice);
    vm.stopPrank();

    uint256[] memory ids = position.listPositionsByOwner(alice, 0, 32);
    assertEq(ids.length, 3);
    assertEq(ids[0], id1);
    assertEq(ids[1], id2);
    assertEq(ids[2], id3);
}

function test_listPositionsByOwner_reflectsTransfer() public {
    vm.prank(partner);
    uint256 id = position.mint(alice);

    vm.prank(alice);
    position.transferFrom(alice, bob, id);

    assertEq(position.listPositionsByOwner(alice, 0, 32).length, 0);
    uint256[] memory bobIds = position.listPositionsByOwner(bob, 0, 32);
    assertEq(bobIds.length, 1);
    assertEq(bobIds[0], id);
}

function test_listPositionsByOwner_revertsOverLimit() public {
    vm.expectRevert(
        abi.encodeWithSelector(
            IInvestmentPosition.InvestmentPositionBatchTooLarge.selector, uint256(33), uint256(32)
        )
    );
    position.listPositionsByOwner(alice, 0, 33);
}
```

- [ ] **Step 4: 跑测试 + 体积检查**

Run: `cd GreatLottoCore && forge test --mc InvestmentPosition -vvv`
Expected: 3 个新测试 PASS，无回归。

Run: `cd GreatLottoCore && npx hardhat compile`
Expected: 编译成功，`InvestmentPosition` 仍在 EIP-170（24576 字节）内（contractSizer 报告）。

- [ ] **Step 5: 全量回归**

Run: `cd GreatLottoCore && forge test`
Expected: 全绿（Enumerable 不改业务路径，PrizePool 投资/扣奖测试不受影响）。

- [ ] **Step 6 (仅用户要求时): Commit**

```bash
cd GreatLottoCore && git add contracts/InvestmentPosition.sol contracts/interfaces/IInvestmentPosition.sol test/foundry/InvestmentPosition.t.sol
git commit -m "feat(position): add ERC721Enumerable + listPositionsByOwner paged view"
```

### Task A2：同步 InvestmentPosition ABI 到前端

**Files:**
- Modify: `interface/src/app/abi/InvestmentPosition.json`

- [ ] **Step 1: 从 artifacts 提取新 ABI**

Run:
```bash
cd GreatLottoCore && npx hardhat compile
cp artifacts/contracts/InvestmentPosition.sol/InvestmentPosition.json /tmp/ip-artifact.json
node -e "const a=require('/tmp/ip-artifact.json'); require('fs').writeFileSync('/Users/tongren/Documents/github/GreatLottoGroup/interface/src/app/abi/InvestmentPosition.json', JSON.stringify(a.abi, null, 2))"
```

- [ ] **Step 2: 验证新方法在 ABI 内**

Run: `cd interface && grep -c "listPositionsByOwner\|getPositionsByOwner\|tokenOfOwnerByIndex" src/app/abi/InvestmentPosition.json`
Expected: ≥3（三个枚举方法都已写入）。

- [ ] **Step 3 (仅用户要求时): Commit**

```bash
cd interface && git add src/app/abi/InvestmentPosition.json
git commit -m "chore(abi): sync InvestmentPosition ABI (Enumerable + paged views)"
```

---

# 阶段 B：导航骨架（移动端 3 tab + PC 菜单）

### Task B1：移动端底部导航 5→3 tab

**Files:**
- Modify: `interface/src/app/launch/components/bottomNav.js`

- [ ] **Step 1: 改 navList 为 3 项**

把 [bottomNav.js](../src/app/launch/components/bottomNav.js) 顶部的 `navList` 与 import 改为：

```javascript
import { Ticket, Sparkles, User } from 'lucide-react'
// ...（其余 import 不变）

// 移动端底部导航：3 项核心入口（彩票 / 刮刮卡 / 我的）。`name` 对应 /launch 一级段，用于高亮。
const navList = [
    { title: 'Lottery',     name: 'lottery',     href: '/launch/lottery/issue',       Icon: Ticket },
    { title: 'ScratchCard', name: 'scratchcard', href: '/launch/scratchcard/explore', Icon: Sparkles },
    { title: 'Mine',        name: 'mine',        href: '/launch/mine',                Icon: User },
];
```

（删除 `Coins, Users, Megaphone` 这三个不再用的 icon import；删 Balance/DAO/Channel 三项。）

- [ ] **Step 2: 验证 build**

Run: `cd interface && pnpm build`
Expected: 构建成功，无未定义 import 报错。

- [ ] **Step 3 (仅用户要求时): Commit**

```bash
cd interface && git add src/app/launch/components/bottomNav.js
git commit -m "feat(nav): mobile bottom nav 5->3 tabs (lottery/scratchcard/mine)"
```

### Task B2：PC Header 菜单（加金库/渠道、Balance→Mine、管理员保留）

**Files:**
- Modify: `interface/src/app/launch/template.js`

- [ ] **Step 1: 改 nav 配置**

把 [template.js](../src/app/launch/template.js) 的 `productNav` / `sharedNav` 改为：

```javascript
const productNav = [
    { title: 'Lottery',     name: 'lottery',     href: '/launch/lottery/issue' },
    { title: 'ScratchCard', name: 'scratchcard', href: '/launch/scratchcard/explore' },
];
const sharedNav = [
    { title: 'Mine',     name: 'mine',     href: '/launch/mine' },
    { title: 'Vault',    name: 'vault',    href: '/launch/vault' },
    { title: 'Channel',  name: 'channel',  href: '/launch/channel' },
];
const ownerNav = { title: 'Management', name: 'management', href: '/launch/management' };
```

（`ownerNav` 注入逻辑不变 —— 仍 `isConnected && isOwner(accountAddress)` 才 push。删 DAO 项、Balance→Mine、加 Vault。）

- [ ] **Step 2: 验证 build**

Run: `cd interface && pnpm build`
Expected: 构建成功。

- [ ] **Step 3 (仅用户要求时): Commit**

```bash
cd interface && git add src/app/launch/template.js
git commit -m "feat(nav): PC header menu — add Vault, Balance->Mine, keep owner Management"
```

### Task B3：「我的」页（mine stub → 真实页，迁 balance 逻辑去 DAO 引用）

**Files:**
- Modify: `interface/src/app/launch/mine/page.js`
- Modify: `interface/src/app/launch/balance/page.js`（改 redirect）
- Reference: `interface/src/app/launch/balance/page.js`（现逻辑来源）

- [ ] **Step 1: 把 balance 页逻辑迁到 mine，去掉 DaoBenefitPool 引用**

用现 [balance/page.js](../src/app/launch/balance/page.js) 内容覆写 `mine/page.js`，并删除其中所有 DAO 池相关代码：
- 删 import `useDaoBenefitPool from '@/launch/hooks/contracts/DaoBenefitPool'`
- 删 `const { getPoolBalance } = useDaoBenefitPool();`
- 删 `const [daoPool, setDaoPool] = useState({ erc20: 0n });` 及所有 `daoPool` / `getPoolBalance` 的读取与渲染
- 组件函数名改 `MinePage`，保留钱包余额（GLC/USDC）展示部分

最终 `mine/page.js` 头部应为：
```javascript
'use client';

import { useState, useEffect, useRef, useContext } from 'react';
import { useAccount } from 'wagmi';
import Link from 'next/link';

import useAddress from '@/launch/hooks/address';
import useCoin from '@/launch/hooks/coin';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import { coinShow, glc } from '@/launch/components/coinShow';
import { Button } from '@/components/ui/button';

// ...（BalanceRow 组件保留，可改名 AssetRow）

export default function MinePage() {
    const { address: accountAddress, isConnected } = useAccount();
    const { CoinList, addressPackage } = useAddress();
    const { getBalance } = useCoin();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [walletBalances, setWalletBalances] = useState({});
    const mountedRef = useRef(true);
    const tokenNames = Object.keys(CoinList).filter((n) => CoinList[n].address);
    // ...（仅保留钱包余额读取/渲染，删 daoPool 全部）
}
```

- [ ] **Step 2: balance 路由改 redirect 到 mine（保留旧链接）**

覆写 `balance/page.js`：
```javascript
import RedirectStub from '@/launch/components/redirectStub';

export default function BalanceRedirect() {
    return <RedirectStub to="/launch/mine/" />;
}
```

- [ ] **Step 3: 验证 build + 手测**

Run: `cd interface && pnpm build`
Expected: 构建成功，`mine` 页无 `DaoBenefitPool` import 残留。

Run: `cd interface && grep -rn "DaoBenefitPool\|daoPool\|getPoolBalance" src/app/launch/mine/ src/app/launch/balance/`
Expected: 无输出（DAO 引用已清）。

- [ ] **Step 4 (仅用户要求时): Commit**

```bash
cd interface && git add src/app/launch/mine/page.js src/app/launch/balance/page.js
git commit -m "feat(mine): real Mine page (balance logic, DAO refs removed); balance->mine redirect"
```

---

# 阶段 C：删除旧 DAO + 旧投资机制

> 删 hooks 前先 grep 引用，逐个清理消费方，保证 vitest + build 绿。

### Task C1：删除 DAO 目录 + DAO/旧投资 hooks

**Files:**
- Delete: `interface/src/app/launch/dao/`（整目录）
- Delete: `interface/src/app/launch/hooks/contracts/DaoCoin.js`
- Delete: `interface/src/app/launch/hooks/contracts/DaoBenefitPool.js`
- Delete: `interface/src/app/launch/hooks/contracts/InvestmentCoin.js`
- Delete: `interface/src/app/launch/hooks/contracts/InvestmentBenefitPool.js`
- Delete: `interface/src/app/launch/hooks/contracts/base/BeneficiaryBase.js`
- Delete: `interface/src/app/launch/hooks/contracts/base/BenefitPoolBase.js`
- Delete: `interface/src/app/launch/hooks/contracts/base/InvestmentCoinBase.js`
- Delete (可选): `interface/src/app/abi/{DAOCoin,BeneficiaryBase,BenefitPoolBase,InvestmentCoinBase}.json`（已在暂存区删，确认即可）

- [ ] **Step 1: grep 所有引用，列出消费方**

Run:
```bash
cd interface && grep -rn "DaoCoin\|DaoBenefitPool\|InvestmentCoin\|InvestmentBenefitPool\|BeneficiaryBase\|BenefitPoolBase\|launch/dao" src/app --include=*.js --include=*.jsx | grep -v "node_modules\|hooks/contracts/DaoCoin.js\|hooks/contracts/DaoBenefitPool.js\|hooks/contracts/InvestmentCoin.js\|hooks/contracts/InvestmentBenefitPool.js\|base/BeneficiaryBase.js\|base/BenefitPoolBase.js\|base/InvestmentCoinBase.js"
```
Expected: 列出所有引用这些 hook/目录的外部消费方（Task B3 已清 mine 的 DaoBenefitPool；此处应主要剩 `lottery/investment/` 旧组件，将在阶段 F 重写——本任务先确认它们是唯一剩余引用）。

- [ ] **Step 2: 删除文件**

Run:
```bash
cd interface
rm -rf src/app/launch/dao
rm -f src/app/launch/hooks/contracts/DaoCoin.js src/app/launch/hooks/contracts/DaoBenefitPool.js
rm -f src/app/launch/hooks/contracts/InvestmentCoin.js src/app/launch/hooks/contracts/InvestmentBenefitPool.js
rm -f src/app/launch/hooks/contracts/base/BeneficiaryBase.js src/app/launch/hooks/contracts/base/BenefitPoolBase.js src/app/launch/hooks/contracts/base/InvestmentCoinBase.js
```

- [ ] **Step 3: 临时桩化旧投资组件（避免 build 断）**

旧 `lottery/investment/components/{deposit,myInvestment,redeem}.js` 引用了刚删的 hooks，会让 build 失败。把它们临时改为占位（阶段 F 重写）：

覆写 `lottery/investment/page.js`：
```javascript
import RedirectStub from '@/launch/components/redirectStub';
// 阶段 F 重写为真实仓位管理页；暂时跳回彩票首页避免悬空引用。
export default function InvestmentPlaceholder() {
    return <RedirectStub to="/launch/lottery/issue/" />;
}
```

Run: `cd interface && rm -f src/app/launch/lottery/investment/components/deposit.js src/app/launch/lottery/investment/components/myInvestment.js src/app/launch/lottery/investment/components/redeem.js`
（这些将在阶段 F 重建。）

- [ ] **Step 4: 删 DAO/旧投资相关 vitest（若有）**

Run: `cd interface && grep -rln "DaoCoin\|DaoBenefitPool\|InvestmentCoin\|BeneficiaryBase\|BenefitPoolBase" src/app --include=*.test.js`
对列出的测试文件，删除针对已删 hook 的用例（整文件仅测这些则删整文件）。

- [ ] **Step 5: 验证 build + test**

Run: `cd interface && pnpm build && pnpm test:run`
Expected: build 成功、vitest 全绿（无悬空 import）。

- [ ] **Step 6 (仅用户要求时): Commit**

```bash
cd interface && git add -A src/app/launch/dao src/app/launch/hooks/contracts src/app/launch/lottery/investment src/app/abi
git commit -m "chore: remove DAO + legacy ERC4626 investment (pages, hooks, abis)"
```

---

# 阶段 D：金库（SalesVault）

### Task D1：SalesVault hook

**Files:**
- Create: `interface/src/app/launch/hooks/contracts/SalesVault.js`
- Reference: `interface/src/app/abi/SalesVault.json`（已同步）

- [ ] **Step 1: 写 hook**

Create `SalesVault.js`：
```javascript
import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { erc20Abi } from 'viem'

import useAddress from '@/launch/hooks/address'
import SalesVaultABI from '@/abi/SalesVault.json'
import useWrite from '@/launch/hooks/write'

export default function useSalesVault() {
    const config = useConfig();
    const { address: accountAddress } = useAccount();
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite();
    const { SalesVaultContractAddress } = useAddress();

    const read = (functionName, args = []) => readContract(config, {
        address: SalesVaultContractAddress, abi: SalesVaultABI, functionName, args,
    });

    // —— 视图 ——
    const sharesOf      = (owner) => read('balanceOf', [owner || accountAddress]);
    const totalSupply   = () => read('totalSupply');
    const totalAssets   = () => read('totalAssets');
    const convertToAssets = (shares) => read('convertToAssets', [shares]);
    const previewRedeem = (shares) => read('previewRedeem', [shares]);
    const maxMint       = (addr) => read('maxMint', [addr || accountAddress]);
    const maxDeposit    = (addr) => read('maxDeposit', [addr || accountAddress]);
    const assetAddress  = () => read('asset');

    // —— 写 ——
    const deposit = async (assets, receiver) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'deposit', args: [assets, receiver || accountAddress],
        });
        return tx;
    };
    const mintShares = async (shares, receiver) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'mint', args: [shares, receiver || accountAddress],
        });
        return tx;
    };
    const redeem = async (shares, receiver, owner) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'redeem', args: [shares, receiver || accountAddress, owner || accountAddress],
        });
        return tx;
    };

    return {
        SalesVaultContractAddress,
        sharesOf, totalSupply, totalAssets, convertToAssets, previewRedeem, maxMint, maxDeposit, assetAddress,
        deposit, mintShares, redeem,
        error, isLoading, isSuccess, isPending, isConfirm,
    };
}
```

- [ ] **Step 2: 验证 build**

Run: `cd interface && pnpm build`
Expected: 成功（hook 仅在被页面引用后才会真正打包，但确保语法正确）。

### Task D2：金库页 + 组件（申购受剩余份额硬约束）

**Files:**
- Create: `interface/src/app/launch/vault/page.js`
- Create: `interface/src/app/launch/vault/components/vaultOverview.js`
- Create: `interface/src/app/launch/vault/components/deposit.js`
- Create: `interface/src/app/launch/vault/components/redeem.js`

- [ ] **Step 1: 总览组件**

Create `vault/components/vaultOverview.js`：展示 `totalAssets`（累积分润）、`totalSupply`、单份额价值、我的份额 `sharesOf(me)` + `convertToAssets`。所有金额 `formatAmount(x, 18)`（GLSV 与 GLC 均 18 位）。
```javascript
'use client';
import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import useSalesVault from '@/launch/hooks/contracts/SalesVault';
import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import { formatAmount } from '@/launch/hooks/globalVars';

export default function VaultOverview() {
    const { address } = useAccount();
    const { sharesOf, totalSupply, totalAssets, convertToAssets } = useSalesVault();
    const [data, setData] = useState({ myShares: 0n, myAssets: 0n, supply: 0n, assets: 0n });

    useEffect(() => {
        let alive = true;
        (async () => {
            const [myShares, supply, assets] = await Promise.all([
                address ? sharesOf(address) : 0n, totalSupply(), totalAssets(),
            ]);
            const myAssets = address && myShares > 0n ? await convertToAssets(myShares) : 0n;
            if (alive) setData({ myShares, myAssets, supply, assets });
        })();
        return () => { alive = false; };
    }, [address]);

    return (
        <Card title="Vault Overview">
            <MetricList>
                <Metric label="Total Assets (GLC)"><span className="font-mono">{formatAmount(data.assets, 18)}</span></Metric>
                <Metric label="Total Shares (GLSV)"><span className="font-mono">{formatAmount(data.supply, 18)}</span></Metric>
                <Metric label="My Shares"><span className="font-mono">{formatAmount(data.myShares, 18)}</span></Metric>
                <Metric label="My Value (GLC)"><span className="font-mono">{formatAmount(data.myAssets, 18)}</span></Metric>
            </MetricList>
        </Card>
    );
}
```
> 注：`formatAmount`/`parseAmount` 的实际导出位置按现有代码（搜 `export function formatAmount`）；若在 `coinShow.js` 则相应改 import。

- [ ] **Step 2: 申购组件（核心：受 maxMint/maxDeposit 硬约束）**

Create `vault/components/deposit.js`：
```javascript
'use client';
import { useState, useEffect, useContext } from 'react';
import { useAccount } from 'wagmi';
import useSalesVault from '@/launch/hooks/contracts/SalesVault';
import useCoin from '@/launch/hooks/coin';
import useAddress from '@/launch/hooks/address';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import { Button } from '@/components/ui/button';
import { formatAmount, parseAmount } from '@/launch/hooks/globalVars';

export default function VaultDeposit() {
    const { address } = useAccount();
    const { SalesVaultContractAddress, maxMint, maxDeposit, deposit, assetAddress } = useSalesVault();
    const { increaseAllowance, getAllowance } = useCoin();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [remainShares, setRemainShares] = useState(0n); // maxMint
    const [remainAssets, setRemainAssets] = useState(0n); // maxDeposit (GLC)
    const [glc, setGlc] = useState(null);
    const [input, setInput] = useState('');

    useEffect(() => {
        let alive = true;
        (async () => {
            const [mm, md, asset] = await Promise.all([maxMint(address), maxDeposit(address), assetAddress()]);
            if (alive) { setRemainShares(mm); setRemainAssets(md); setGlc(asset); }
        })();
        return () => { alive = false; };
    }, [address]);

    const full = remainShares === 0n; // 份额已满
    const wantAssets = input ? parseAmount(input, 18) : 0n;
    const overCap = wantAssets > remainAssets;

    const onDeposit = async () => {
        if (full || overCap || wantAssets <= 0n) return;
        // approve GLC 给金库
        const allowance = await getAllowance(SalesVaultContractAddress, glc);
        if (allowance < wantAssets) {
            await increaseAllowance(SalesVaultContractAddress, wantAssets, glc);
        }
        await deposit(wantAssets);
        setGlobalToast({ type: 'success', message: 'Deposit submitted' });
    };

    return (
        <div className="space-y-2">
            <p className="text-sm text-fg-secondary">
                Remaining mintable shares: <span className="font-mono">{formatAmount(remainShares, 18)}</span> ·
                Remaining depositable GLC: <span className="font-mono">{formatAmount(remainAssets, 18)}</span>
            </p>
            {full ? (
                <p className="text-sm text-warning">
                    Vault is at the 100M share cap — deposits open only after someone redeems.
                </p>
            ) : (
                <>
                    <input
                        className="w-full rounded border border-border-subtle bg-bg-base px-3 py-2 font-mono"
                        placeholder="GLC amount"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                    />
                    {overCap && <p className="text-sm text-warning">Exceeds remaining depositable GLC.</p>}
                    <button
                        type="button"
                        className="text-xs text-accent-cyan underline"
                        onClick={() => setInput(formatAmount(remainAssets, 18))}
                    >Max</button>
                    <Button disabled={full || overCap || wantAssets <= 0n} onClick={onDeposit}>Deposit</Button>
                </>
            )}
        </div>
    );
}
```

- [ ] **Step 3: 赎回组件**

Create `vault/components/redeem.js`：输入份额（≤ `sharesOf(me)`），`previewRedeem` 预览，`redeem(shares)`：
```javascript
'use client';
import { useState, useEffect, useContext } from 'react';
import { useAccount } from 'wagmi';
import useSalesVault from '@/launch/hooks/contracts/SalesVault';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import { Button } from '@/components/ui/button';
import { formatAmount, parseAmount } from '@/launch/hooks/globalVars';

export default function VaultRedeem() {
    const { address } = useAccount();
    const { sharesOf, previewRedeem, redeem } = useSalesVault();
    const setGlobalToast = useContext(SetGlobalToastContext);
    const [myShares, setMyShares] = useState(0n);
    const [input, setInput] = useState('');
    const [preview, setPreview] = useState(0n);

    useEffect(() => {
        let alive = true;
        (async () => { if (address) { const s = await sharesOf(address); if (alive) setMyShares(s); } })();
        return () => { alive = false; };
    }, [address]);

    const wantShares = input ? parseAmount(input, 18) : 0n;
    const over = wantShares > myShares;

    useEffect(() => {
        let alive = true;
        (async () => {
            if (wantShares > 0n && !over) { const a = await previewRedeem(wantShares); if (alive) setPreview(a); }
            else if (alive) setPreview(0n);
        })();
        return () => { alive = false; };
    }, [input]);

    const onRedeem = async () => {
        if (over || wantShares <= 0n) return;
        await redeem(wantShares);
        setGlobalToast({ type: 'success', message: 'Redeem submitted' });
    };

    return (
        <div className="space-y-2">
            <p className="text-sm text-fg-secondary">My shares: <span className="font-mono">{formatAmount(myShares, 18)}</span></p>
            <input className="w-full rounded border border-border-subtle bg-bg-base px-3 py-2 font-mono"
                placeholder="GLSV shares" value={input} onChange={(e) => setInput(e.target.value)} />
            <button type="button" className="text-xs text-accent-cyan underline"
                onClick={() => setInput(formatAmount(myShares, 18))}>Max</button>
            {over && <p className="text-sm text-warning">Exceeds your shares.</p>}
            <p className="text-sm text-fg-secondary">You receive ≈ <span className="font-mono">{formatAmount(preview, 18)}</span> GLC</p>
            <Button disabled={over || wantShares <= 0n} onClick={onRedeem}>Redeem</Button>
        </div>
    );
}
```

- [ ] **Step 4: 页面组合**

Create `vault/page.js`：
```javascript
'use client';
import VaultOverview from './components/vaultOverview';
import VaultDeposit from './components/deposit';
import VaultRedeem from './components/redeem';
import Card from '@/launch/components/card';

export default function VaultPage() {
    return (
        <div className="py-2 space-y-4">
            <VaultOverview />
            <Card title="Deposit"><VaultDeposit /></Card>
            <Card title="Redeem"><VaultRedeem /></Card>
            <p className="text-xs text-fg-muted">
                Sales profit flows into the vault and raises each share's value automatically — no manual claim.
                Vault is minted full at 100M shares; deposits require someone to redeem first.
            </p>
        </div>
    );
}
```

- [ ] **Step 5: 验证 build + 手测**

Run: `cd interface && pnpm build`
Expected: 成功。本地 `pnpm dev` 连测试链，金库页能读总览、申购按钮在 maxMint==0 时禁用、输入超 maxDeposit 报错。

- [ ] **Step 6 (仅用户要求时): Commit**

```bash
cd interface && git add src/app/launch/vault src/app/launch/hooks/contracts/SalesVault.js
git commit -m "feat(vault): SalesVault page — overview/deposit(cap-bound)/redeem"
```

---

# 阶段 E：销售渠道（自提 + 分页）

### Task E1：SalesChannel hook 改写

**Files:**
- Modify: `interface/src/app/launch/hooks/contracts/SalesChannel.js`
- Reference: `interface/src/app/abi/SalesChannel.json`（已同步）

- [ ] **Step 1: 重写 hook（去 status，加自提 + 分页 + 账本）**

覆写 `SalesChannel.js`：
```javascript
import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'

import useAddress from '@/launch/hooks/address'
import SalesChannelABI from '@/abi/SalesChannel.json'
import useWrite from '@/launch/hooks/write'
import useDeadline from '@/launch/hooks/deadline'

export default function useSalesChannel() {
    const config = useConfig();
    const { address: accountAddress } = useAccount();
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite();
    const { SalesChannelContractAddress } = useAddress();
    const { getDeadline } = useDeadline();

    const read = (functionName, args = []) => readContract(config, {
        address: SalesChannelContractAddress, abi: SalesChannelABI, functionName, args,
    });

    // —— 视图 ——（getChannelByAddr / getChannelById 现为 2 返回值，去 status）
    const getChannelByAddr = (addr) => read('getChannelByAddr', [addr || accountAddress]); // (id, name)
    const getChannelById   = (id) => read('getChannelById', [id]);                          // (chn, name)
    const getChannelCount  = () => read('getChannelCount');
    const getChannelsPaged = (startId, count) => read('getChannelsPaged', [startId, count]); // ChannelInfo[]
    const pendingOf        = (id) => read('pendingOf', [id]);
    const accruedOf        = (id) => read('accruedOf', [id]);
    const withdrawnOf      = (id) => read('withdrawnOf', [id]);
    const totalAccrued     = () => read('totalAccrued');
    const totalWithdrawn   = () => read('totalWithdrawn');

    // —— 写 ——
    const registerChannel = async (name) => {
        const deadline = await getDeadline(); // getDeadline 是 async，必须 await
        const [tx] = await write({
            account: accountAddress, address: SalesChannelContractAddress, abi: SalesChannelABI,
            functionName: 'registerChannel', args: [name, deadline],
        });
        return tx;
    };
    const changeChannelName = async (name) => {
        const deadline = await getDeadline();
        const [tx] = await write({
            account: accountAddress, address: SalesChannelContractAddress, abi: SalesChannelABI,
            functionName: 'changeChannelName', args: [name, deadline],
        });
        return tx;
    };
    const withdraw = async () => {
        const [tx] = await write({
            account: accountAddress, address: SalesChannelContractAddress, abi: SalesChannelABI,
            functionName: 'withdraw', args: [],
        });
        return tx;
    };

    return {
        SalesChannelContractAddress,
        getChannelByAddr, getChannelById, getChannelCount, getChannelsPaged,
        pendingOf, accruedOf, withdrawnOf, totalAccrued, totalWithdrawn,
        registerChannel, changeChannelName, withdraw,
        error, isLoading, isSuccess, isPending, isConfirm,
    };
}
```
> 若现有 `useDeadline` 导出名/用法不同，按现有代码调整（搜 `hooks/deadline`）。

- [ ] **Step 2: 验证 build**

Run: `cd interface && pnpm build`
Expected: 成功。

### Task E2：渠道页组件重写（我的渠道自提 + 分页列表 + 全局口径）

**Files:**
- Modify: `interface/src/app/launch/channel/components/myChannel.js`
- Modify: `interface/src/app/launch/channel/components/channelList.js`
- Reference: `interface/src/app/launch/channel/page.js`（如需调整组合）

- [ ] **Step 1: 我的渠道（注册/改名/待提/自提）**

重写 `myChannel.js`：`getChannelByAddr(me)` → id>0 则已注册，显示 name + `pendingOf(id)`（待提）+ `accruedOf`/`withdrawnOf` + 「Withdraw」按钮（`withdraw()`，pendingOf==0 时禁用）；未注册显示注册表单；已注册可改名。
```javascript
'use client';
import { useState, useEffect, useContext } from 'react';
import { useAccount } from 'wagmi';
import useSalesChannel from '@/launch/hooks/contracts/SalesChannel';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import { Button } from '@/components/ui/button';
import { formatAmount } from '@/launch/hooks/globalVars';

export default function MyChannel() {
    const { address } = useAccount();
    const { getChannelByAddr, pendingOf, accruedOf, withdrawnOf, registerChannel, changeChannelName, withdraw } = useSalesChannel();
    const setGlobalToast = useContext(SetGlobalToastContext);
    const [me, setMe] = useState({ id: 0n, name: '' });
    const [ledger, setLedger] = useState({ pending: 0n, accrued: 0n, withdrawn: 0n });
    const [nameInput, setNameInput] = useState('');

    const refresh = async () => {
        if (!address) return;
        const [id, name] = await getChannelByAddr(address);
        setMe({ id, name });
        if (id > 0n) {
            const [p, a, w] = await Promise.all([pendingOf(id), accruedOf(id), withdrawnOf(id)]);
            setLedger({ pending: p, accrued: a, withdrawn: w });
        }
    };
    useEffect(() => { refresh(); }, [address]);

    const onRegister = async () => { await registerChannel(nameInput); setGlobalToast({ type:'success', message:'Channel registered' }); };
    const onRename   = async () => { await changeChannelName(nameInput); setGlobalToast({ type:'success', message:'Name changed' }); };
    const onWithdraw = async () => { await withdraw(); setGlobalToast({ type:'success', message:'Withdraw submitted' }); };

    const registered = me.id > 0n;
    return (
        <Card title="My Channel">
            {!registered ? (
                <div className="space-y-2">
                    <input className="w-full rounded border border-border-subtle bg-bg-base px-3 py-2"
                        placeholder="Channel name" value={nameInput} onChange={(e)=>setNameInput(e.target.value)} />
                    <Button onClick={onRegister}>Register channel</Button>
                </div>
            ) : (
                <div className="space-y-3">
                    <MetricList>
                        <Metric label="Channel ID"><span className="font-mono">{me.id.toString()}</span></Metric>
                        <Metric label="Name">{me.name}</Metric>
                        <Metric label="Pending (GLC)"><span className="font-mono">{formatAmount(ledger.pending, 18)}</span></Metric>
                        <Metric label="Accrued"><span className="font-mono">{formatAmount(ledger.accrued, 18)}</span></Metric>
                        <Metric label="Withdrawn"><span className="font-mono">{formatAmount(ledger.withdrawn, 18)}</span></Metric>
                    </MetricList>
                    <Button disabled={ledger.pending <= 0n} onClick={onWithdraw}>Withdraw</Button>
                    <div className="flex gap-2">
                        <input className="flex-1 rounded border border-border-subtle bg-bg-base px-3 py-2"
                            placeholder="New name" value={nameInput} onChange={(e)=>setNameInput(e.target.value)} />
                        <Button variant="secondary" onClick={onRename}>Rename</Button>
                    </div>
                </div>
            )}
        </Card>
    );
}
```

- [ ] **Step 2: 渠道列表（分页 + 全局口径）**

重写 `channelList.js`：用 `getChannelCount` + `getChannelsPaged(startId, 20)` 分页遍历（startId 从 1）；顶部展示全局 `totalAccrued` / `totalWithdrawn` + 派生待提：
```javascript
'use client';
import { useState, useEffect } from 'react';
import useSalesChannel from '@/launch/hooks/contracts/SalesChannel';
import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import { Button } from '@/components/ui/button';
import { formatAmount } from '@/launch/hooks/globalVars';

const PAGE = 20n;
export default function ChannelList() {
    const { getChannelCount, getChannelsPaged, totalAccrued, totalWithdrawn } = useSalesChannel();
    const [count, setCount] = useState(0n);
    const [startId, setStartId] = useState(1n);
    const [list, setList] = useState([]);
    const [global, setGlobal] = useState({ accrued: 0n, withdrawn: 0n });

    useEffect(() => {
        (async () => {
            const [c, ta, tw] = await Promise.all([getChannelCount(), totalAccrued(), totalWithdrawn()]);
            setCount(c); setGlobal({ accrued: ta, withdrawn: tw });
        })();
    }, []);
    useEffect(() => {
        (async () => { if (count > 0n) setList(await getChannelsPaged(startId, PAGE)); })();
    }, [startId, count]);

    const pendingGlobal = global.accrued - global.withdrawn;
    const hasNext = startId + PAGE <= count;
    const hasPrev = startId > 1n;
    return (
        <Card title="Channels">
            <MetricList>
                <Metric label="Total Accrued (GLC)"><span className="font-mono">{formatAmount(global.accrued, 18)}</span></Metric>
                <Metric label="Total Withdrawn"><span className="font-mono">{formatAmount(global.withdrawn, 18)}</span></Metric>
                <Metric label="Global Pending"><span className="font-mono">{formatAmount(pendingGlobal, 18)}</span></Metric>
            </MetricList>
            <ul className="mt-3 divide-y divide-border-subtle">
                {list.map((c) => (
                    <li key={c.id.toString()} className="py-2 flex justify-between text-sm">
                        <span className="font-mono">#{c.id.toString()}</span>
                        <span>{c.name}</span>
                        <span className="font-mono text-fg-muted">{c.chn.slice(0,6)}…{c.chn.slice(-4)}</span>
                    </li>
                ))}
            </ul>
            <div className="mt-2 flex gap-2">
                <Button variant="secondary" disabled={!hasPrev} onClick={() => setStartId(startId - PAGE)}>Prev</Button>
                <Button variant="secondary" disabled={!hasNext} onClick={() => setStartId(startId + PAGE)}>Next</Button>
            </div>
        </Card>
    );
}
```

- [ ] **Step 3: 验证 build + 手测**

Run: `cd interface && pnpm build`
Expected: 成功。本地连测试链：注册渠道 / 改名 / 分页列出 / 全局口径显示；有分润后 pendingOf 增长、Withdraw 可提。

- [ ] **Step 4 (仅用户要求时): Commit**

```bash
cd interface && git add src/app/launch/channel src/app/launch/hooks/contracts/SalesChannel.js
git commit -m "feat(channel): paged list + global ledger + channel self-withdraw; drop enable/disable"
```

---

# 阶段 F：投资仓位管理（PC only）

### Task F1：PrizePool 投资入口 hook

**Files:**
- Modify: `interface/src/app/launch/hooks/contracts/PrizePool.js`
- Reference: `interface/src/app/abi/PrizePool.json`（已同步，含 investmentDeposit/claimBenefit/investmentRedeem）

- [ ] **Step 1: 加投资入口 + 视图**

在 `PrizePool.js` 的 hook 内补充（GreatLottoCore 的 PrizePool，地址用 `PrizePoolContractAddress`）：
```javascript
    // —— 投资仓位入口 ——（GreatLottoCore PrizePool）
    const investmentDeposit = async (token, amount, deadline) => {
        const [tx] = await write({
            account: accountAddress, address: PrizePoolContractAddress, abi: PrizePoolABI,
            functionName: 'investmentDeposit', args: [token, amount, deadline],
        });
        return tx;
    };
    const claimBenefit = async (positionId) => {
        const [tx] = await write({
            account: accountAddress, address: PrizePoolContractAddress, abi: PrizePoolABI,
            functionName: 'claimBenefit', args: [positionId],
        });
        return tx;
    };
    const investmentRedeem = async (positionId, deadline) => {
        const [tx] = await write({
            account: accountAddress, address: PrizePoolContractAddress, abi: PrizePoolABI,
            functionName: 'investmentRedeem', args: [positionId, deadline],
        });
        return tx;
    };
    const getContractPool      = () => readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'getContractPool' });
    const getTotalPoolRemaining = () => readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'getTotalPoolRemaining' });
```
确保这些加入 hook 的 `return {...}`。（若 `PrizePool.js` 现有结构/变量名不同，按实际对齐 `PrizePoolContractAddress`/`PrizePoolABI`/`write`/`config`。）

- [ ] **Step 2: 验证 build**

Run: `cd interface && pnpm build`
Expected: 成功。

### Task F2：InvestmentPosition hook（枚举 + getPositions + SVG）

**Files:**
- Create: `interface/src/app/launch/hooks/contracts/InvestmentPosition.js`

- [ ] **Step 1: 写 hook**

```javascript
import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'

import useAddress from '@/launch/hooks/address'
import InvestmentPositionABI from '@/abi/InvestmentPosition.json'

export default function useInvestmentPosition() {
    const config = useConfig();
    const { address: accountAddress } = useAccount();
    const { InvestmentPositionContractAddress } = useAddress();

    const read = (functionName, args = []) => readContract(config, {
        address: InvestmentPositionContractAddress, abi: InvestmentPositionABI, functionName, args,
    });

    // 分页枚举我的仓位 tokenId（limit ≤ 32 = MAX_OWNER_QUERY_LIMIT）
    const listPositionsByOwner = (owner, offset = 0n, limit = 32n) =>
        read('listPositionsByOwner', [owner || accountAddress, offset, limit]);

    // 分页拿完整 Position（与上面二选一；前端用这个一次拿全）
    const getPositionsByOwner = (owner, offset = 0n, limit = 32n) =>
        read('getPositionsByOwner', [owner || accountAddress, offset, limit]);

    const getPosition  = (id) => read('getPosition', [id]);
    const getPositions = (ids) => read('getPositions', [ids]);

    // 链上 SVG（复用 GreatLottoNft.getNftSVG 解码范式）
    const getPositionSVG = async (id) => {
        let uri = await read('tokenURI', [id]);
        uri = uri.slice('data:application/json;base64,'.length);
        uri = JSON.parse(Buffer.from(uri, 'base64'));
        let img = uri.image.slice('data:image/svg+xml;base64,'.length);
        return Buffer.from(img, 'base64');
    };

    return {
        InvestmentPositionContractAddress,
        listPositionsByOwner, getPositionsByOwner, getPosition, getPositions, getPositionSVG,
    };
}
```

- [ ] **Step 2: 验证 build**

Run: `cd interface && pnpm build`
Expected: 成功。

### Task F3：投资仓位页（创建 / 画廊 / 详情）

**Files:**
- Create: `interface/src/app/launch/lottery/investment/page.js`（覆写阶段 C 的 placeholder）
- Create: `interface/src/app/launch/lottery/investment/components/deposit.js`
- Create: `interface/src/app/launch/lottery/investment/components/myInvestment.js`
- Create: `interface/src/app/launch/lottery/investment/components/positionDetail.js`

- [ ] **Step 1: 创建仓位组件**

`deposit.js`：选币种（`Object.keys(CoinList)`）+ 输入金额，approve PrizePool 后 `investmentDeposit(token, amount, deadline)`；展示 `getContractPool` + `getTotalPoolRemaining`；风险提示文案。
```javascript
'use client';
import { useState, useEffect, useContext } from 'react';
import { useAccount } from 'wagmi';
import usePrizePool from '@/launch/hooks/contracts/PrizePool';
import useCoin from '@/launch/hooks/coin';
import useAddress from '@/launch/hooks/address';
import useDeadline from '@/launch/hooks/deadline';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import { Button } from '@/components/ui/button';
import { formatAmount, parseAmount } from '@/launch/hooks/globalVars';

export default function InvestmentDeposit() {
    const { address } = useAccount();
    const { PrizePoolContractAddress, investmentDeposit, getContractPool, getTotalPoolRemaining } = usePrizePool();
    const { CoinList } = useAddress();
    const { increaseAllowance, getAllowance } = useCoin();
    const { getDeadline } = useDeadline();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const coinNames = Object.keys(CoinList).filter((n) => CoinList[n].address);
    const [coin, setCoin] = useState(coinNames[0]);
    const [input, setInput] = useState('');
    const [pool, setPool] = useState({ contract: 0n, total: 0n });

    useEffect(() => {
        (async () => {
            const [c, t] = await Promise.all([getContractPool(), getTotalPoolRemaining()]);
            setPool({ contract: c, total: t });
        })();
    }, []);

    const decimals = CoinList[coin]?.decimals ?? 18;
    const tokenAddr = CoinList[coin]?.address;
    const amount = input ? parseAmount(input, decimals) : 0n;

    const onDeposit = async () => {
        if (amount <= 0n) return;
        const allowance = await getAllowance(PrizePoolContractAddress, tokenAddr);
        if (allowance < amount) await increaseAllowance(PrizePoolContractAddress, amount, tokenAddr);
        const deadline = await getDeadline(); // async
        await investmentDeposit(tokenAddr, amount, deadline);
        setGlobalToast({ type: 'success', message: 'Position opened' });
    };

    return (
        <div className="space-y-2">
            <p className="text-sm text-fg-secondary">
                Contract pool: <span className="font-mono">{formatAmount(pool.contract, 18)}</span> ·
                Total positions pool: <span className="font-mono">{formatAmount(pool.total, 18)}</span> GLC
            </p>
            <select value={coin} onChange={(e) => setCoin(e.target.value)} className="rounded border border-border-subtle bg-bg-base px-2 py-1">
                {coinNames.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <input className="w-full rounded border border-border-subtle bg-bg-base px-3 py-2 font-mono"
                placeholder="Amount" value={input} onChange={(e) => setInput(e.target.value)} />
            <p className="text-xs text-warning">
                Not principal-protected: your deposit IS the prize pool. 68% sales benefit accrues (net cap 130% of principal); on exit you get remaining pool + accrued benefit.
            </p>
            <Button disabled={amount <= 0n} onClick={onDeposit}>Open Position</Button>
        </div>
    );
}
```

- [ ] **Step 2: 我的仓位画廊**

`myInvestment.js`：`getPositionsByOwner(me, 0, 32)` 拿 Position[]，配合 `listPositionsByOwner` 拿对应 ids（为渲染 SVG / 详情跳转）；每仓渲染链上 SVG 缩略图 + 角标。SVG fan-out 用 `chunkedAll`。
```javascript
'use client';
import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import useInvestmentPosition from '@/launch/hooks/contracts/InvestmentPosition';
import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk';
import PositionDetail from './positionDetail';
import { formatAmount } from '@/launch/hooks/globalVars';

export default function MyInvestment() {
    const { address } = useAccount();
    const { listPositionsByOwner, getPositionsByOwner, getPositionSVG } = useInvestmentPosition();
    const [items, setItems] = useState([]); // {id, pos, svg}
    const [selected, setSelected] = useState(null);

    useEffect(() => {
        let alive = true;
        (async () => {
            if (!address) return;
            const [ids, positions] = await Promise.all([
                listPositionsByOwner(address, 0n, 32n),
                getPositionsByOwner(address, 0n, 32n),
            ]);
            const svgs = await chunkedAll([...ids], 20, async (id) => {
                try { return await getPositionSVG(id); } catch { return null; }
            });
            const merged = ids.map((id, i) => ({ id, pos: positions[i], svg: svgs[i] }));
            if (alive) setItems(merged);
        })();
        return () => { alive = false; };
    }, [address]);

    if (selected) return <PositionDetail item={selected} onBack={() => setSelected(null)} />;

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map(({ id, pos, svg }) => {
                const roi = pos.principal > 0n
                    ? Number((pos.paidBenefit + pos.poolRemaining) * 10000n / pos.principal) / 100
                    : 0;
                return (
                    <button key={id.toString()} onClick={() => setSelected({ id, pos })}
                        className="rounded-lg border border-border-subtle overflow-hidden text-left">
                        {svg && <img alt={`Position #${id}`} src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`} className="w-full" />}
                        <div className="p-2 text-sm flex justify-between">
                            <span className={pos.alive ? 'text-success' : 'text-fg-muted'}>{pos.alive ? 'ALIVE' : 'FROZEN'}</span>
                            <span className="font-mono">ROI {roi}%</span>
                        </div>
                    </button>
                );
            })}
            {items.length === 0 && <p className="text-sm text-fg-muted">No positions yet.</p>}
        </div>
    );
}
```

- [ ] **Step 3: 仓位详情 + claim/redeem**

`positionDetail.js`：完整字段 + 大图 SVG + claimBenefit / redeem 按钮。
```javascript
'use client';
import { useState, useEffect, useContext } from 'react';
import usePrizePool from '@/launch/hooks/contracts/PrizePool';
import useInvestmentPosition from '@/launch/hooks/contracts/InvestmentPosition';
import useDeadline from '@/launch/hooks/deadline';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import { Button } from '@/components/ui/button';
import { formatAmount } from '@/launch/hooks/globalVars';

export default function PositionDetail({ item, onBack }) {
    const { id, pos } = item;
    const { claimBenefit, investmentRedeem } = usePrizePool();
    const { getPositionSVG } = useInvestmentPosition();
    const { getDeadline } = useDeadline();
    const setGlobalToast = useContext(SetGlobalToastContext);
    const [svg, setSvg] = useState(null);

    useEffect(() => { (async () => { try { setSvg(await getPositionSVG(id)); } catch {} })(); }, [id]);

    const holdingDays = pos.createdAt > 0n
        ? Number((BigInt(Math.floor(Date.now() / 1000)) - pos.createdAt) / 86400n) : 0;
    const onClaim  = async () => { await claimBenefit(id); setGlobalToast({ type:'success', message:'Benefit claimed' }); };
    const onRedeem = async () => { const deadline = await getDeadline(); await investmentRedeem(id, deadline); setGlobalToast({ type:'success', message:'Position redeemed' }); };

    return (
        <Card title={`Position #${id}`}>
            <Button variant="secondary" onClick={onBack}>← Back</Button>
            {svg && <img alt={`Position #${id}`} src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`} className="w-full max-w-md my-3" />}
            <MetricList>
                <Metric label="Principal"><span className="font-mono">{formatAmount(pos.principal, 18)}</span></Metric>
                <Metric label="Pool Remaining"><span className="font-mono">{formatAmount(pos.poolRemaining, 18)}</span></Metric>
                <Metric label="Claimable Benefit"><span className="font-mono">{formatAmount(pos.accruedBenefit, 18)}</span></Metric>
                <Metric label="Paid / Cap"><span className="font-mono">{formatAmount(pos.paidBenefit, 18)} / {formatAmount(pos.benefitCap, 18)}</span></Metric>
                <Metric label="Holding (days)">{holdingDays}</Metric>
                <Metric label="Status">{pos.alive ? 'ALIVE' : 'FROZEN'}</Metric>
            </MetricList>
            <div className="mt-3 flex gap-2">
                <Button disabled={pos.accruedBenefit <= 0n} onClick={onClaim}>Claim Benefit</Button>
                <Button variant="secondary" onClick={onRedeem}>Redeem (Exit)</Button>
            </div>
        </Card>
    );
}
```

- [ ] **Step 4: 页面组合**

`investment/page.js`（覆写阶段 C placeholder）：
```javascript
'use client';
import InvestmentDeposit from './components/deposit';
import MyInvestment from './components/myInvestment';
import Card from '@/launch/components/card';

export default function InvestmentPage() {
    return (
        <div className="py-2 space-y-4">
            <Card title="Open a Position"><InvestmentDeposit /></Card>
            <Card title="My Positions"><MyInvestment /></Card>
        </div>
    );
}
```

- [ ] **Step 5: 验证 build + 手测**

Run: `cd interface && pnpm build`
Expected: 成功。本地连测试链：创建仓位 → 画廊出现 NFT（链上 SVG）→ 详情 claim/redeem 可用。

- [ ] **Step 6 (仅用户要求时): Commit**

```bash
cd interface && git add src/app/launch/lottery/investment src/app/launch/hooks/contracts/InvestmentPosition.js src/app/launch/hooks/contracts/PrizePool.js
git commit -m "feat(investment): position NFT management — open/gallery/detail/claim/redeem"
```

---

# 阶段 G：管理员面板（全面重写）

### Task G1：管理员 hooks 补齐 admin 函数

**Files:**
- Modify: `interface/src/app/launch/hooks/contracts/SalesVault.js`（加 adminMint）
- Modify: `interface/src/app/launch/hooks/contracts/PrizePool.js`（加 setSellBenefitRate）
- Modify: `interface/src/app/launch/hooks/contracts/ScratchCardPrizePool.js`（加 setSellBenefitRate）
- Modify: `interface/src/app/launch/hooks/contracts/ScratchCardNFT.js`（加 changeNFTSVGAddress）
- Modify: `interface/src/app/launch/hooks/contracts/GreatLottoNft.js`（已有 changeNFTSVGAddress）
- Modify: `interface/src/app/launch/hooks/contracts/InvestmentPosition.js`（加 changeSVGAddress）
- Modify: `interface/src/app/launch/hooks/contracts/GreatLotto.js` + `ScratchCard.js`（加 entropy setters）

- [ ] **Step 1: 各 hook 补 admin 写方法**

每个 hook 加对应 write 方法（范式同前，`functionName` + `args`）：
- SalesVault：`adminMint(shares, receiver)` → `write({...functionName:'adminMint', args:[shares, receiver]})`
- PrizePool / ScratchCardPrizePool：`setSellBenefitRate(rate)` → `args:[rate]`
- ScratchCardNFT：`changeNFTSVGAddress(addr)` → `args:[addr]`
- InvestmentPosition：`changeSVGAddress(addr)` → 注意此 hook 当前只 read，需引入 `useWrite`
- GreatLotto / ScratchCard：`setEntropyProvider(addr)` / `setCallbackGasLimit(n)` / `setEntropyTimeout(n)`
- GreatLottoCoin（GLC）：`recover()`
- 任意 AccessControl 合约：`grantRole(role, account)` / `revokeRole(role, account)`（role 取 `PARTNER_CONTRACT_ROLE` 常量，从合约读或硬编码 keccak256）

- [ ] **Step 2: 验证 build**

Run: `cd interface && pnpm build`
Expected: 成功。

### Task G2：管理员面板组件（按合约分组）+ 测试链 mint/burn

**Files:**
- Modify: `interface/src/app/launch/management/page.js`
- Create: `interface/src/app/launch/management/components/benefitRateM.js`
- Create: `interface/src/app/launch/management/components/nftSvgM.js`
- Create: `interface/src/app/launch/management/components/entropyM.js`
- Create: `interface/src/app/launch/management/components/vaultM.js`
- Create: `interface/src/app/launch/management/components/glcM.js`
- Create: `interface/src/app/launch/management/components/partnerRoleM.js`
- Modify/keep: `interface/src/app/launch/management/minttestcoin/`（保留，限测试链）
- Delete: `interface/src/app/launch/management/components/daoM.js`, `govCoinM.js`

- [ ] **Step 1: 删旧 DAO/治理币面板**

Run: `cd interface && rm -f src/app/launch/management/components/daoM.js src/app/launch/management/components/govCoinM.js`

- [ ] **Step 2: 写各分组面板**

每个面板组件是一个 `Card` + 表单，调对应 admin write。示例 `benefitRateM.js`（分润率，两个 PrizePool）：
```javascript
'use client';
import { useState, useContext } from 'react';
import usePrizePool from '@/launch/hooks/contracts/PrizePool';
import useScratchCardPrizePool from '@/launch/hooks/contracts/ScratchCardPrizePool';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import Card from '@/launch/components/card';
import { Button } from '@/components/ui/button';

export default function BenefitRateM() {
    const lottoPool = usePrizePool();
    const scPool = useScratchCardPrizePool();
    const setGlobalToast = useContext(SetGlobalToastContext);
    const [r1, setR1] = useState('');
    const [r2, setR2] = useState('');
    return (
        <Card title="Sell Benefit Rate (‰, ≤50)">
            <div className="space-y-2">
                <div className="flex gap-2">
                    <input className="flex-1 rounded border border-border-subtle bg-bg-base px-2 py-1" placeholder="Lotto rate ‰" value={r1} onChange={(e)=>setR1(e.target.value)} />
                    <Button onClick={async()=>{ await lottoPool.setSellBenefitRate(Number(r1)); setGlobalToast({type:'success',message:'Lotto rate set'}); }}>Set</Button>
                </div>
                <div className="flex gap-2">
                    <input className="flex-1 rounded border border-border-subtle bg-bg-base px-2 py-1" placeholder="ScratchCard rate ‰" value={r2} onChange={(e)=>setR2(e.target.value)} />
                    <Button onClick={async()=>{ await scPool.setSellBenefitRate(Number(r2)); setGlobalToast({type:'success',message:'ScratchCard rate set'}); }}>Set</Button>
                </div>
            </div>
        </Card>
    );
}
```
其余面板同构：
- `nftSvgM.js`：3 个 NFT 的 SVG 地址升级（ScratchCardNFT/GreatLottoNFT `changeNFTSVGAddress`、InvestmentPosition `changeSVGAddress`），各一个地址输入 + Set。
- `entropyM.js`：ScratchCard + GreatLotto 的 `setEntropyProvider`/`setCallbackGasLimit`/`setEntropyTimeout`。
- `vaultM.js`：SalesVault `adminMint(shares, receiver)`。
- `glcM.js`：GreatLottoCoin `recover()`（单按钮）。
- `partnerRoleM.js`：`grantRole`/`revokeRole`（PARTNER_CONTRACT_ROLE，提示「须填合约地址」）。

- [ ] **Step 3: 测试链 mint/burn 限测试链显示**

把 `minttestcoin` 面板的渲染包一层 chainId 守卫（测试链才显示）。在 `management/page.js` 组合时：
```javascript
'use client';
import { useChainId } from 'wagmi';
import BenefitRateM from './components/benefitRateM';
import NftSvgM from './components/nftSvgM';
import EntropyM from './components/entropyM';
import VaultM from './components/vaultM';
import GlcM from './components/glcM';
import PartnerRoleM from './components/partnerRoleM';
import MintTestCoin from './minttestcoin/components'; // 现有 minttestcoin 组件入口，按实际导出调整

const TEST_CHAINS = [31337, 84532, 421614];

export default function ManagementPage() {
    const chainId = useChainId();
    const isTestChain = TEST_CHAINS.includes(Number(chainId));
    return (
        <div className="py-2 space-y-4">
            <BenefitRateM />
            <NftSvgM />
            <EntropyM />
            <VaultM />
            <GlcM />
            <PartnerRoleM />
            {isTestChain && <MintTestCoin />}
        </div>
    );
}
```
> `minttestcoin` 现有 `page.js`/`components` 保留；若其为独立路由页，可保留该路由 + 在 management 首页仅测试链显示其入口链接。按现有结构二选一，保持 mint/burn 能力可用即可。

- [ ] **Step 4: 验证 build + 手测**

Run: `cd interface && pnpm build`
Expected: 成功，无 daoM/govCoinM 残留 import。

Run: `cd interface && grep -rn "daoM\|govCoinM" src/app/launch/management/`
Expected: 无输出。

本地：owner 账号进 `/launch/management`，各面板渲染；非 owner 看到 Owner only 拦截（`management/template.js` 不变）；主网隐藏 minttestcoin、测试链显示。

- [ ] **Step 5 (仅用户要求时): Commit**

```bash
cd interface && git add src/app/launch/management src/app/launch/hooks/contracts
git commit -m "feat(admin): rewrite management panel to actual DEFAULT_ADMIN_ROLE fns; keep test-chain GLC mint/burn"
```

---

# 阶段 H：刮刮卡链上 SVG

### Task H1：ScratchCardNFT hook 加 getNftSVG

**Files:**
- Modify: `interface/src/app/launch/hooks/contracts/ScratchCardNFT.js`

- [ ] **Step 1: 加 tokenURI 解码方法**

在 `ScratchCardNFT.js` 加（复用 GreatLottoNft 解码范式）：
```javascript
    const getNftSVG = async (tokenId) => {
        let uri = await readContract(config, {
            address: ScratchCardNFTContractAddress, abi: ScratchCardNFTABI,
            functionName: 'tokenURI', args: [tokenId],
        });
        uri = uri.slice('data:application/json;base64,'.length);
        uri = JSON.parse(Buffer.from(uri, 'base64'));
        let img = uri.image.slice('data:image/svg+xml;base64,'.length);
        return Buffer.from(img, 'base64');
    };
```
确保加入 hook 的 return。（变量名 `ScratchCardNFTContractAddress`/`ScratchCardNFTABI`/`config` 按现有 hook 实际对齐。）

- [ ] **Step 2: 验证 build**

Run: `cd interface && pnpm build`
Expected: 成功。

### Task H2：刮刮卡卡面改读链上 SVG，删手生成

**Files:**
- Modify: 刮刮卡卡面消费组件（`scratchcard/components/CardArtwork.jsx` 的调用方，如 `scratchcard/mine/`、`scratchcard/card/`、`scratchcard/manage/detail/`）
- Delete: `interface/src/app/launch/scratchcard/components/CardArtwork.jsx`（确认无消费方后）
- Delete: `interface/src/app/launch/scratchcard/lib/cardArt.js`（确认无消费方后）

- [ ] **Step 1: grep CardArtwork / cardArt 消费方**

Run: `cd interface && grep -rn "CardArtwork\|cardArt\|lib/cardArt" src/app/launch/scratchcard --include=*.js --include=*.jsx | grep -v "components/CardArtwork.jsx\|lib/cardArt.js"`
Expected: 列出所有引用卡面手生成的页面/组件。

- [ ] **Step 2: 每个消费方改为渲染链上 SVG**

对每个消费方，把 `<CardArtwork .../>` 替换为读 `getNftSVG(tokenId)` + `<img src={dataUri}>`。新建一个轻量展示组件 `scratchcard/components/CardSvgImage.jsx`：
```javascript
'use client';
import { useState, useEffect } from 'react';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';

export default function CardSvgImage({ tokenId, className }) {
    const { getNftSVG } = useScratchCardNFT();
    const [src, setSrc] = useState(null);
    useEffect(() => {
        let alive = true;
        (async () => {
            try { const svg = await getNftSVG(tokenId); if (alive) setSrc(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`); }
            catch {}
        })();
        return () => { alive = false; };
    }, [tokenId]);
    if (!src) return <div className={className} />;
    return <img alt={`Card #${tokenId}`} src={src} className={className} />;
}
```
列表场景的多 token 读取用 `chunkedAll(ids, 20, getNftSVG)` 控并发。

- [ ] **Step 3: 删手生成逻辑**

确认 `CardArtwork.jsx` / `lib/cardArt.js` 无消费方后：
Run: `cd interface && rm -f src/app/launch/scratchcard/components/CardArtwork.jsx src/app/launch/scratchcard/lib/cardArt.js`
删对应 vitest（若有针对 cardArt 的测试）。

- [ ] **Step 4: 验证 build + test + 手测**

Run: `cd interface && pnpm build && pnpm test:run`
Expected: build 成功、vitest 全绿、无 CardArtwork/cardArt 悬空引用。

本地连测试链：刮刮卡列表/详情卡面渲染为链上 SVG（与钱包一致）。

- [ ] **Step 5 (仅用户要求时): Commit**

```bash
cd interface && git add src/app/launch/scratchcard src/app/launch/hooks/contracts/ScratchCardNFT.js
git commit -m "feat(scratchcard): render NFT card from on-chain tokenURI SVG; drop client-side cardArt"
```

---

# 阶段 I：i18n + 收尾

### Task I1：i18n 补串（7 语言）

**Files:**
- Modify: `interface/messages/{en,es,fr,ja,pt,zh-CN,zh-HK}.json`

- [ ] **Step 1: 在 en.json 加新命名空间串**

加（按现有命名空间风格）：`Vault.*`（overview/deposit/redeem/cap 提示）、`Investment.*`（open/gallery/detail/claim/redeem/risk）、`Channel.*`（withdraw/pending/register/rename/global）、`Management.*`（benefitRate/nftSvg/entropy/vault/glc/partnerRole/testCoin）、`Mine.*`（balance/asset）。删 `Dao.*` 相关串。

- [ ] **Step 2: 同步其余 6 语言**

对每个新增 key，在 `es/fr/ja/pt/zh-CN/zh-HK.json` 补同结构（先英文占位亦可，至少 key 齐全防 next-intl 缺 key 报错）。删各文件的 `Dao.*`。

- [ ] **Step 3: 验证 build**

Run: `cd interface && pnpm build`
Expected: 成功，无 next-intl missing-message 报错。

- [ ] **Step 4 (仅用户要求时): Commit**

```bash
cd interface && git add messages
git commit -m "i18n: add vault/investment/channel/management/mine strings; drop DAO"
```

### Task I2：全量验收

- [ ] **Step 1: 全量 build + test + lint**

Run: `cd interface && pnpm build && pnpm test:run && pnpm lint`
Expected: 全绿。

- [ ] **Step 2: GreatLottoCore 回归**

Run: `cd GreatLottoCore && forge test`
Expected: 全绿。

- [ ] **Step 3: 三道 review 门（人工触发）**

- `/flow-review-spec`（本方案 review，若尚未过）
- `requesting-code-review`（代码 review）
- `/security-review`（**GreatLottoCore 合约改动必跑** —— InvestmentPosition Enumerable 的 `_update` 钩子涉及转移路径，须确认未破坏「Position 字段转让不重置」安全边界）

---

## 实施顺序总览

A（合约+ABI）→ B（导航）→ C（删旧）→ D（金库）→ E（渠道）→ F（投资仓位）→ G（管理员）→ H（刮刮卡 SVG）→ I（i18n+验收）。

> A 是 F 的前置（仓位枚举依赖合约新方法）。B/C 是后续各页的骨架前提。D/E/F/G/H 之间相对独立，可并行或调序，但建议按上表顺序逐阶段验收。
