import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import messages from '../../../../../../../messages/en.json';

// Shared mutable box + spies, hoisted so the vi.mock factories can close over them.
const H = vi.hoisted(() => ({
    box: { tab: 'drawing', watched: [], ticketCount: 0 },
    forget: vi.fn(),
    addPending: vi.fn(),
    reload: vi.fn(),
    invalidate: vi.fn().mockResolvedValue(undefined),
    draw: vi.fn(),
}));

// Stub out .js-with-JSX components (vitest import-analysis can't parse JSX in .js files)
// and heavy leaf renders — the drawnKey/auto-switch logic under test needs neither.
vi.mock('@/launch/components/card', () => ({ default: ({ children }) => <div data-testid="card">{children}</div> }));
vi.mock('@/launch/scratchcard/components/PendingDrawList', () => ({ default: () => <div data-testid="pending-list" /> }));
vi.mock('@/launch/scratchcard/components/CardSvgImage', () => ({ default: () => <div data-testid="card-svg" /> }));
vi.mock('@/launch/components/NftSvgImage', () => ({ default: () => <div data-testid="nft-svg" /> }));

vi.mock('wagmi', () => ({
    useAccount: () => ({ address: '0xabc0000000000000000000000000000000000001', isConnected: true }),
    useChainId: () => 31337,
    useConfig: () => ({ state: { chainId: 31337 } }),
    // AssetAddress (rendered in the CardHub header) reads useWatchAsset for its ERC-20 add-to-wallet path.
    useWatchAsset: () => ({ watchAssetAsync: vi.fn() }),
}));

vi.mock('@/launch/hooks/address', () => ({
    default: () => ({
        ScratchCardContractAddress: '0xSC',
        ScratchCardPrizePoolContractAddress: '0xPP',
        entropyAddress: '0xEN',
        entropyProvider: '0xPR',
        getTokenName: () => 'GLC',
        getTokenDecimals: () => 18,
    }),
}));

vi.mock('@/launch/hooks/contracts/ScratchCard', () => ({
    default: () => ({
        getCardOverview: vi.fn(),
        draw: H.draw,
        invalidateContractReads: H.invalidate,
        isLoading: false, isPending: false,
    }),
    CardStatusFilter: { All: 0, Active: 1, Paused: 2, Stopped: 3 },
}));

vi.mock('@/launch/hooks/contracts/ScratchCardNFT', () => ({
    default: () => ({
        balanceOfCards: vi.fn().mockResolvedValue(0n),           // waiting empty → no DrawGate rendered
        tokenOfOwnerByIndexOfCards: vi.fn(),
        balanceOf: vi.fn().mockResolvedValue(0n),
        balanceOfTickets: vi.fn(async () => BigInt(H.box.ticketCount)),
        tokenOfOwnerByIndexOfTickets: vi.fn(async (_o, i) => BigInt(i)),
        getTicket: vi.fn(async (id) => ({ tokenId: id, bonus: 0n, card: { payToken: '0x0' } })),
        getNftSVG: vi.fn(async () => null),
    }),
}));

vi.mock('@/launch/hooks/contracts/ScratchCardPrizePool', () => ({
    default: () => ({ pendingPayoutOf: vi.fn().mockResolvedValue(0n), claimPayout: vi.fn() }),
}));

vi.mock('@/launch/scratchcard/hooks/useDrawWatcher', () => ({
    __esModule: true,
    STORAGE_PREFIX: 'scratchcard:pending:',
    default: () => ({
        watched: H.box.watched,
        entries: H.box.watched,
        statuses: {},
        timeoutS: 3600,
        reload: H.reload,
        addPending: H.addPending,
        forget: H.forget,
        entropyAddress: '0xEN',
        entropyProvider: '0xPR',
    }),
}));

vi.mock('@/launch/hooks/useDrawActions', () => ({
    default: () => ({ reveal: vi.fn(), retry: vi.fn() }),
}));

vi.mock('@/launch/scratchcard/hooks/useEntropyFee', () => ({
    default: () => ({ fee: 0n, withBuffer: 0n, loading: false, error: null, refresh: vi.fn() }),
}));

