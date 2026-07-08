#!/usr/bin/env node
/**
 * local-reveal —— 本地链（chainId 31337）手动 / 自动开奖工具。
 *
 * 为什么需要它：本地链用 `MockEntropy` 桩替代真实 Pyth Entropy，**没有 provider/keeper
 * 自动触发回调**。所以经 interface 手动测试时，刮刮卡 `draw`/`buyAndDraw` 与彩票
 * `requestDraw` 请求发出后，seq 永远停在 `requested`（不铸票、不结算）。App 内的"手动
 * reveal"按钮走 Pyth fortuna 服务，31337 没有 fortuna 覆盖 → 直接抛错；retryRequest 也
 * 只是再排一个同样没人回调的请求。本脚本替 keeper 调 `MockEntropy.mockReveal` 推进开奖。
 *
 * 覆盖两条流程（两个独立部署的 MockEntropy，mockReveal 首参语义不同——已核对源码）：
 *   - scratchcard: ScratchCard/contracts/mocks/MockEntropy.mockReveal(requester, seq, rand)
 *                  requester == ScratchCard 合约地址
 *   - lottery:     GreatLottoCore/contracts/mocks/MockEntropy.mockReveal(provider, seq, rand)
 *                  第一参传 entropyProvider（内部转发给存储的 requester = GreatLotto）
 *
 * 发现 outstanding 请求：两个 mock 都有 public `nextSequenceNumber` + `getRequestV2`。
 * 枚举 1..nextSequenceNumber-1，`r.requester != 0x0` 即仍 pending（reveal 后被 delete 归零）。
 * 无需扫事件日志 / 记 fromBlock；retry 产生的新 seq 下一轮自动被拾起。
 *
 * 用法：
 *   node scripts/local-reveal.mjs [options]
 *   pnpm reveal:local -- [options]
 *
 *   --flow  scratchcard|lottery|both   默认 both
 *   --watch                            轮询自动 reveal（默认一次性），模拟 keeper
 *   --interval <sec>                   watch 轮询间隔，默认 3
 *   --rpc <url>                        默认 http://127.0.0.1:8545
 *   --seq <n>                          只 reveal 指定 seq（需配合单一 --flow）
 *   --fail <n>                         对 seq 调 markCallbackFailed（造 recoverable 态，测恢复 UI；需单一 --flow）
 *   --key <0x..>                       覆盖签名私钥（默认内置 hardhat #0 测试私钥）
 *
 * 仅本地开发使用——脚本永不上链、不进生产构建。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
    createPublicClient, createWalletClient, http, keccak256, toHex, isAddress,
} from 'viem'
import { hardhat } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'

const HERE = dirname(fileURLToPath(import.meta.url))
const ZERO = '0x0000000000000000000000000000000000000000'
// hardhat/anvil 内置解锁账户 #0（0xf39F…2266）——mockReveal 无权限控制，任何有余额账户都行。
const DEFAULT_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'

// 两个 mock 的 getRequestV2 / nextSequenceNumber / mockReveal 签名完全一致（仅首参语义不同），共用一份 ABI。
const MOCK_ABI = [
    { type: 'function', name: 'nextSequenceNumber', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint64' }] },
    {
        type: 'function', name: 'mockReveal', stateMutability: 'nonpayable',
        inputs: [{ name: 'a', type: 'address' }, { name: 'sequenceNumber', type: 'uint64' }, { name: 'randomNumber', type: 'bytes32' }],
        outputs: [],
    },
    {
        type: 'function', name: 'markCallbackFailed', stateMutability: 'nonpayable',
        inputs: [{ name: 'sequenceNumber', type: 'uint64' }], outputs: [],
    },
    {
        type: 'function', name: 'getRequestV2', stateMutability: 'view',
        inputs: [{ type: 'address' }, { name: 'sequenceNumber', type: 'uint64' }],
        outputs: [{
            type: 'tuple', name: 'r', components: [
                { name: 'provider', type: 'address' },
                { name: 'sequenceNumber', type: 'uint64' },
                { name: 'numHashes', type: 'uint32' },
                { name: 'commitment', type: 'bytes32' },
                { name: 'blockNumber', type: 'uint64' },
                { name: 'requester', type: 'address' },
                { name: 'useBlockhash', type: 'bool' },
                { name: 'callbackStatus', type: 'uint8' },
                { name: 'gasLimit10k', type: 'uint16' },
            ],
        }],
    },
]

function parseArgs(argv) {
    const out = { flow: 'both', watch: false, interval: 3, rpc: 'http://127.0.0.1:8545', seq: null, fail: null, key: DEFAULT_KEY }
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i]
        const next = () => argv[++i]
        if (a === '--watch') out.watch = true
        else if (a === '--flow') out.flow = next()
        else if (a === '--interval') out.interval = Number(next())
        else if (a === '--rpc') out.rpc = next()
        else if (a === '--seq') out.seq = BigInt(next())
        else if (a === '--fail') out.fail = BigInt(next())
        else if (a === '--key') out.key = next()
        else if (a === '-h' || a === '--help') { out.help = true }
        else { console.warn(`[local-reveal] 未知参数：${a}`) }
    }
    return out
}

const HELP = `local-reveal —— 本地链手动/自动开奖（模拟 Pyth keeper）

  node scripts/local-reveal.mjs [options]

  --flow  scratchcard|lottery|both   默认 both
  --watch                            轮询自动 reveal（模拟 keeper），默认一次性
  --interval <sec>                   watch 轮询间隔，默认 3
  --rpc <url>                        默认 http://127.0.0.1:8545
  --seq <n>                          只 reveal 指定 seq（需单一 --flow）
  --fail <n>                         对 seq 调 markCallbackFailed（造 recoverable，需单一 --flow）
  --key <0x..>                       覆盖签名私钥（默认 hardhat #0）
`

/** 读运行时地址本 + Core 部署产物，组装每条流程的 { mock, firstArg }。缺地址的流程返回 null。 */
function resolveFlows() {
    const flows = {}

    // 运行时地址本（app 自己用的同一份）：scratchcard mock/合约 + entropyProvider。
    let book = null
    try {
        const addrPath = join(HERE, '..', 'src', 'app', 'launch', 'address.json')
        book = JSON.parse(readFileSync(addrPath, 'utf8'))['31337']
    } catch (e) {
        console.warn(`[local-reveal] 读 address.json 失败：${e.message}`)
    }
    const scMock = book?.entropy?.entropyAddress
    const scAddr = book?.contracts?.ScratchCardContractAddress
    const provider = book?.entropy?.entropyProvider
    if (isAddr(scMock) && isAddr(scAddr)) {
        flows.scratchcard = { mock: scMock, firstArg: scAddr }
    } else {
        console.warn('[local-reveal] address.json[31337] 缺 ScratchCard MockEntropy / 合约地址 → 跳过 scratchcard')
    }

    // 彩票 mock：运行时 address.json 不含 core mock，从 sibling Core 部署产物取。
    let coreMock = null
    try {
        const p = join(HERE, '..', '..', 'GreatLottoCore', 'ignition', 'deployments', 'chain-31337', 'deployed_addresses.json')
        coreMock = JSON.parse(readFileSync(p, 'utf8'))['GreatLottoCoreLocal#MockEntropy']
    } catch { /* Core 未本地部署 */ }
    if (isAddr(coreMock) && isAddr(provider)) {
        flows.lottery = { mock: coreMock, firstArg: provider }
    } else {
        console.warn('[local-reveal] 未找到 Core MockEntropy 或 entropyProvider → 跳过 lottery')
    }

    return flows
}

