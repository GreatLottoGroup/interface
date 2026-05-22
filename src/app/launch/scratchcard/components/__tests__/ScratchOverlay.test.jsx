import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

import ScratchOverlay from '../ScratchOverlay'

/**
 * Canvas in jsdom: `getContext('2d')` is declared as a function but throws
 * "Not implemented" when called. ScratchOverlay's `paintFoil` wraps the call
 * in try/catch and treats the throw as "canvas unsupported", flipping
 * `canvasSupported=false` and rendering the fallback FoilCover.
 *
 * These tests verify:
 *   - children stay hidden until reveal (no DOM leak before scratching)
 *   - the fallback button + keyboard sr-only button trigger onReveal exactly once
 *   - disabled prop blocks reveal
 *
 * Pointer-trail erase + getImageData behaviour is exercised manually in the
 * browser; jsdom has no canvas pixel buffer.
 */

describe('ScratchOverlay', () => {
    beforeEach(() => {
        vi.restoreAllMocks()
    })

    it('renders children but visually hides them before reveal', () => {
        render(
            <ScratchOverlay onReveal={() => {}}>
                <span>SECRET-PRIZE-123</span>
            </ScratchOverlay>,
        )
        const child = screen.getByText('SECRET-PRIZE-123')
        const wrapper = child.parentElement
        expect(wrapper).toHaveAttribute('aria-hidden', 'true')
        expect(wrapper).toHaveStyle({ opacity: '0', 'pointer-events': 'none' })
    })

    it('reveals children + fires onReveal exactly once via fallback cover click', () => {
        const onReveal = vi.fn()
        render(
            <ScratchOverlay onReveal={onReveal} label="Reveal prize">
                <span>SECRET</span>
            </ScratchOverlay>,
        )

        // jsdom getContext throws "Not implemented" → ScratchOverlay catches it
        // and falls back to the FoilCover button.
        const buttons = screen.getAllByRole('button', { name: /reveal prize/i })
        // Click the visible cover (first match)
        fireEvent.click(buttons[0])

        const child = screen.getByText('SECRET')
        const wrapper = child.parentElement
        expect(wrapper).toHaveAttribute('aria-hidden', 'false')
        expect(onReveal).toHaveBeenCalledTimes(1)

        // Idempotent: pressing again must NOT fire onReveal twice (cover gone)
        fireEvent.click(buttons[0])
        expect(onReveal).toHaveBeenCalledTimes(1)
    })

    it('disabled prop blocks reveal', () => {
        const onReveal = vi.fn()
        render(
            <ScratchOverlay onReveal={onReveal} disabled label="Reveal">
                <span>SECRET</span>
            </ScratchOverlay>,
        )
        const buttons = screen.getAllByRole('button', { name: /reveal/i })
        fireEvent.click(buttons[0])
        expect(onReveal).not.toHaveBeenCalled()
    })

    it('uses canvas path when getContext is supported, exposing role=img', () => {
        // Patch jsdom canvas to return a stub 2d context, forcing the canvas path.
        const stubCtx = {
            scale: vi.fn(),
            setTransform: vi.fn(),
            createLinearGradient: () => ({ addColorStop: vi.fn() }),
            fillRect: vi.fn(),
            arc: vi.fn(),
            beginPath: vi.fn(),
            fill: vi.fn(),
            stroke: vi.fn(),
            moveTo: vi.fn(),
            lineTo: vi.fn(),
            getImageData: () => ({ data: new Uint8ClampedArray(0) }),
            set globalCompositeOperation(_v) {},
            set fillStyle(_v) {},
            set strokeStyle(_v) {},
            set lineWidth(_v) {},
            set lineCap(_v) {},
        }
        const original = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = vi.fn(() => stubCtx)
        try {
            render(
                <ScratchOverlay onReveal={() => {}} label="Reveal prize">
                    <span>SECRET</span>
                </ScratchOverlay>,
            )
            // role=img canvas surface present
            expect(screen.getByRole('img', { name: /reveal prize/i })).toBeInTheDocument()
        } finally {
            HTMLCanvasElement.prototype.getContext = original
        }
    })
})
