import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

import DrawStatusBody from '../DrawStatusBody';

// Product-agnostic readout shared by scratchcard DrawProgress + lottery TicketActions.
// The message is resolved by the caller via getBody; labels are passed in. No i18n here.
const getBody = (status, elapsed) => (status === 'settling' ? 'Finalizing…' : `Waiting — ${elapsed} elapsed`);
const labels = { seq: 'seq', qty: 'qty', requestTx: 'request tx' };
const txExplorer = (h) => `https://explorer.test/tx/${h}`;

describe('DrawStatusBody', () => {
    it('requested: seq/qty meta, message via getBody, and a request-tx link', () => {
        render(
            <DrawStatusBody
                status="requested" seq="10842" quantity={3}
                requestedAt={0} txHash="0xabc"
                getBody={getBody} labels={labels} txExplorer={txExplorer}
            />,
        );
        expect(screen.getByText(/seq #10842/)).toBeInTheDocument();
        expect(screen.getByText(/qty 3/)).toBeInTheDocument();
        expect(screen.getByText(/Waiting — .* elapsed/)).toBeInTheDocument();
        const link = screen.getByRole('link', { name: /request tx/i });
        expect(link).toHaveAttribute('href', 'https://explorer.test/tx/0xabc');
    });

    it('settling: shows the finalizing message and NO request-tx link (requested-only)', () => {
        render(
            <DrawStatusBody
                status="settling" seq="7" requestedAt={0} txHash="0xabc"
                getBody={getBody} labels={labels} txExplorer={txExplorer}
            />,
        );
        expect(screen.getByText('Finalizing…')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /request tx/i })).toBeNull();
    });

    it('hides the meta line when seq is absent, and qty when quantity is absent', () => {
        const { rerender } = render(
            <DrawStatusBody status="requested" getBody={getBody} labels={labels} />,
        );
        expect(screen.queryByText(/seq #/)).toBeNull();

        rerender(<DrawStatusBody status="requested" seq="5" getBody={getBody} labels={labels} />);
        expect(screen.getByText(/seq #5/)).toBeInTheDocument();
        expect(screen.queryByText(/qty/)).toBeNull();
    });
});
