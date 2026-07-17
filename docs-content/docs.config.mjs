// docs.config.mjs
//
// Single source of truth for the /docs section — a two-level navigation
// (group → items). Consumed by scripts/gen-docs.mjs (build-time md→html) and,
// through the generated src/app/docs/_generated/content.js, by the /docs route.
//
// Item kinds:
//   'topic'    — user/investor/channel guide; body authored at docs-content/{zh,en}/<slug>.md
//   'contract' — contract interface reference; body generated at docs-content/contracts/<source>.md
//                (English only — Solidity NatSpec is English — shown under both locales)
//   'links'    — link-list page (no md body); renders `links[]` locale-aware
//
// Titles/labels carry {zh, en}. Locale resolution: any 'zh-*' UI locale → zh,
// everything else → en (matches the ZH/EN whitepaper sources).

const GH = 'https://github.com/GreatLottoGroup';

/** Ordered two-level navigation. */
export const groups = [
    {
        group: 'user-guide',
        title: { zh: '用户介绍', en: 'User Guide' },
        items: [
            { slug: 'lottery',        kind: 'topic', title: { zh: '彩票介绍',   en: 'Lottery' } },
            { slug: 'scratchcard',    kind: 'topic', title: { zh: '刮刮卡介绍', en: 'Scratch Cards' } },
            { slug: 'draw-mechanism', kind: 'topic', title: { zh: '开奖机制',   en: 'Draws & Randomness' } },
            { slug: 'glc',            kind: 'topic', title: { zh: 'GreatLottoCoin介绍',    en: 'GreatLottoCoin' } },
        ],
    },
    {
        group: 'partnership',
        title: { zh: '合作机制', en: 'Partnership' },
        items: [
            { slug: 'lottery-position',  kind: 'topic', title: { zh: '彩票仓位机制', en: 'Lottery Investment' } },
            { slug: 'scratchcard-issue', kind: 'topic', title: { zh: '刮刮卡发行',   en: 'Issuing Scratch Cards' } },
            { slug: 'channel',           kind: 'topic', title: { zh: '渠道机制',     en: 'Sales Channels' } },
        ],
    },
    {
        group: 'contracts',
        title: { zh: '合约接口', en: 'Contracts' },
        // Third nav level: contracts are grouped by product so the contract
        // names can stay short (no "Lottery · " prefix).
        sections: [
            {
                key: 'lottery',
                title: { zh: '彩票', en: 'Lottery' },
                items: [
                    { slug: 'contract-lottery',            kind: 'contract', source: 'lottery',            title: { zh: 'GreatLotto（入口）',        en: 'GreatLotto' } },
                    { slug: 'contract-lottery-nft',        kind: 'contract', source: 'lottery-nft',        title: { zh: 'GreatLottoNFT（票据）',     en: 'GreatLottoNFT' } },
                    { slug: 'contract-lottery-prizepool',  kind: 'contract', source: 'lottery-prizepool',  title: { zh: 'PrizePool（奖池）',         en: 'PrizePool' } },
                    { slug: 'contract-lottery-investment', kind: 'contract', source: 'lottery-investment', title: { zh: 'InvestmentPosition（仓位）', en: 'InvestmentPosition' } },
                ],
            },
            {
                key: 'scratchcard',
                title: { zh: '刮刮卡', en: 'Scratch Card' },
                items: [
                    { slug: 'contract-scratchcard',           kind: 'contract', source: 'scratchcard',           title: { zh: 'ScratchCard（入口）',    en: 'ScratchCard' } },
                    { slug: 'contract-scratchcard-nft',       kind: 'contract', source: 'scratchcard-nft',       title: { zh: 'ScratchCardNFT（卡/票）', en: 'ScratchCardNFT' } },
                    { slug: 'contract-scratchcard-prizepool', kind: 'contract', source: 'scratchcard-prizepool', title: { zh: 'PrizePool（奖池）',       en: 'PrizePool' } },
                ],
            },
            {
                key: 'common',
                title: { zh: '公共', en: 'Common' },
                items: [
                    { slug: 'contract-glc',          kind: 'contract', source: 'glc',          title: { zh: 'GreatLottoCoin (GLC)', en: 'GreatLottoCoin' } },
                    { slug: 'contract-saleschannel', kind: 'contract', source: 'saleschannel', title: { zh: 'SalesChannel（渠道）',  en: 'SalesChannel' } },
                    { slug: 'contract-salesvault',   kind: 'contract', source: 'salesvault',   title: { zh: 'SalesVault（金库）',    en: 'SalesVault' } },
                ],
            },
        ],
        // Flat item(s) rendered after the sections.
        items: [
            { slug: 'contract-architecture', kind: 'topic', title: { zh: '合约依赖关系', en: 'Architecture & Dependencies' } },
            {
                slug: 'whitepaper',
                kind: 'links',
                title: { zh: '白皮书', en: 'Whitepapers' },
                links: [
                    { label: { zh: '彩票白皮书 (Great Lotto)', en: 'Great Lotto Whitepaper' },
                      urlZh: `${GH}/GreatLottoCore/blob/main/WhitePaper_ZH.md`, urlEn: `${GH}/GreatLottoCore/blob/main/WhitePaper_EN.md` },
                    { label: { zh: '刮刮卡白皮书 (Scratch Card)', en: 'Scratch Card Whitepaper' },
                      urlZh: `${GH}/ScratchCard/blob/main/WhitePaper_ZH.md`, urlEn: `${GH}/ScratchCard/blob/main/WhitePaper_EN.md` },
                    { label: { zh: '基础设施白皮书 (Infrastructure)', en: 'Infrastructure Whitepaper' },
                      urlZh: `${GH}/infrastructure/blob/main/WhitePaper_ZH.md`, urlEn: `${GH}/infrastructure/blob/main/WhitePaper_EN.md` },
                ],
            },
        ],
    },
];

/** All leaf items of a group, whether nested in `sections` or flat `items`. */
export function groupLeaves(group) {
    const fromSections = (group.sections ?? []).flatMap((s) => s.items ?? []);
    return [...fromSections, ...(group.items ?? [])];
}

/** Flat list of every slug (build order = nav order). */
export const allSlugs = groups.flatMap(groupLeaves).map((it) => it.slug);

export default { groups, allSlugs };
