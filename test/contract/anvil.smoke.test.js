import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { startAnvil, isAnvilAvailable, TEST_ACCOUNT_ADDRESS } from './anvilFixture.js'
import { parseEther } from 'viem'

const hasAnvil = isAnvilAvailable()

describe.skipIf(!hasAnvil)('Anvil 烟囱测试 (要求本机有 anvil)', () => {
  let anvil

  beforeAll(async () => {
    anvil = await startAnvil()
  })

  afterAll(async () => {
    if (anvil) await anvil.stop()
  })

  it('chainId 是 31337 (hardhat)', async () => {
    const id = await anvil.publicClient.getChainId()
    expect(id).toBe(31337)
  })

  it('默认账户预充 10000 ETH', async () => {
    const balance = await anvil.publicClient.getBalance({ address: TEST_ACCOUNT_ADDRESS })
    expect(balance).toBeGreaterThanOrEqual(parseEther('9999'))
  })

  it('mine 一个区块后 blockNumber +1', async () => {
    const before = await anvil.publicClient.getBlockNumber()
    await anvil.testClient.mine({ blocks: 1 })
    const after = await anvil.publicClient.getBlockNumber()
    expect(after).toBe(before + 1n)
  })
})

describe.skipIf(hasAnvil)('Anvil 不可用时跳过提示', () => {
  it('占位：安装 foundry 后会启用合约集成测试', () => {
    expect(hasAnvil).toBe(false)
  })
})
