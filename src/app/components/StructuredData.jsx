// JSON-LD for reading AIs / search. Rendered inline (works in a 'use client'
// tree under static export; JSON-LD is valid anywhere in the document).
import { siteUrl } from '@/lib/siteUrl';

export default function StructuredData() {
    const origin = siteUrl() || 'https://greatlotto.eth.limo';
    const graph = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Organization',
                name: 'GreatLotto Protocol',
                url: origin,
                description:
                    'Trust-minimised on-chain lottery and scratchcard protocol on Base, Arbitrum, Optimism and Unichain, with verifiable Pyth Entropy V2 draws.',
            },
            {
                '@type': 'WebSite',
                name: 'GreatLotto Protocol',
                url: origin,
            },
        ],
    };
    return (
        <script
            type="application/ld+json"
            // eslint-disable-next-line react/no-danger -- static, build-determined JSON-LD
            // Escape "<" so a "</script>" in any string can't break out (defense-in-depth).
            dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
        />
    );
}
