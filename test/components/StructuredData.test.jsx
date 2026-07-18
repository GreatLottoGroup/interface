import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import StructuredData from '@/components/StructuredData';

describe('StructuredData', () => {
    it('renders a JSON-LD script with Organization + WebSite graph', () => {
        const { container } = render(<StructuredData />);
        const el = container.querySelector('script[type="application/ld+json"]');
        expect(el).toBeTruthy();
        const data = JSON.parse(el.textContent);
        const types = (data['@graph'] || []).map((n) => n['@type']);
        expect(types).toContain('Organization');
        expect(types).toContain('WebSite');
    });
});