vi.mock('next/navigation', () => ({
    useSearchParams: () => ({ get: (k) => (k === 'tab' ? H.box.tab : null) }),
}));

import CardHub from '../CardHub';

function renderHub() {
    return render(
        <NextIntlClientProvider locale="en" messages={messages}>
            <CardHub />
        </NextIntlClientProvider>,
    );
}

const drawingTab = () => screen.getByTestId('card-filter-drawing');
const drawnTab = () => screen.getByTestId('card-filter-drawn');

beforeEach(() => {
    H.box.tab = 'drawing';
    H.box.watched = [];
    H.box.ticketCount = 0;
    H.forget.mockClear();
    H.invalidate.mockClear();
});

describe('CardHub drawnKey auto-refresh (F6/F10/F11)', () => {
    it('lone seq settles + ticket count grows → invalidate, forget the seq, auto-switch to drawn', async () => {
        H.box.watched = [{ seq: '1', status: 'requested', tokenId: '7' }];
        const { rerender } = renderHub();
        // starts on drawing tab, no settle yet
        await waitFor(() => expect(drawingTab()).toHaveAttribute('aria-selected', 'true'));
        expect(H.forget).not.toHaveBeenCalled();

        // Pyth callback: seq flips to drawn AND a ticket was minted (count 0 → 1).
        H.box.watched = [{ seq: '1', status: 'drawn', tokenId: '7' }];
        H.box.ticketCount = 1;
        rerender(
            <NextIntlClientProvider locale="en" messages={messages}><CardHub /></NextIntlClientProvider>,
        );

        await waitFor(() => expect(H.invalidate).toHaveBeenCalled());
        await waitFor(() => expect(H.forget).toHaveBeenCalledWith('1'));
        await waitFor(() => expect(drawnTab()).toHaveAttribute('aria-selected', 'true'));
    });

    it('seq flips to drawn but ticket count did NOT grow (stale read) → does NOT forget, stays on drawing', async () => {
        H.box.watched = [{ seq: '2', status: 'requested', tokenId: '8' }];
        const { rerender } = renderHub();
        await waitFor(() => expect(drawingTab()).toHaveAttribute('aria-selected', 'true'));

        // settle but ticketCount stays 0 (transient/stale) → growth gate must hold the seq.
        H.box.watched = [{ seq: '2', status: 'drawn', tokenId: '8' }];
        H.box.ticketCount = 0;
        rerender(
            <NextIntlClientProvider locale="en" messages={messages}><CardHub /></NextIntlClientProvider>,
        );

        await waitFor(() => expect(H.invalidate).toHaveBeenCalled());
        // give the async effect time to (wrongly) forget
        await new Promise((r) => setTimeout(r, 30));
        expect(H.forget).not.toHaveBeenCalled();
        expect(drawingTab()).toHaveAttribute('aria-selected', 'true');
    });

    it('one of two in-flight settles → forgets that seq but does NOT steal focus (last-in-flight gate)', async () => {
        H.box.watched = [
            { seq: '1', status: 'requested', tokenId: '7' },
            { seq: '2', status: 'requested', tokenId: '8' },
        ];
        const { rerender } = renderHub();
        await waitFor(() => expect(drawingTab()).toHaveAttribute('aria-selected', 'true'));

        // seq 1 settles (count grows), seq 2 still in flight.
        H.box.watched = [
            { seq: '1', status: 'drawn', tokenId: '7' },
            { seq: '2', status: 'requested', tokenId: '8' },
        ];
        H.box.ticketCount = 1;
        rerender(
            <NextIntlClientProvider locale="en" messages={messages}><CardHub /></NextIntlClientProvider>,
        );

        await waitFor(() => expect(H.forget).toHaveBeenCalledWith('1'));
        // sibling seq 2 still pending → must NOT auto-switch away from drawing
        await new Promise((r) => setTimeout(r, 30));
        expect(drawingTab()).toHaveAttribute('aria-selected', 'true');
    });
});
