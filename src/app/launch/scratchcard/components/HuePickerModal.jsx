'use client';

// Custom color picker popup: a hue ring + a live card-face preview so the issuer sees the
// exact color effect while dragging. Composes the shared <Modal> (bare shell → we own the
// header/close) with <HueWheel> and <CardFacePreview>.

import { X } from 'lucide-react';

import Modal from '@/launch/components/Modal';
import { Button } from '@/components/ui/button';
import HueWheel from '@/launch/scratchcard/components/HueWheel';
import CardFacePreview from '@/launch/scratchcard/components/CardFacePreview';

export default function HuePickerModal({
    open,
    onClose,
    hue,
    onChange,
    previewProps = {},
    title = 'Custom color',
    doneLabel = 'Done',
    wheelAriaLabel = 'Hue color wheel',
}) {
    return (
        <Modal
            open={open}
            onClose={onClose}
            ariaLabel={title}
            testId="hue-picker-modal"
            panelClassName="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg border border-border-subtle bg-bg-base p-5 shadow-2xl"
        >
            <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-fg">{title}</h3>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-fg-muted hover:text-fg hover:bg-bg-overlay"
                >
                    <X size={18} />
                </button>
            </div>

            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start sm:justify-center">
                <div className="w-full max-w-55 shrink-0">
                    <HueWheel hue={hue} onChange={onChange} ariaLabel={wheelAriaLabel} />
                </div>
                <div className="w-full max-w-50 shrink-0">
                    {/* zoomable=false: inside a Modal, a lightbox would let one Escape close both layers */}
                    <CardFacePreview hue={hue} {...previewProps} alt={title} zoomable={false} />
                </div>
            </div>

            <div className="mt-5 flex justify-end">
                <Button type="button" onClick={onClose}>{doneLabel}</Button>
            </div>
        </Modal>
    );
}
