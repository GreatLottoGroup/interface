# lottery-instant-draw-ui Specification

## Purpose
TBD - created by archiving change async-draw-frontend-lottery. Update Purpose after archive.
## Requirements
### Requirement: 购票与可选立即开奖

`/launch/lottery/issue` SHALL 用 `IssueParam = { numbers, multiple, token, channelId, deadline }`（无 targetBlock/periods）发行票。勾选「立即开奖」时 SHALL 调 `issueTicketAndDraw(IssueParam, userRandom)`（`msg.value=entropyFee`），否则 `issueTicket(IssueParam)`。支付币种 MUST 仅 USDT/USDC/GLC。userRandom MUST 由 CSPRNG 生成非零。

#### Scenario: 立即开奖路径
- **WHEN** 用户勾选「立即开奖」并提交
- **THEN** 调 `issueTicketAndDraw`，附 entropy fee 与非零 userRandom

#### Scenario: 仅购买路径
- **WHEN** 未勾选
- **THEN** 调 `issueTicket`，`msg.value=0`

#### Scenario: 币种收窄
- **WHEN** 选择支付币种
- **THEN** 仅 USDT/USDC/GLC 可选（无 DAI/WETH/GLETH）

### Requirement: 我的票按 drawState 自助开奖与恢复

`/launch/lottery/mine` SHALL 按 `DrawState{None,Requested,Drawn}` 渲染操作：None→Request Draw(`requestDraw(tokenId, userRandom)`)；Requested→等待，超时/失败转 recoverable(手动揭示·重试，互斥+二次确认)；Drawn+debt>0→Claim Debt；另 pendingPayout>0→Claim Payout。MUST 复用 C1 `useDrawWatcher`/`useDrawActions`/`DrawStateBadge`，`storagePrefix='lottery:pending:'`，持久化含 userRandom+entropyProvider。

#### Scenario: 未开奖发起开奖
- **WHEN** 票 drawState=None
- **THEN** 提供 Request Draw，成功后写 pending（含 userRandom+entropyProvider）

#### Scenario: 恢复互斥
- **WHEN** 票 recoverable
- **THEN** 提供手动揭示 / 重试互斥按钮，retry 前二次确认

#### Scenario: 领债与兜底分离
- **WHEN** 票 Drawn 且 `getDebt(tokenId)>0`，或 `pendingPayoutOf(user)>0`
- **THEN** 分别提供 Claim Debt(`claimDebt`) 与 Claim Payout(`claimPayout`)

### Requirement: 浏览页池子与近期开奖（仅链上）

`/launch/lottery/explore` SHALL 展示 `getNormalPoolBalance()`/`getRollingPoolBalance()`/`getTotalDebt()` 与 Recent Draws(`getLogs(LottoDrawFulfilled)`，默认回看 5000 块)。MUST NOT 展示 ETH 轨道。

#### Scenario: 池子读数
- **WHEN** 打开浏览页
- **THEN** 显示 normal/rolling/totalDebt 三池（稳定币轨道）

### Requirement: 去服务端依赖（全部直读链上）

彩票前端 MUST NOT 依赖任何服务端：删除 `NEXT_PUBLIC_SERVER_URL` 与 `hooks/targetBlock.js`，数据源仅「合约 view + viem getLogs + multicall」，MUST NOT 保留服务端 fallback。

#### Scenario: 无 ServerUrl
- **WHEN** 全站构建
- **THEN** 无 `NEXT_PUBLIC_SERVER_URL` 与 `targetBlock` 引用残留

### Requirement: 合约 hook 对齐新 ABI

`GreatLotto.js`/`GreatLottoNft.js`/`PrizePool.js` MUST 对齐真实合约签名，删除区块/开奖人/统一开奖相关旧函数；`requestDraw`/`issueTicketAndDraw`/`retryRequest` MUST 传 `userRandomNumber`。

#### Scenario: 旧函数移除
- **WHEN** 检查三个 hook
- **THEN** 无 `draw/checkDraw/rollupCollection/get*Reward/get*Cost/getBlock*/getTicketsByTargetNumber`

#### Scenario: 批量 view 接入（软依赖 C3）
- **WHEN** 「我的票」枚举持仓
- **THEN** 优先用 `tokenIdsOfOwner`/`getTicketsByOwner`；ABI 未就绪时回退 `balanceOf+tokenOfOwnerByIndex+getTicket`

### Requirement: 不回归全站既有测试

C4 MUST 保持全套 vitest 通过，scratchcard（C2）路径不受影响。

#### Scenario: 全套绿
- **WHEN** 运行 `pnpm test:run`
- **THEN** 全部通过

