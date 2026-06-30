# Design: cache-contract-reads-react-query

## Context

`interface` 仓的合约读取当前**完全绕开** React Query：~70 个调用点全是命令式 `readContract(config, ...)`（`wagmi/actions`），结果存进组件 `useState`，靠 `useEffect → refresh()` 手动驱动。`layout.js` 的 `QueryClient` 是裸 `new QueryClient()`（默认 `staleTime: 0`，即永远 stale）。因此返回上一页 / 切 tab / 切账户都全量重打 RPC，无去重、无缓存命中，体感「刷新慢」。

弹窗侧的慢已先行修复（batch transports + `watchChainId` effect 化），本 change 只处理**读取缓存**。

约束：纯 JS（无 TS）；wagmi 2.13 + viem 2.21 + @tanstack/react-query；静态导出（`output: 'export'`）；测试 Vitest + RTL。已确认边界与两项关键决策（精准 invalidate、staleTime ~30–60s）。

## Goals / Non-Goals

**Goals**
- 展示读取经 `useReadContract`/`useReadContracts` 进缓存，返回/切换页面在 staleTime 内瞬时回显。
- 流程读取保留命令式控制流，经 `queryClient.fetchQuery` 共享同一缓存。
- 写成功后精准 invalidate 受影响 queryKey，替换手动 `refresh()`。
- 统一 queryKey 约定 + 集中工具，供读取与失效共用。

**Non-Goals**
- 不改合约 / ABI；不回退已落地的 batch transports 与 `watchChainId` effect 化。
- 不重构 `useDrawWatcher` / `useEntropyFee` 的轮询调度本身（只把其内部读取接入缓存）。
- 不引入 multicall 聚合或新 RPC 提供商。
- 不做 i18n / 视觉变更。

## Decisions

### D1: 全部读取经 `queryClient.fetchQuery` 接入缓存（统一形态，不拆双轨）
> **试点 card 页落地修订（2026-06-30）**：原设想「展示读取迁 `useReadContract` / 流程读取走 `fetchQuery`」双轨。试点发现现有页面已手写整套 `useEffect → refresh() → useState(loading/error)`，且关键读取（`getCardOverview` 等）被写流程与 `persistPendingFromReceipt` 命令式复用——迁 `useReadContract` 会强制把这些读取拆成「hook + 命令式 getter」双形态并重写页面控制流，工作量与回归面翻倍。
>
> 关键事实：`useReadContract` 底层就是 `useQuery(readContract)`，与 `fetchQuery(readContract)` 进**同一缓存、同一 staleTime**——缓存红利（去重 / staleTime 命中 / gcTime）完全相同。`useReadContract` 多出的只是「声明式状态管理」便利，而本仓页面已有等价的手写实现。故采用**统一 fetchQuery**：保留现有命令式控制流，仅把 hook 内 `readContract(config, …)` 改为 `queryClient.fetchQuery({ queryKey: readKey(…), queryFn: () => readContract(config, …) })`，零额外缓存损失。

**为什么**：统一形态改动面最小、不拆双形态、缓存收益不变；命令式调用（`await` 流程 / 事件回调 / `setInterval`）天然兼容 `fetchQuery`。
**方案**：所有 contract hook 的读取 getter 内部由裸 `readContract` 改为 `queryClient.fetchQuery({ queryKey, queryFn })`，queryKey 经 `readKey` 工具（D3）。展示读取吃 60s 默认 staleTime；强时效写前预读覆写 `staleTime: 0`（D6）。写后精准 invalidate（D2）。
**Alternatives**：(a) 展示读迁 `useReadContract` 双轨——试点证明在本仓为纯重写、零额外缓存收益，已否决；(b) 命令式读取保持裸 `readContract` 不接缓存——展示侧 invalidate 后命令式侧仍读旧值、且无去重，收益打折，已否决。

