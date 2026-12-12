// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { fireEvent, render, screen } from '@testing-library/react';
import { PricingTable, clampPricingRowDiscount } from '../src/components/features/PricingTable';
import { QuoteContext } from '../src/store/QuoteContext';
import { AuthContext } from '../src/store/AuthContext';

function renderPricingTable(stateOverrides = {}, authOverrides = {}) {
    const quoteValue = {
        state: {
            builderItems: [
                {
                    id: 'builder_1',
                    line: 'BaHaMa',
                    model: 'Jumbrella',
                    size: '3x3 Kvadrat',
                    qty: 1,
                    discountPct: 0,
                    addons: [
                        { id: 'heater', qty: 1, discountPct: 0 }
                    ]
                }
            ],
            gridSelections: {},
            customCosts: [],
            globalDiscountPct: 0,
            selectedLines: ['BaHaMa'],
            exchangeRate: 12.2,
            includesVat: false,
            ...stateOverrides
        },
        dispatch: vi.fn()
    };

    const authValue = {
        user: null,
        loading: false,
        accessLevel: 'full',
        canViewEverything: true,
        canStartQuote: true,
        canAccessSketch: true,
        canAccessQuoteHistory: true,
        canExportSketchToQuote: true,
        login: vi.fn(),
        logout: vi.fn(),
        retailer: null,
        isRetailer: false,
        ...authOverrides
    };

    return renderToStaticMarkup(
        <AuthContext.Provider value={authValue}>
            <QuoteContext.Provider value={quoteValue}>
                <PricingTable />
            </QuoteContext.Provider>
        </AuthContext.Provider>
    );
}

describe('PricingTable name editing UX', () => {
    it('renders the current builder row text as the input value when no override exists', () => {
        const html = renderPricingTable();

        expect(html).toContain('value="BaHaMa Jumbrella"');
        expect(html).toContain('value="Tillval: heater"');
        expect(html).not.toContain('placeholder="BaHaMa Jumbrella"');
        expect(html).toContain('aria-label="Rabatt i procent för BaHaMa Jumbrella, rad 1"');
        expect(html).toContain('data-label="Radsumma (SEK)"');
        expect(html).toContain('>0 SEK</dd>');
    });

    it('renders the saved override directly in the input value', () => {
        const html = renderPricingTable({
            builderItems: [
                {
                    id: 'builder_1',
                    line: 'BaHaMa',
                    model: 'Jumbrella',
                    size: '3x3 Kvadrat',
                    qty: 1,
                    discountPct: 0,
                    displayName: 'BaHaMa Jumbrella RAL 7016',
                    addons: [
                        { id: 'heater', qty: 1, discountPct: 0, displayName: '  + Tillval: Varmare RAL 7016' }
                    ]
                }
            ]
        });

        expect(html).toContain('value="BaHaMa Jumbrella RAL 7016"');
        expect(html).toContain('value="  + Tillval: Varmare RAL 7016"');
    });

    it('renders drag handles for builder rows and removes the old arrow buttons', () => {
        const html = renderPricingTable({
            customCosts: [
                { description: 'Transport', price: 1000, qty: 1, discountPct: 0 }
            ]
        });

        const productHandles = html.match(/aria-label="Dra och flytta produkt"/g) || [];
        const addonHandles = html.match(/aria-label="Dra och flytta tillval"/g) || [];

        expect(productHandles).toHaveLength(1);
        expect(addonHandles).toHaveLength(1);
        expect(html).not.toContain('aria-label="Flytta upp"');
        expect(html).not.toContain('aria-label="Flytta ner"');
    });

    it('renders editable retailer row discounts with the retailer discount as max', () => {
        const html = renderPricingTable(
            {
                globalDiscountPct: 12
            },
            {
                accessLevel: 'retailer',
                canViewEverything: false,
                canAccessSketch: false,
                canExportSketchToQuote: false,
                retailer: {
                    id: 'retailer_1',
                    name: 'Roslagen',
                    email: 'retailer@example.com',
                    productLines: {
                        BaHaMa: { enabled: true, discountPct: 30 }
                    }
                },
                isRetailer: true
            }
        );

        const discountInputs = html.match(/<input type="number" step="1" min="0" max="30"[^>]*>/g) || [];

        expect(discountInputs.length).toBeGreaterThan(0);
        expect(discountInputs.every((input) => !input.includes('disabled=""'))).toBe(true);
    });
});

describe('PricingTable retailer discount bounds', () => {
    it('clamps retailer row discounts to the retailer maximum', () => {
        expect(clampPricingRowDiscount('18', true, 30)).toBe(18);
        expect(clampPricingRowDiscount('35', true, 30)).toBe(30);
    });

    it('keeps non-retailer row discounts on the normal 0-100 scale', () => {
        expect(clampPricingRowDiscount('35', false, 30)).toBe(35);
        expect(clampPricingRowDiscount('140', false, 30)).toBe(100);
    });

    it('allows admins to set exactly 200 percent but no more', () => {
        expect(clampPricingRowDiscount('200', false, 0, true)).toBe(200);
        expect(clampPricingRowDiscount('250', false, 0, true)).toBe(200);
    });
});

