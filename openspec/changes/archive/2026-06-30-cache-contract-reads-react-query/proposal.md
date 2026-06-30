## Why

合约操作时钱包弹窗慢、页面"刷新慢"。已定位并修复弹窗侧（见 Impact 的「已落地前置」）；剩余的「页面刷新慢」根因是：全仓 ~70 个合约读取全是命令式 `readContract(config, ...)`（`wagmi/actions`），不进 React Query 缓存。`QueryClient` 是裸 `new QueryClient()` 无配置，页面靠 `useEffect → refresh() → useState` 手动管理。结果：返回上一页 / 切 tab / 切账户都全量重打 RPC，无去重、无缓存、无瞬时回显，体感慢。

## What Changes

- 展示性读取（渲染期声明、用于页面展示的视图：`getCardOverview` / `balanceOf` / 奖池余额 / 列表项 / vault overview / coin 余额等）迁到 `useReadContract`，由 React Query 托管去重与缓存。
- 命令式 / 流程读取（permit 的 name·version·nonce、`useDrawWatcher.readRequest`、`useEntropyFee`、写交易前预读、`resolveDeadline` 等在 `await` 流程 / 事件回调 / 轮询里的读取）**保留命令式控制流**，但改走 `queryClient.fetchQuery` 接入**同一缓存**（不破坏现有控制流）。
- 写交易成功后由**精准 invalidate** 替换现有手动 `await refresh()`：每个写操作只 `invalidateQueries` 受影响的 queryKey（如买卡后只刷该卡 overview + 余额）。
- `QueryClient` 配默认值：`staleTime` ~30–60s、关闭 `refetchOnWindowFocus`、合理 `gcTime`。
- 统一 **queryKey 约定**（`[chainId, address, functionName, args]` 量级的稳定结构）并集中到一处工具，供 hook 读取与写后 invalidate 共用。
- 测试 mock 从「`readContract` 顺序 mock（`mockResolvedValueOnce`）」改为「queryKey-based mock」，并新增「写成功 → invalidate → refetch」链路断言。

非目标（明确不做）：不改任何合约 / ABI；不动已落地的 batch transports 与 `watchChainId` effect 化；不引入跨链聚合读取或新 RPC 提供商。

## Capabilities

### New Capabilities
- `contract-read-caching`: 合约读取数据经 React Query 缓存的行为契约——展示读取走 hook、流程读取经 `fetchQuery` 接同一缓存、queryKey 约定、staleTime / refetch 策略、写后精准 invalidate 的失效规则。

### Modified Capabilities
<!-- 无既有 spec 的需求级行为变更：本仓 openspec/specs/ 下无对应能力 spec，读取缓存是新引入的前端行为契约。 -->

## Impact

- **已落地前置（本 change 不得回退）**：`src/app/launch/layout.js` 已加 `http(url,{batch:true})` 批处理 transports；`src/app/launch/components/transactionBar.js` 的 `watchChainId` 已 effect 化带 cleanup。
- **contract hooks（~10）**：`hooks/contracts/{ScratchCard,ScratchCardNFT,ScratchCardPrizePool,PrizePool,GreatLotto,GreatLottoNft,SalesChannel,SalesVault,InvestmentPosition,usePartnerRole}.js` + `hooks/{coin,permit}.js`。
- **流程 hooks（3）**：`hooks/{useDrawWatcher,useDrawActions,useEntropyFee}.js`（保留命令式，改接 `fetchQuery`）。
- **页面（~11）**：`scratchcard/{card,buy-card,manage-cards,my-cards,my-tickets}`、`lottery/my-tickets`、`vault`、`mine`、`management/{coin,entropy}`、`channel`——把 `useEffect→refresh()` 改为 hook 消费 + 写后 invalidate。
- **配置**：`layout.js` 的 `QueryClient` 默认值。
- **测试**：上述 hook 的 `__tests__/*` 全套 mock 重写。
- 纯 `interface` 仓改动，不触发跨仓流程；但属大型重构，须过 `/flow-review-spec`（方案）+ `requesting-code-review`（代码）。
