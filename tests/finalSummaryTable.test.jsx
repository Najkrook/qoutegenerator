import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { FinalSummaryTable } from '../src/components/features/FinalSummaryTable';
import { QuoteContext } from '../src/store/QuoteContext';
import { createInitialQuoteState } from '../src/store/quoteStateSchema';
import { catalogData } from '../src/data/catalog';
import { computeQuoteTotals } from '../src/services/calculationEngine';
import { prepareQuote } from '../src/services/quotePreparation';

function renderSummary(stateOverrides = {}) {
    const state = {
        ...createInitialQuoteState(),
        selectedLines: ['ClickitUp', 'ClickitUpFixed'],
        builderItems: [],
        gridSelections: {
            ClickitUp: {
                items: {
                    'ClickitUp Sektion|1000': { qty: 1, discountPct: 10 }
                },
                addons: {
                    frakt_glas: { qty: 1, discountPct: 10 }
                },
                customAddonsByCategory: {}
            },
            ClickitUpFixed: {
                items: {
                    'ClickitUp Dörr|1000': { qty: 1, discountPct: 10 }
                },
                addons: {},
                customAddonsByCategory: {}
            }
        },
        globalDiscountPct: 10,
        includesVat: true,
        ...stateOverrides
    };

    const preparedQuote = prepareQuote({
        state,
        totals: computeQuoteTotals({ state, catalogData }),
        fallbackDate: '2026-08-12',
        audience: { isRetailer: false }
    });

    return renderToStaticMarkup(
        <QuoteContext.Provider value={{ state, dispatch: vi.fn() }}>
            <FinalSummaryTable preparedQuote={preparedQuote} />
        </QuoteContext.Provider>
    );
}

describe('FinalSummaryTable localization', () => {
    it('renders English customer-facing headings, totals, and ClickitUp rows', () => {
        const html = renderSummary({ exportLanguage: 'en' });

        expect(html).toContain('ClickitUp section');
        expect(html).toContain('Add-on: Glass freight – special pallet');
        expect(html).toContain('CiUFixedDoor');
        expect(html).toContain('Model');
        expect(html).toContain('Size');
        expect(html).toContain('Your Price (Incl. VAT)');
        expect(html).toContain('data-label="Line total (Incl. VAT)"');
        expect(html).toContain('Recommended Price (Incl. VAT)');
        expect(html).toContain('Gross (Incl. VAT):');
        expect(html).toContain('Total Discount (Incl. VAT):');
        expect(html).toContain('VAT 25%');
        expect(html).toContain('Total amount due (Incl. VAT)');
        expect(html).toContain('Visa priser inklusive 25% moms');
    });

    it('keeps the existing Swedish summary terminology', () => {
        const html = renderSummary({ exportLanguage: 'sv' });

        expect(html).toContain('ClickitUp Sektion');
        expect(html).toContain('Tillval: Glasfrakt Specialpall');
        expect(html).toContain('ClickitUp Dörr');
        expect(html).toContain('Ert pris (Inkl. moms)');
        expect(html).toContain('data-label="Radsumma (Inkl. moms)"');
        expect(html).toContain('Brutto (inkl. moms):');
        expect(html).toContain('Totalt att betala (inkl. moms)');
    });

    it('shows a neutral zero discount and keeps the total when discount references are hidden', () => {
        const quote = {
            selectedLines: ['BaHaMa'],
            gridSelections: {},
            builderItems: [{ id: 'item', line: 'BaHaMa', model: 'Jumbrella', size: '3x3 Kvadrat', qty: 2, addons: [], discountPct: 0 }],
            globalDiscountPct: 0,
            includesVat: false
        };
        const visible = renderSummary(quote);
        const hidden = renderSummary({ ...quote, hideZeroDiscountReferencesInPdf: true });

        expect(visible).toContain('Total rabatt:');
        expect(visible).toContain('>0%</td>');
        expect(visible).toContain('>0 SEK</dd>');
        expect(hidden).not.toContain('Total rabatt:');
        expect(hidden).not.toContain('data-label="Rabatt %"');
        expect(hidden).toContain('Totalt exkl. moms');
        const total = /Totalt exkl\. moms<\/dt><dd>([\d\s]+ SEK)<\/dd>/;
        expect(visible).toMatch(total);
        expect(hidden.match(total)?.[1]).toBe(visible.match(total)[1]);
    });
});
