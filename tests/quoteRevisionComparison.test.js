import { describe, expect, it } from 'vitest';
import { compareProducts, priceChange, savedAmounts } from '../src/services/quoteRevisionComparison';

const row = { line: 'BaHaMa', model: 'Jumbrella', size: '3x3', qty: 1, unitPrice: 100, discountPct: 0, discountSek: 0, net: 100 };

describe('saved quote comparison', () => {
    it('matches duplicate products before attributing changes and ignores ordering', () => {
        const pair = { ...row, qty: 2, net: 200 };
        const changed = { ...row, qty: 3, unitPrice: 200, discountPct: 10, discountSek: 60, net: 540 };
        expect(compareProducts([row, pair], [pair, changed])).toEqual([{ before: row, after: changed }]);
        expect(compareProducts([row, pair], [pair, row])).toEqual([]);
    });

    it('separates sizes and product lines and detects a change to price on request', () => {
        const larger = { ...row, size: '4x4' };
        const other = { ...row, line: 'Övrigt' };
        const request = { ...row, priceUponRequest: true };
        expect(compareProducts([row, larger], [other, request])).toEqual([
            { before: row, after: request }, { before: larger }, { after: other }
        ]);
    });

    it('uses the saved snapshot and falls back to legacy totals without repricing', () => {
        const summary = { finalTotalSek: 150 };
        expect(savedAmounts({ summary })).toEqual({ total: 150, discount: null });
        expect(savedAmounts({ summary, commercialSnapshot: { productTotals: { finalTotalSek: 100, totalDiscountSek: 10 } } }))
            .toEqual({ total: 100, discount: 10 });
        expect(savedAmounts({ summary: {} }).total).toBeNull();
    });

    it('handles reductions, missing amounts and zero baselines', () => {
        expect(priceChange(100, 75)).toEqual({ difference: -25, percent: -25 });
        expect(priceChange(0, 100)).toEqual({ difference: 100, percent: null });
        expect(priceChange(null, 100)).toBeNull();
    });
});
