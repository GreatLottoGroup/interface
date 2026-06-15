## 1. lib：纯函数模块（先做，TDD）

- [x] 1.1 `lib/userRandom.js`：`generateUserRandomNumber()`（CSPRNG，32 字节非零）+ `isValidUserRandomNumber(hex)`；先写 `__tests__/userRandom.test.js`（非零、格式、全零校验）
- [x] 1.2 `lib/pendingDraws.js`：`storagePrefix` 参数化；`readPending/addPending/forgetPending/buildKey` 按 `(prefix, chainId, account)` 分桶；entry 含 `userRandomNumber` + 新增 `entropyProvider`；旧数据缺字段容错；先写 `__tests__/pendingDraws.test.js`（分桶隔离、字段完整、缺字段不抛错）
- [x] 1.3 `lib/drawReceipt.js`：`decodeRequestedEvent({ config, txHash, eventName })` 事件名参数化 + `persistPendingFromReceipt(...)`；先写 `__tests__/drawReceipt.test.js`（解析 seq、事件缺失返回 null、事件名参数生效）
- [x] 1.4 `lib/manualReveal.js`：受管常量 `FORTUNA_BASE_URL` + `PYTH_CHAIN_ID_MAP`（覆盖 31337/8453/42161/84532/421614）；`fetchRevelation({ pythChainId, seq, provider })` → `providerRevelation`；`simulateReveal(...)` gas 升档；`buildRevealCall(...)` 用 Pyth SDK 命名 `revealWithCallback(provider, seq, userRandomNumber, providerRevelation)`；先写 `__tests__/manualReveal.test.js`（chainId 映射、fortuna 解析、gas 升档逻辑、按传入 provider 查询）

## 2. hooks：链上交互钩子

- [x] 2.1 `hooks/useEntropyFee.js`：参数 `{ contractAddress, abi, feeFn='entropyFee', refreshMs, enabled }`；无参 `entropyFee()`；返回 `{ fee, withBuffer, loading, error, refresh }`；缓存 + 定时刷新
- [x] 2.2 `hooks/useDrawWatcher.js`：参数 `{ contractAddress, abi, entropyAddress, entropyProvider, eventNames, storagePrefix, pollMs }`；三遍扫描分类为 `requested/recoverable(timed-out|callback-failed)/drawn/unknown`；**删除任何 claim 退款态**；`drawn` 后 `forgetPending`
- [x] 2.3 `hooks/useDrawActions.js`：薄封装注入式 `requestDraw` / `retryRequest(oldSeq, newUserRandomNumber, deadline)`（新 userRandom + `value>=entropyFee`）/ 手动揭示（调 manualReveal）/ `claimPayout`；返回各动作的写状态

## 3. components

- [x] 3.1 `components/DrawStateBadge.js`：渲染 `requested/recoverable/drawn` 三类 chip（沿用 token 类样式，禁用 `/X` 透明度修饰）

## 4. 测试与验收

- [x] 4.1 `hooks` 接入测：mock 合约读，验证 `useDrawWatcher` 新状态机分类（含超时/CALLBACK_FAILED 两条 recoverable 路径）；`useDrawActions` 的 retry 签名与 `value` 拼装
- [x] 4.2 `pnpm test:run` 全绿；`pnpm lint` 通过
- [x] 4.3 确认未触碰 `src/app/launch/scratchcard/` 任何现有文件（`git diff --name-only` 核对）；scratchcard 现有单测仍全绿
- [x] 4.4 `npx openspec validate async-draw-frontend-shared-layer --strict` 通过
