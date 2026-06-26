# scratchcard-onchain-svg Specification

## Purpose
TBD - created by archiving change frontend-contract-sync-2026q2. Update Purpose after archive.
## Requirements
### Requirement: 刮刮卡卡面读链上 tokenURI SVG

前端 SHALL 把刮刮卡卡面/列表渲染改为读 `ScratchCardNFT.tokenURI(tokenId)`，解 base64 JSON 取 `image`（SVG data URI）渲染，与彩票 `getNftSVG` 解码范式一致。列表场景多 token 读取 SHALL 用 `chunkedAll` 控并发。

#### Scenario: 渲染单卡
- **WHEN** 卡面组件接收到 tokenId
- **THEN** 前端调 `tokenURI(tokenId)`、解码取 image SVG，以 `<img src=dataUri>` 渲染

#### Scenario: 列表批量渲染控并发
- **WHEN** 列表页需渲染 N 张卡面
- **THEN** 前端用 `chunkedAll(ids, 20, getNftSVG)` 限制并发读取