function isAddr(x) {
    return typeof x === 'string' && isAddress(x) && x.toLowerCase() !== ZERO
}

/** 非零 bytes32，掺入启动时间戳做种，令多次运行结果有变化。 */
const SALT = Date.now()
const randomFor = (flow, seq) => keccak256(toHex(`local-reveal:${flow}:${SALT}:${seq}`))

async function revealOne(clients, flow, cfg, seq, random) {
    const hash = await clients.wallet.writeContract({
        address: cfg.mock, abi: MOCK_ABI, functionName: 'mockReveal',
        args: [cfg.firstArg, seq, random], chain: hardhat, account: clients.account,
    })
    await clients.pub.waitForTransactionReceipt({ hash, timeout: 60_000 })
    return hash
}

/** 扫一遍某流程所有 outstanding seq 并 reveal，返回本轮 reveal 的 seq 数。 */
async function scanFlow(clients, flow, cfg) {
    const next = await clients.pub.readContract({ address: cfg.mock, abi: MOCK_ABI, functionName: 'nextSequenceNumber' })
    let count = 0
    for (let seq = 1n; seq < BigInt(next); seq++) {
        let r
        try {
            r = await clients.pub.readContract({ address: cfg.mock, abi: MOCK_ABI, functionName: 'getRequestV2', args: [ZERO, seq] })
        } catch { continue }
        if (!r || r.requester === ZERO) continue // 已 reveal / 未占用
        try {
            await revealOne(clients, flow, cfg, seq, randomFor(flow, seq))
            console.log(`[local-reveal] ${flow}: revealed seq #${seq}`)
            count++
        } catch (e) {
            console.warn(`[local-reveal] ${flow}: reveal seq #${seq} 失败：${e?.shortMessage || e?.message || e}`)
        }
    }
    return count
}

