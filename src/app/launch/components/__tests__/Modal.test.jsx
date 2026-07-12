import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import Modal from '../Modal';

describe('Modal', () => {
    it('renders children in a dialog portal when open', () => {
        render(<Modal open onClose={() => {}}><div data-testid="body">hi</div></Modal>);
        const dialog = screen.getByTestId('modal');
        expect(dialog).toHaveAttribute('role', 'dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(screen.getByTestId('body')).toBeInTheDocument();
    });

    it('renders nothing when closed', () => {
        render(<Modal open={false} onClose={() => {}}><div data-testid="body">hi</div></Modal>);
        expect(screen.queryByTestId('modal')).toBeNull();
        expect(screen.queryByTestId('body')).toBeNull();
    });

    it('closes on backdrop click', () => {
        const onClose = vi.fn();
        render(<Modal open onClose={onClose}><div>hi</div></Modal>);
        fireEvent.click(screen.getByTestId('modal-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on Escape', () => {
        const onClose = vi.fn();
        render(<Modal open onClose={onClose}><div>hi</div></Modal>);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('locks body scroll while open and restores + removes Esc listener on unmount', () => {
        const onClose = vi.fn();
        const { unmount } = render(<Modal open onClose={onClose}><div>hi</div></Modal>);
        expect(document.body.style.overflow).toBe('hidden');
        unmount();
        expect(document.body.style.overflow).toBe(''); // restored
        fireEvent.keyDown(window, { key: 'Escape' }); // listener gone → no call
        expect(onClose).not.toHaveBeenCalled();
    });

    it('closable={false}: backdrop click and Escape do NOT close', () => {
        const onClose = vi.fn();
        render(<Modal open closable={false} onClose={onClose}><div>hi</div></Modal>);
        fireEvent.click(screen.getByTestId('modal-backdrop'));
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();
    });
});
