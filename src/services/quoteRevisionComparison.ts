import type { QuoteCommercialSnapshotProductRow as Product, QuoteRevision } from '../types/contracts';

export interface ProductChange {
    before?: Product;
    after?: Product;
}

function sameProduct(a: Product, b: Product) {
    return a.line === b.line && a.model === b.model && a.size === b.size
        && a.isAddon === b.isAddon && a.isCustom === b.isCustom;
}

function samePricing(a: Product, b: Product) {
    return a.unitPrice === b.unitPrice && a.discountPct === b.discountPct
        && a.priceUponRequest === b.priceUponRequest;
}

export function compareProducts(previous: Product[], current: Product[]): ProductChange[] {
    const remaining = [...current];
    const changes: ProductChange[] = [];
    const unmatched = previous.filter(before => {
        const index = remaining.findIndex(after => sameProduct(before, after) && samePricing(before, after)
            && before.qty === after.qty && before.net === after.net && before.discountSek === after.discountSek);
        if (index < 0) return true;
        remaining.splice(index, 1);
        return false;
    });

    for (const before of unmatched) {
        const matches = (after: Product) => sameProduct(before, after);
        let index = remaining.findIndex(after => matches(after) && samePricing(before, after));
        if (index < 0) index = remaining.findIndex(matches);
        changes.push({ before, after: index < 0 ? undefined : remaining.splice(index, 1)[0] });
    }
    return changes.concat(remaining.map(after => ({ after })));
}

export function savedAmounts(revision: QuoteRevision) {
    const totals = revision.commercialSnapshot?.productTotals ?? revision.summary;
    const amount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
    return {
        total: amount(totals?.finalTotalSek),
        discount: amount(totals?.totalDiscountSek)
    };
}

export function priceChange(before: number | null, after: number | null) {
    if (before === null || after === null) return null;
    const difference = after - before;
    return { difference, percent: before === 0 ? null : difference / Math.abs(before) * 100 };
}
