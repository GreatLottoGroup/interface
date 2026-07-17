# Sales Channels

This page is for **channel partners**: how to register a channel, how to promote, how earnings work, and how to withdraw them.

The channel mechanism lets anyone become a distribution channel: share a link carrying your channel identifier, and any lottery ticket / scratch card sold through you earns you a share of the sale.

## 1. Overview

- Anyone can **self-register** a sales channel on-chain and receive an auto-incrementing **channel id** (`chnId`, starting at 1).
- One address registers at most one channel; the name can be changed anytime.
- Channel id `0` is the "no channel" sentinel.
- Channel bookkeeping lives in the infrastructure contract **SalesChannel**, which is both a **channel registry** and a **revenue-escrow ledger**.

## 2. Register & rename

- Register: `registerChannel(name, deadline)` — one channel per address; re-registering reverts.
- Rename: `changeChannelName(name, deadline)` — only you can rename your own channel; renaming from an unregistered address reverts.
- Both entries carry a deadline for time-bound protection.

## 3. How to promote

Carry your channel id in the sales link; purchases completed through it are credited to your channel:

- Pass it as the web parameter `?chn=<your channel id>`, or in the buy params `BuyParam.channelId` (for the lottery, issuing = buying, so its `IssueParam.channelId` also carries a channel; scratch-card issuance is a prepaid funding step and carries no channel).
- You can also **build your own sales site / front end** with the channel id baked in.

## 4. Earnings

- For every sale made through your channel, **5%** is credited to your channel id.
- Shares settle in **GLC** (see [GLC](/docs/glc)).
- If a purchase carries no channel id (`channelId == 0`), that 5% merges into platform sales profit (into the SalesVault) and produces no channel share.
- The **5%** channel rate is **hard-coded at deployment with no runtime switch** — a deliberate design to strengthen channel partners' trust in the payout (operators cannot lower or disable it).

## 5. How to withdraw (pull payment)

Shares use a **pull** model: once credited, they are your on-chain claim that operators cannot divert or delay:

- Call **`withdraw()`** to transfer your currently withdrawable amount (`cumulative accrued − cumulative withdrawn`) to **yourself** (no arbitrary recipient — eliminating that authorization surface).
- You receive GLC, which you can convert back to a stablecoin via `GLC.withdraw()`.

### Ledger views

| View | Meaning |
|---|---|
| `pendingOf(chnId)` | Currently withdrawable (accrued − withdrawn) |
| `accruedOf(chnId)` | Cumulative accrued (incl. withdrawn) |
| `withdrawnOf(chnId)` | Cumulative withdrawn |
| `getChannelByAddr(addr)` / `getChannelById(chnId)` | Channel lookup, both directions |
| `getChannelsPaged(startId, count)` | Paginate by ascending id (page cap 20) |

## 6. Security & trust

- **Solvency guarantee**: the contract's GLC balance is always ≥ the sum of all channels' pending amounts (`balance ≥ total accrued − total withdrawn`); any channel can withdraw its full pending at any time without a run failure.
- **No fund backdoor**: SalesChannel has no pause, no fund sweep, and no admin path to divert a channel's balance — once credited, a share is the channel's claim.
- The crediting entry `creditChannel` is granted only to audited business contracts (PARTNER), never to individual accounts (EOAs).