describe('PricingTable admin deduction control', () => {
    it('renders the deduction checkbox for admins', () => {
        const html = renderPricingTable();

        expect(html).toContain('Sätt som avdrag');
        expect(html).toContain('type="checkbox"');
    });

    it('marks a row with 200 percent discount as a deduction', () => {
        const html = renderPricingTable({
            builderItems: [
                {
                    id: 'builder_1',
                    line: 'BaHaMa',
                    model: 'Jumbrella',
                    size: '3x3 Kvadrat',
                    qty: 1,
                    discountPct: 200,
                    addons: []
                }
            ]
        });

        expect(html).toMatch(/type="checkbox"[^>]*checked=""/);
    });

    it('does not render the deduction control for non-admin quote users', () => {
        const html = renderPricingTable({}, {
            accessLevel: 'quote-only',
            canViewEverything: false
        });

        expect(html).not.toContain('Sätt som avdrag');
        expect(html).not.toContain('type="checkbox"');
    });

    it('does not render the deduction control for retailers', () => {
        const html = renderPricingTable({}, {
            accessLevel: 'retailer',
            canViewEverything: false,
            retailer: {
                id: 'retailer_1',
                productLines: { BaHaMa: { enabled: true, discountPct: 30 } }
            },
            isRetailer: true
        });

        expect(html).not.toContain('Sätt som avdrag');
        expect(html).not.toContain('type="checkbox"');
    });
});

describe('PricingTable priceUponRequest rendering', () => {
    it('renders "Pris på förfrågan" instead of numeric prices and displays the totals-exclusion footnote', () => {
        const html = renderPricingTable({
            builderItems: [
                {
                    id: 'builder_outside_1',
                    line: 'BaHaMa',
                    model: 'Jumbrella outSide',
                    size: '3x3 Kvadrat',
                    qty: 1,
                    discountPct: 0,
                    addons: [
                        {
                            id: 'outside_classic_light_4',
                            qty: 1,
                            discountPct: 0
                        }
                    ]
                }
            ]
        });

        // The accessory outside_classic_light_4 is a request-based item and has priceUponRequest: true
        expect(html).toContain('Pris på förfrågan');
        // The discount percentage field should render a "-" for that row
        expect(html).toContain('<span class="text-text-secondary italic text-xs">-</span>');
        // Footnote should be displayed
        expect(html).toContain('* Totalsumman exkluderar artiklar med pris på förfrågan');
    });
});

describe('PricingTable ClickitUp export language rendering', () => {
    it.each(['ClickitUp', 'ClickitUpFixed'])('shows %s freight at zero discount by default', (lineId) => {
        const html = renderPricingTable({
            builderItems: [],
            selectedLines: [lineId],
            globalDiscountPct: 12,
            gridSelections: {
                [lineId]: {
                    items: { 'ClickitUp Sektion|1000': { qty: 7, discountPct: 12 } },
                    addons: {},
                    customAddonsByCategory: {}
                }
            }
        });

        const freightRow = html.split('<tr').find((row) => row.includes('Glasfrakt Specialpall'));
        expect(freightRow).toContain('value="0"');
    });

    it('translates only ClickitUp article content while keeping pricing controls Swedish', () => {
        const html = renderPricingTable({
            builderItems: [],
            selectedLines: ['ClickitUp'],
            exportLanguage: 'en',
            gridSelections: {
                ClickitUp: {
                    items: {
                        'ClickitUp Sektion|1000': { qty: 1, discountPct: 0 }
                    },
                    addons: {
                        frakt_glas: { qty: 1, discountPct: 0 }
                    },
                    customAddonsByCategory: {}
                }
            }
        });

        expect(html).toContain('ClickitUp section');
        expect(html).toContain('Add-on: Glass freight – special pallet');
        expect(html).toContain('Modell/Beskrivning');
        expect(html).toContain('Rabatt %');
        expect(html).toContain('Summa brutto');
        expect(html).not.toContain('Model/Description');
    });
});

describe('PricingTable ClickitUp row dragging', () => {
    it('saves a dragged custom add-on after a catalog add-on', () => {
        const dispatch = vi.fn();
        const state = {
            builderItems: [],
            gridSelections: {
                ClickitUp: {
                    items: { 'ClickitUp Sektion|1000': { qty: 1, discountPct: 0 } },
                    addons: { frakt_glas: { qty: 1, discountPct: 0, syncMode: 'manual' } },
                    customAddonsByCategory: {
                        extra: [{ id: 'toplock', name: 'Toplock - Hörna vinkel', price: 720, qty: 1, discountPct: 0 }]
                    }
                }
            },
            customCosts: [],
            selectedLines: ['ClickitUp'],
            exchangeRate: 1,
            globalDiscountPct: 0,
            includesVat: false
        };
        const auth = {
            accessLevel: 'full',
            canViewEverything: true,
            isRetailer: false,
            retailer: null
        };
        const view = render(
            <AuthContext.Provider value={auth}>
                <QuoteContext.Provider value={{ state, dispatch }}>
                    <PricingTable />
                </QuoteContext.Provider>
            </AuthContext.Provider>
        );

        const toplockRow = screen.getByText('Tillval: Toplock - Hörna vinkel').closest('tr');
        const freightRow = screen.getByText('Tillval: Glasfrakt Specialpall').closest('tr');
        const dataTransfer = { effectAllowed: '', dropEffect: '', setData: vi.fn() };
        freightRow.getBoundingClientRect = () => ({ top: 0, height: 100 });

        fireEvent.dragStart(toplockRow.querySelector('[draggable="true"]'), { dataTransfer });
        fireEvent.dragOver(freightRow, { dataTransfer, clientY: 1 });
        fireEvent.drop(freightRow, { dataTransfer, clientY: 1 });

        const action = dispatch.mock.calls[0][0];
        expect(action.type).toBe('SET_GRID_SELECTIONS');
        const order = action.payload.ClickitUp.rowOrder;
        expect(order[0]).toBe('grid:ClickitUp:ClickitUp Sektion|1000');
        expect(order.indexOf('grid-custom-addon:ClickitUp:extra:toplock'))
            .toBe(order.indexOf('grid-addon:ClickitUp:frakt_glas') + 1);
        expect(order).toContain('grid-addon:ClickitUp:svartanodiserade');
        view.unmount();
    });
});
