## ADDED Requirements

### Requirement: 刮刮卡卡面读链上 tokenURI SVG

前端 SHALL 把刮刮卡卡面/列表渲染改为读 `ScratchCardNFT.tokenURI(tokenId)`，解 base64 JSON 取 `image`（SVG data URI）渲染，与彩票 `getNftSVG` 解码范式一致。列表场景多 token 读取 SHALL 用 `chunkedAll` 控并发。

#### Scenario: 渲染单卡
- **WHEN** 卡面组件接收到 tokenId
- **THEN** 前端调 `tokenURI(tokenId)`、解码取 image SVG，以 `<img src=dataUri>` 渲染

#### Scenario: 列表批量渲染控并发
- **WHEN** 列表页需渲染 N 张卡面
- **THEN** 前端用 `chunkedAll(ids, 20, getNftSVG)` 限制并发读取

## REMOVED Requirements

### Requirement: 前端客户端手生成卡面（仅限已铸卡）
**Reason**: 刮刮卡 NFT 已有专门链上 SVG 合约，**已铸卡**的链上渲染与钱包/二级市场一致。
**Migration**: 5 个**已铸卡**消费方（explore / card / mine / manage / manage-detail）改用链上 SVG 展示组件（`CardSvgImage`）。
**⚠️ 保留例外（实现期细化）**：发行页 `issue/page.js` 的**未铸卡草稿预览**（`cardDraft`）仍用客户端 `CardArtwork`/`cardArt.js` —— 草稿尚未铸造、无 tokenId、故无 `tokenURI`，链上 SVG 对草稿**不可能**。因此 `CardArtwork.jsx` / `lib/cardArt.js` / `cardArt.test.js` **保留不删**，仅供发行草稿预览。客户端手生成卡面**仅对已铸卡移除**，草稿路径保留。