async function main() {
    const opts = parseArgs(process.argv.slice(2))
    if (opts.help) { console.log(HELP); return }

    const account = privateKeyToAccount(opts.key)
    // 大 callback（qty=10 开奖 ~1.1M gas）叠加 HardhatNetwork EDR 冷启动，首个 tx 可超过 viem
    // 默认 10s HTTP 超时 → 拉长到 60s（reveal 走 waitForTransactionReceipt，同样给 60s）。
    const transport = http(opts.rpc, { timeout: 60_000 })
    const clients = {
        account,
        pub: createPublicClient({ chain: hardhat, transport }),
        wallet: createWalletClient({ chain: hardhat, transport, account }),
    }

    // 链 id 提示（不阻断，允许指向 e2e anvil 等其他本地节点）。
    try {
        const id = await clients.pub.getChainId()
        if (id !== 31337) console.warn(`[local-reveal] 注意：连到的链 id 为 ${id}（非 31337）；本工具仅对本地 MockEntropy 有意义。`)
    } catch (e) {
        console.error(`[local-reveal] 连不上 RPC ${opts.rpc}：${e?.shortMessage || e?.message || e}`)
        process.exitCode = 1
        return
    }

    const flows = resolveFlows()
    const wanted = opts.flow === 'both' ? ['scratchcard', 'lottery'] : [opts.flow]
    const active = wanted.filter((f) => flows[f])
    if (active.length === 0) {
        console.error(`[local-reveal] 没有可用流程（flow=${opts.flow}）；确认已本地部署且 address.json 已回填。`)
        process.exitCode = 1
        return
    }

    // 定向操作：--seq / --fail 需单一流程。
    if (opts.seq != null || opts.fail != null) {
        if (active.length !== 1) {
            console.error('[local-reveal] --seq / --fail 需配合单一 --flow scratchcard|lottery。')
            process.exitCode = 1
            return
        }
        const flow = active[0]
        const cfg = flows[flow]
        if (opts.fail != null) {
            const hash = await clients.wallet.writeContract({
                address: cfg.mock, abi: MOCK_ABI, functionName: 'markCallbackFailed',
                args: [opts.fail], chain: hardhat, account,
            })
            await clients.pub.waitForTransactionReceipt({ hash, timeout: 60_000 })
            console.log(`[local-reveal] ${flow}: markCallbackFailed seq #${opts.fail}（该 seq 进入 recoverable，可在 app 内 re-draw）`)
        }
        if (opts.seq != null) {
            await revealOne(clients, flow, cfg, opts.seq, randomFor(flow, opts.seq))
            console.log(`[local-reveal] ${flow}: revealed seq #${opts.seq}`)
        }
        return
    }

    const sweep = async () => {
        let total = 0
        for (const flow of active) total += await scanFlow(clients, flow, flows[flow])
        return total
    }

    if (!opts.watch) {
        const n = await sweep()
        console.log(`[local-reveal] 完成，本次 reveal ${n} 个 pending 请求（flows: ${active.join(', ')}）。`)
        return
    }

    // watch：轮询模拟 keeper。
    console.log(`[local-reveal] watch 模式，每 ${opts.interval}s 扫一次（flows: ${active.join(', ')}）；Ctrl-C 退出。`)
    for (;;) {
        try { await sweep() } catch (e) { console.warn(`[local-reveal] 扫描出错：${e?.shortMessage || e?.message || e}`) }
        await new Promise((r) => setTimeout(r, Math.max(1, opts.interval) * 1000))
    }
}

main().catch((e) => {
    console.error('[local-reveal] 未捕获错误：', e)
    process.exitCode = 1
})