### D2: 精准 invalidate（按 queryKey）而非全量
**为什么**：用户已选精准。配合较长 staleTime，本人操作引起的变化靠 invalidate 立即反映，未受影响的缓存不被无谓重取。
**方案**：每个 contract hook 的写方法成功分支调 `queryClient.invalidateQueries({ queryKey: <受影响 key 前缀> })`。invalidate 用 **key 前缀**（如 `[chainId, scratchCardAddr, 'getCardOverview', tokenId]` 或更粗的 `[chainId, scratchCardAddr, 'getCardOverview']`）做范围失效，平衡精度与维护成本。
**Alternatives**：粗粒度 `invalidate 全合约`——简单但多重拉，用户已否决为默认；不失效靠 staleTime 过期——本人操作要等 30–60s 才回显，体验差。

### D3: 集中的 queryKey 工具
**为什么**：读取与 invalidate 必须生成**结构一致**的 key 才能精确命中；散落手写易漂移。
**方案**：新增 `hooks/contracts/queryKeys.js`（或 `lib/queryKeys.js`），导出 `readKey({ chainId, address, functionName, args })` 返回稳定数组，并对 `args` 里的 `bigint` 做可序列化归一（React Query 用结构化比较，bigint 可直接入 key，但需保证同一逻辑读取 args 形态一致）。所有 hook 经它生成 key。
**Alternatives**：依赖 wagmi 内部自动生成的 queryKey——wagmi 的 `useReadContract` 确实自带 queryKey，但**命令式 `fetchQuery` 侧无法复用其私有结构**，且 invalidate 要匹配 wagmi 内部 key 形态脆弱。故自管一套统一 key 用于 fetchQuery + invalidate；展示侧 `useReadContract` 可用 `query: { ... }` 选项对齐或直接消费 wagmi key——见 Open Questions Q1。

### D4: QueryClient 默认值集中配置
**方案**：`layout.js` 改 `new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, gcTime: 5*60_000, refetchOnWindowFocus: false, retry: 1 } } })`。staleTime 取 60s（用户选定 30–60s 区间上沿，缓存命中率最高；本人操作经精准 invalidate 立即反映，60s 仅影响他人引起的链上变化滞后）。
**Alternatives**：每个读取单独传 staleTime——重复且易漏；默认值统一更省心，个别需要更新鲜的读取（如 entropyFee 已自带 10s 轮询）可在调用点覆写。

### D6: 写前 / 签名前预读豁免 staleTime（fresh read）
**为什么**：方案 review（D5）抓到的真实漏洞——并非所有流程读取都能安全命中 staleTime 内的旧缓存。喂给写交易 / 授权决策的预读对**时效敏感**，命中 60s 旧值会产出错误的链上行为：
- **permit `nonces`**：EIP-2612 nonce 每成功一次 permit 即自增；命中上一次旧 nonce → 签名对当前链上 nonce 无效 → permit revert。
- **approve 后 re-read `allowance`**：`payExecute` / `changeCoin` 在 approve 交易成功后再读 allowance 并据此 gate；命中旧（小）值 → 误报余额不足中止，命中旧（大）值 → 误判已授权、跳过 approve → 真实花费 revert。
- **喂给 draw `value` 的 entropy fee 预读**：偏旧报价叠加 1.2–1.3x buffer 大概率仍兜得住，风险较低，但仍应一致地不吃 staleTime。

**方案**：把流程读取分两类，由集中工具/调用约定区分：
- **弱时效 / 不可变流程读**（permit 的 `name` / `version`、`entropyTimeout` 等）：可经 `fetchQuery` 命中共享缓存，享去重。
- **强时效写前预读**（`nonces`、approve 后的 `allowance` re-read、喂写交易的 `balance` / entropy `fee`）：经 `fetchQuery` 时 MUST 传 `staleTime: 0`（强制 fresh read，结果仍写入 cache 供后续展示去重），**不得返回 staleTime 内旧值**。等价做法：读前对该 key `invalidateQueries` 再 fetch。
**Alternatives**：(a) 全部流程读统一吃 60s 缓存——会签出无效 permit / 误判授权，已由 review 否决；(b) 强时效读完全不接 cache（裸 readContract）——可行但失去「写入 cache 供展示去重」的一致性，且要在两套路径间手工同步，不如统一经 fetchQuery 仅覆写 staleTime。

