## MODIFIED Requirements

### Requirement: 我的票按 drawState 自助开奖与恢复

`/launch/lottery/my-tickets` SHALL 以三态（待开奖 / 开奖中 / 已开奖）渲染每张票，coarse 态由**纯函数 `deriveTicketStatus(ticket, watchEntry)`** 从链上 `drawState{None,Requested,Drawn}` 与 watcher 条目（**按 `tokenId` 匹配**，键归一 `String(tokenId)`）共同推导，且 MUST 吸收 `drawState`↔watcher 双向滞后：`drawState===Drawn || watch==='drawn'` → 已开奖；`drawState===Requested || 活跃 watch(requested/recoverable/unknown)` → 开奖中；否则 → 待开奖。操作按态渲染：待开奖→Request Draw(`requestDraw(tokenId, userRandom)`，in-flight/busy 时 MUST 禁用以防重复开奖)；开奖中(recoverable)→手动揭示·重试(互斥+二次确认)；已开奖+debt>0→Claim Debt；另 pendingPayout>0→Claim Payout。MUST 复用 C1 `useDrawWatcher`/`useDrawActions`/`DrawStateBadge`，`storagePrefix='lottery:pending:'`，持久化含 userRandom+entropyProvider。

#### Scenario: 未开奖发起开奖
- **WHEN** 票 drawState=None 且无活跃 watch 条目
- **THEN** 提供 Request Draw，成功后写 pending（含 userRandom+entropyProvider）

#### Scenario: 恢复互斥
- **WHEN** 票 recoverable
- **THEN** 提供手动揭示 / 重试互斥按钮，retry 前二次确认

#### Scenario: 领债与兜底分离
- **WHEN** 票 Drawn 且 `getDebt(tokenId)>0`，或 `pendingPayoutOf(user)>0`
- **THEN** 分别提供 Claim Debt(`claimDebt`) 与 Claim Payout(`claimPayout`)

#### Scenario: 请求→刷新窗口不重复开奖（双向滞后守卫）
- **WHEN** 票本地 `drawState` 仍为 None，但按 tokenId 匹配到的 watch 条目为 `requested`
- **THEN** 该票判为开奖中，MUST NOT 渲染 Request Draw 按钮

#### Scenario: 回调→刷新窗口不卡在开奖中
- **WHEN** 票本地 `drawState` 仍为 Requested，但其 watch 条目为 `drawn`
- **THEN** 该票判为已开奖

## ADDED Requirements

### Requirement: 我的票 NFT 卡片网格与放大

`/launch/lottery/my-tickets` SHALL 以响应式网格（手机 1 列 / 平板 2 列 / 桌面 3 列）渲染每张票为卡片，卡片展示该票链上 NFT SVG（经 `nft.getNftSVG(tokenId)`，批量有界并发预取）。点击 NFT 图 SHALL 打开放大灯箱，灯箱 MUST 可经 Esc / 点背景 / 关闭控件关闭。SVG 拉取失败 SHALL 降级为占位且不阻塞该卡其余信息。

#### Scenario: 持票渲染为 NFT 卡
- **WHEN** 已连接的持有人拥有一张或多张彩票
- **THEN** 每张票渲染为一个卡片，含 NFT 图（`<img>` src 为非空 `data:image/svg+xml;base64,` URI）与票号 `#<tokenId>`

#### Scenario: 灯箱开合
- **WHEN** 点击某票 NFT 图
- **THEN** 出现放大灯箱；按 Esc / 点背景 / 关闭控件后灯箱关闭

#### Scenario: SVG 失败降级
- **WHEN** 某票 `getNftSVG` 失败
- **THEN** 该卡以占位替代图片，仍显示状态 / 中奖 / 操作

### Requirement: 我的票状态筛选 Tab

`/launch/lottery/my-tickets` SHALL 提供筛选 Tab 全部 / 待开奖 / 开奖中 / 已开奖，按 `deriveTicketStatus` 的 coarse 态过滤网格。

#### Scenario: 各 Tab 精确过滤
- **WHEN** 持有人拥有待开奖票 A、开奖中票 B、已开奖票 C 并选择某 Tab
- **THEN** 待开奖恰显示 {A}、开奖中恰 {B}、已开奖恰 {C}、全部显示 {A,B,C}

### Requirement: 已开奖中奖与债务展示

已开奖票的卡片 SHALL 展示开奖号码 `drawNumber`（7 个：6 前区 + 1 后区，逐球可独立断言、按链上数组顺序），并在非零时展示 `normalAward` 与 `topBonusAmount`，均以整枚 GLC `formatUnits(x,18)` 格式化（无 wei 尘埃）。有债务时（`getDebt>0`）SHALL 展示债务额 `formatUnits(debt,18) GLC`。票的注数 `count` 与倍数 `multiple` SHALL 展示。

#### Scenario: 中奖票显示精确奖金
- **WHEN** 已开奖票 `normalAward = 1e18`
- **THEN** 奖金元素精确读作 `1 GLC`（非 `1.0`、非尘埃）

#### Scenario: 开奖号码反映链上结果
- **WHEN** 票已开奖且链上有 `drawNumber`
- **THEN** 卡片按链上顺序逐球渲染 7 个号码，每球可独立定位

#### Scenario: 未中奖不显示奖金
- **WHEN** 已开奖票 `normalAward=0` 且 `topBonusAmount=0`
- **THEN** 不显示奖金 / 头奖元素（可显示未中奖占位）

### Requirement: 开奖完成自动刷新

`/launch/lottery/my-tickets` SHALL 在某被观察票的 watch 条目转为 `drawn` 时重读其 `getTicket`，使开奖号码与奖金无需手动刷新即显示。

#### Scenario: 回调后无需重载即显示结果
- **WHEN** 用户正观察的某票 watch 条目转为 `drawn`
- **THEN** 页面刷新该票数据，卡片显示开奖号码与任何奖金

### Requirement: 列表级状态与待领付款横幅

`/launch/lottery/my-tickets` SHALL 在无票 / 加载中 / 未连接钱包 / 合约未配置 时分别渲染空态 / 加载 / 连接钱包 / 未配置占位而非网格。连接账户的 `pendingPayoutOf(account) > 0` 时 SHALL 顶部展示待领付款横幅，含金额 `formatUnits(x,18) GLC` 与 Claim Payout 动作；为 0 时不显示横幅。

#### Scenario: 列表占位态
- **WHEN** 持有人无票 / 列表加载中 / 未连接钱包 / 合约在该链未配置
- **THEN** 渲染对应的空态 / 加载 / 连接钱包 / 未配置占位，而非票网格

#### Scenario: 待领付款横幅精确金额
- **WHEN** `pendingPayoutOf = 2e18`
- **THEN** 横幅精确读作 `2 GLC` 且提供 Claim Payout
- **WHEN** `pendingPayoutOf = 0`
- **THEN** 不显示横幅
