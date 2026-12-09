import { describe, expect, it } from 'vitest';
import { catalogData } from '../src/data/catalog';
import { buildPdfTableData, buildPreparedExcelSheetData } from '../src/services/exportDataBuilders';
import { computeQuoteTotals } from '../src/services/calculationEngine';
import { prepareQuote } from '../src/services/quotePreparation';
import { hydrateQuoteState } from '../src/store/quoteStateSchema';
import { quoteReducer } from '../src/store/QuoteContext';

const xdi = { id: 'one', line: 'Fiesta', model: 'XDI 16 G20-20', size: 'Standard' };
const totalsFor = state => computeQuoteTotals({ state, catalogData });
const configure = (state, items) => quoteReducer(state, { type: 'SET_BUILDER_ITEMS', payload: items });

describe('heater quotes', () => {
    it('reopens Fiesta quotes and offers the 7 kW model for 365 SEK less', () => {
        for (const [model, price] of [['FIESTA Biogasstolpe 12 kW', 19815], ['FIESTA Biogasstolpe 7 kW', 19450], ['Vent-Twist', 20886]]) {
            const state = hydrateQuoteState({ selectedLines: ['Fiesta'], builderItems: [{ line: 'Fiesta', model, size: 'Slim' }] });
            expect(totalsFor(state).totals).toHaveLength(1);
            expect(totalsFor(state).finalTotalSek).toBe(price);
        }
    });

    it('keeps one freight row when XDI heaters share a delivery or its original product is removed', () => {
        const state = hydrateQuoteState({ builderItems: [xdi, { ...xdi, id: 'two' }] });
        expect(totalsFor(state).finalTotalSek).toBe(55536);
        state.builderItems[0].addons[0].qty = 2;
        expect(totalsFor(state).finalTotalSek).toBe(57786);
        const remaining = configure(state, [state.builderItems[1]]);
        expect(totalsFor(remaining).finalTotalSek).toBe(26643 + 4500);
        const empty = configure(remaining, []);
        expect(totalsFor(empty).totals).toEqual([]);
        expect(totalsFor(configure(empty, [{ ...state.builderItems[1], addons: [] }])).finalTotalSek).toBe(26643 + 2250);
    });

    it.each([
        ['sv', 'Nettofrakt XDI Frankrike–Sverige', 'Tillval: Färgval XDI svart'],
        ['en', 'XDI freight from France to Sweden', 'Add-on: Black finish for XDI']
    ])('round-trips the saved configuration and exports freight and black finish in %s', (exportLanguage, freight, finish) => {
        const state = hydrateQuoteState({
            customerInfo: { date: '2026-12-09' }, selectedLines: ['Fiesta'], exportLanguage, includesVat: false,
            builderItems: [{ ...xdi, addons: [{ id: 'xdi_black', qty: 1 }] }]
        });
        const totals = totalsFor(state);
        expect(totals.finalTotalSek).toBe(32715);
        const prepared = prepareQuote({ state, totals, audience: { isRetailer: false } });
        expect(totalsFor(hydrateQuoteState(prepared.persistenceSnapshot))).toEqual(totals);
        const pdf = buildPdfTableData(prepared.commercial.productRows, String, { exportLanguage });
        const excel = buildPreparedExcelSheetData(prepared);
        for (const [label, price] of [[freight, 2250], [finish, 3822]]) {
            expect(pdf.find(row => row[0] === label)?.slice(2, 5)).toEqual([`${price} SEK`, '1', `${price} SEK`]);
            expect(excel.find(row => row[0] === label)?.slice(2, 5)).toEqual([price, 1, price]);
        }
    });
});