### D5: 测试 mock 从顺序 mock 改 queryKey-based
**为什么**：现有测试 `vi.mock('wagmi/actions')` + `mockResolvedValueOnce` 依赖**读取顺序**；迁移后读取由 React Query 调度，顺序不再确定。
**方案**：mock 改为按 `(functionName, args)` 路由返回值（`readImpl` 内 switch），与调用顺序解耦；并用每测试新建 `QueryClient` 注入 `renderWithProviders`，避免跨测试缓存污染；新增「写成功 → invalidate 被调用 → refetch」断言。`useReadContract` 走 wagmi，底层仍是 `readContract`，故 mock 层不变，只是断言方式变。

## Risks / Trade-offs

- **[写前预读命中旧缓存 → 无效签名 / 误授权 / 花费 revert]**（方案 review D5 抓到）→ 见 D6：`nonces` / approve 后 `allowance` re-read / 喂写交易的 `balance`·entropy `fee` 这类强时效预读经 `fetchQuery` 时 MUST `staleTime: 0` fresh read，不得返回 staleTime 内旧值；并加测试断言（approve 后 re-read 不命中旧 allowance、连续 permit 的 nonce 不被缓存复用）。
- **[陈旧数据：他人引起的链上变化滞后 staleTime]** → 已与用户确认接受（30–60s）；本人操作经 invalidate 立即反映。关键实时数据（pending draw 状态）由 `useDrawWatcher` 既有 5s 轮询覆盖，不受 staleTime 影响。
- **[invalidate 遗漏：某写操作漏 invalidate 对应 key → 用户看不到自己操作的结果]** → 在 tasks 里逐个写操作建「写 → 受影响 key」映射表并加测试断言；code review 重点核对。
- **[queryKey 漂移：读取侧与 invalidate 侧 key 不一致 → 失效不命中]** → D3 集中工具 + 单测验证「同逻辑读取两侧 key 相等」。
- **[bigint 在 queryKey 的序列化/比较]** → React Query 默认结构化比较支持 bigint；统一工具保证 args 形态一致，必要时归一为字符串。
- **[大型重构回归面广]** → 分批迁移（先 ScratchCard 主链路验证收益，再铺其余），每批跑 `pnpm test:run`；收尾 `pnpm e2e` **完整跑全部用例**兜回归。
- **[误回退已落地前置]** → tasks 首项显式标注「不得改 layout 的 batch transports 与 transactionBar 的 watchChainId effect」。

## Migration Plan

1. 落地基础设施：queryKey 工具 + QueryClient 默认值（D3/D4），不改任何读取，确认无回归。
2. 试点迁移 `scratchcard/card`（读最密、写最多的页面）：展示读取迁 hook、写后精准 invalidate、命令式 permit 读取接 fetchQuery；本地实测「返回/切 tab 秒出」收益，校准 staleTime。
3. 按页面分批铺开其余 10 个页面 + 对应 hook；每批独立可测、独立可回退（git revert 单批 commit）。
4. 流程 hook（useDrawWatcher/useEntropyFee/useDrawActions）内部读取接 fetchQuery。
5. 测试 mock 全套重写 + 新增 invalidate 链路与 fresh-read（D6）断言；`pnpm test:run` 全绿 + `pnpm e2e` 完整跑全部用例通过。
6. **回滚**：每批一个 commit，出问题 revert 该批；基础设施层（D3/D4）向后兼容命令式读取，可单独保留。

## Open Questions

- **Q1**：展示侧用 wagmi 自带 `useReadContract` 的内置 queryKey，还是统一用 D3 自管 key（经 `query.queryKey` 覆写）？倾向后者以让 invalidate 单一来源；待试点页确认 wagmi 是否允许覆写其 queryKey 而不破坏其内部缓存语义。
- **Q2**：invalidate 粒度——按完整 args key 还是 functionName 前缀？倾向「能精确就精确，跨多卡的列表读取用 functionName 前缀」，逐写操作在 tasks 定。
- **Q3**：`mine` / `management/coin` 的多代币循环读取是否改 `useReadContracts` 批量？收益可观但改动形态较大，作为试点后的二期评估项。
