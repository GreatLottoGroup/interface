# 第 3 层：合约集成测试

> **状态：已冻结（2026-06-28）。** 本层的真实业务集成已由**第 4 层 E2E**（`e2e/`，
> 真 ignition 部署三仓 + 真 Pyth 回调 + 真页面驱动）以更高保真度承担。保留此处的
> `anvilFixture` + smoke 仅作「本机 anvil 健康探针」，**不再扩张** `it.todo` 业务用例。
> 新增「链 + 合约」真实路径请加到 `e2e/*.spec.js`（含失败/边界路径），不要在这里补。
> 评估与决策见 [doc/test-coverage-assessment.md](../../doc/test-coverage-assessment.md) 阶段 4。

## 前置条件

```bash
curl -L https://foundry.paradigm.xyz | bash
foundryup
anvil --version   # 验证安装
```

## 运行

```bash
npm run test:contract
```

未安装 anvil 时所有用例自动 skip（不会让 CI 红）。强制跳过可设 `SKIP_ANVIL=1`。

## 现有内容

- `anvilFixture.js` — 启动/停止 Anvil 的工具，导出 `publicClient` / `testClient` / `walletClient`。
  - 默认端口 `8546`（避开生产 `8545`，可用 `ANVIL_PORT` 覆盖）。
  - 默认私钥/地址用 Foundry/Hardhat 的第一个确定性账户。
- `anvil.smoke.test.js` — 三条烟囱用例（chainId / 余额 / mine 区块），验证 fixture 工作。

## 扩展：测真实业务

下面是把 `useGreatLotto` 的 `issueTicket` 端到端跑通的骨架，等你能在本地链上部署合约后填上即可：

```js
// test/contract/issueTicket.test.js
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { startAnvil, isAnvilAvailable } from './anvilFixture.js'
import GreatLottoABI from '../../src/app/abi/GreatLotto.json'

const hasAnvil = isAnvilAvailable()

describe.skipIf(!hasAnvil)('issueTicket 端到端', () => {
  let anvil
  let greatLotto

  beforeAll(async () => {
    anvil = await startAnvil()
    // TODO: 调用部署脚本 / forge script 把合约部署到 anvil
    // greatLotto = await deployGreatLotto(anvil.walletClient)
  })

  afterAll(async () => { await anvil?.stop() })

  it.todo('购票 → 等区块 → checkDraw 返回正确开奖结果')
  it.todo('USDT 购票走 approve 路径，DAI/USDC/GLC 走 permit 路径')
  it.todo('GLETH/WETH 走 ETH 路径')
})
```

## 推荐部署方式

1. **从合约仓库 reuse 部署脚本**：在合约仓库放一个 `script/DeployForTest.s.sol`，前端测试里 `spawnSync('forge', ['script', ...])`。
2. **预生成 genesis state**：用 `anvil --load-state state.json` 直接加载已部署好的状态，最快（推荐 CI）。
3. **viem 直接部署**：把 ABI + bytecode 放进固件里 `walletClient.deployContract(...)`。维护成本最高，不推荐。

## 与前端 Hook 对接

测试可以直接调 `viem` 客户端，不必经过 wagmi。如果想复用 `launch/hooks/contracts/*.js` 的逻辑，那是第 2 层（mock connector）的事——第 3 层只关心"链 + 合约"是否真的按预期工作。
