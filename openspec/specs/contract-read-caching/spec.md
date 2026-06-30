# contract-read-caching Specification

## Purpose
TBD - created by archiving change cache-contract-reads-react-query. Update Purpose after archive.
## Requirements
### Requirement: 展示性读取经 React Query 托管

所有用于页面展示的合约读取 MUST 经 React Query 缓存托管（经 `queryClient.fetchQuery`，或等价的 `useReadContract`/`useReadContracts`），其结果按 queryKey 入缓存，而非裸 `readContract` 直读不入缓存。

> 落地形态见 design D1：本仓统一采用 `fetchQuery`（保留现有命令式控制流），底层与 `useReadContract` 进同一缓存、同一 staleTime，缓存红利相同。

#### Scenario: 首次进入页面读取展示数据
- **WHEN** 用户首次进入某展示页面（如刮刮卡详情）
- **THEN** 页面经 React Query 缓存层发起读取，最终展示链上数据
- **AND** 读取结果写入 React Query 缓存，键为该读取的 queryKey

#### Scenario: 同页多处读取同一视图被去重
- **WHEN** 同一页面 / 多个组件在同一渲染周期声明对同一 `(address, functionName, args)` 的读取
- **THEN** React Query 合并为单次 RPC（去重），所有消费方共享同一结果

### Requirement: 流程读取接入同一缓存

在 `await` 流程、事件回调或轮询定时器中按需发起的命令式读取（permit 的 name/version/nonce、`useDrawWatcher` 的 per-seq 状态读取、写交易前预读、`resolveDeadline` 等）MUST 保留其命令式控制流，但经 `queryClient.fetchQuery` 接入与展示读取**同一**缓存，使两侧共享缓存命中与失效。

#### Scenario: 弱时效流程读取命中已填充的缓存
- **WHEN** 某**弱时效 / 不可变**流程读取（如 permit 的 `name` / `version`、`entropyTimeout`）的 queryKey 已在 staleTime 内被填充
- **THEN** `fetchQuery` 直接返回缓存值，不发起新的 RPC

#### Scenario: 命令式读取不破坏控制流
- **WHEN** 写交易流程在签名前需要 permit nonce / name / version
- **THEN** 该读取仍以 `await` 形式在事件处理器中同步取得结果，调用方控制流不变

### Requirement: 强时效写前预读取最新值

喂给写交易 / 授权决策的强时效预读（permit `nonces`、approve 交易成功后的 `allowance` re-read、喂写交易的 `balance` 与 entropy `fee`）经 `fetchQuery` 时 MUST 强制 fresh read（`staleTime: 0`，或读前对该 key 失效后再 fetch），不得返回 staleTime 内的旧缓存值；其结果仍写入缓存供后续展示去重。

#### Scenario: 签名前读 nonce 取链上最新值
- **WHEN** 用户连续两次经 permit 授权（第一次成功后 nonce 已自增）
- **THEN** 第二次签名前的 nonce 读取取链上最新 nonce，不复用第一次填充的旧缓存值
- **AND** 签名对当前链上 nonce 有效，permit 不因 nonce 失配 revert

#### Scenario: approve 后 re-read allowance 取最新值
- **WHEN** 用户的 approve 交易确认成功，流程随即 re-read allowance 以决定是否放行花费
- **THEN** 该 re-read 取链上最新 allowance，不命中 approve 前的旧缓存值
- **AND** 不因旧（小）值误报余额不足中止，也不因旧（大）值误跳过授权导致花费 revert

### Requirement: 统一 queryKey 约定

合约读取的 queryKey MUST 遵循统一、稳定的结构（至少包含链标识、合约地址、函数名、参数），并由集中的工具函数生成，供展示读取、流程读取与写后 invalidate 三方共用同一 key 形态。

#### Scenario: 同一逻辑读取在不同调用点生成一致 key
- **WHEN** 展示读取与写后 invalidate 指向同一逻辑读取（如某卡 overview）
- **THEN** 两者由同一工具生成结构一致的 queryKey，invalidate 能精确命中该缓存项

#### Scenario: 参数变化产生不同缓存项
- **WHEN** 同一函数以不同 args 读取（如不同 tokenId 的 overview）
- **THEN** 生成不同 queryKey，互不覆盖

### Requirement: 写交易成功后精准失效

每个写交易成功后 MUST 仅 `invalidateQueries` 受该写操作影响的 queryKey（精准失效），而非全量刷新或不刷新。受影响的 query 在下次访问时重新拉取，未受影响的 query 保留缓存。

#### Scenario: 买卡后只刷新受影响读取
- **WHEN** 用户买卡交易确认成功
- **THEN** 系统 invalidate 该卡 overview 与用户相关余额的 queryKey
- **AND** 不 invalidate 无关卡的 overview 或其它页面数据

#### Scenario: 失效后回显最新链上状态
- **WHEN** 写成功触发 invalidate，且对应 query 正被某挂载组件消费
- **THEN** React Query 自动 refetch 该 query，组件展示更新后的链上状态

### Requirement: 缓存新鲜度与重取策略

`QueryClient` MUST 配置较长 staleTime（约 30–60s）并关闭无谓的窗口聚焦重取（`refetchOnWindowFocus: false`），以在「本人操作经 invalidate 立即反映」与「他人引起的链上变化最多滞后 staleTime」之间取得既定权衡。

#### Scenario: staleTime 内返回上一页瞬时回显
- **WHEN** 用户在 staleTime 窗口内离开并返回某展示页面
- **THEN** 页面直接展示缓存数据、不发起 RPC、无 loading 闪烁

#### Scenario: 窗口重新聚焦不触发批量重取
- **WHEN** 用户切走浏览器 tab 后再切回
- **THEN** 系统不因聚焦事件自动重取已缓存的合约读取

