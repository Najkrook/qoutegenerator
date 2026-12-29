import { describe, expect, it } from 'vitest';
import {
    calculateBahamaInventoryValue,
    DEFAULT_BAHAMA_EXCHANGE_RATE,
    isMissingBahamaTextile,
    normalizeBahamaSizeKey,
    valuateBahamaItem
} from '../src/services/bahamaInventoryValue';

function makeParasol(overrides = {}) {
    const { properties: overrideProperties, ...restOverrides } = overrides;
    return {
        qrId: overrides.qrId || '11111111-1111-4111-8111-111111111111',
        id: overrides.id || 'BA-001',
        type: 'Jumbrella',
        size: '4x4 Kvadrat',
        status: 'available',
        location: 'Grenställ 1 våning 5 främre plats',
        comment: '',
        createdAt: '2026-08-01T10:00:00.000Z',
        updatedAt: '2026-08-01T10:00:00.000Z',
        updatedByUid: 'admin-1',
        updatedByEmail: 'admin@example.com',
        ...restOverrides,
        properties: {
            stativ: '7016',
            textil: '9947 - mushroom',
            fot: 'Tipping',
            belysning: 'Ingen',
            varme: 'Ingen',
            ...(overrideProperties || {})
        }
    };
}

describe('BaHaMa inventory valuation', () => {
    it('prices complete Jumbrella, Pure and XL parasols from catalog EUR with 40% margin and ignores Foot', () => {
        const jumb = makeParasol({
            id: 'BA-001',
            type: 'Jumbrella',
            size: '4x4',
            properties: { stativ: '7016', textil: '9947 - mushroom', fot: 'Tipping', belysning: '', varme: '' }
        });
        const pure = makeParasol({
            qrId: '22222222-2222-4222-8222-222222222222',
            id: 'BA-002',
            type: 'Pure',
            size: '3x3',
            properties: { stativ: '9016', textil: '2821 - Silver', fot: '0451', belysning: '', varme: '' }
        });
        const xl = makeParasol({
            qrId: '33333333-3333-4333-8333-333333333333',
            id: 'BA-003',
            type: 'XL',
            size: '5x5 Kvadrat',
            properties: { stativ: '7016', textil: '9947 - mushroom', fot: '', belysning: '', varme: '' }
        });

        const valuation = calculateBahamaInventoryValue([jumb, pure, xl]);

        expect(valuation.marginPct).toBe(40);
        expect(valuation.exchangeRate).toBe(DEFAULT_BAHAMA_EXCHANGE_RATE);
        expect(valuation.active.total.qty).toBe(3);
        expect(valuation.active.total.retailEur).toBe(3120 + 1740 + 7590);
        expect(valuation.active.total.retailSek).toBeCloseTo((3120 + 1740 + 7590) * 12.2, 6);
        expect(valuation.active.total.costSek).toBeCloseTo((3120 + 1740 + 7590) * 12.2 * 0.6, 6);

        expect(valuation.active.byModel.Jumbrella.retailEur).toBe(3120);
        expect(valuation.active.byModel.Pure.retailEur).toBe(1740);
        expect(valuation.active.byModel['Jumbrella XL'].retailEur).toBe(7590);
        expect(valuation.active.missingTextileCount).toBe(0);
    });

    it('deducts matching replacement textile price when textile is empty, Ingen or Saknas including special rectangle mappings', () => {
        expect(isMissingBahamaTextile('')).toBe(true);
        expect(isMissingBahamaTextile('Ingen')).toBe(true);
        expect(isMissingBahamaTextile(' saknas ')).toBe(true);
        expect(isMissingBahamaTextile('9947 - mushroom')).toBe(false);

        expect(normalizeBahamaSizeKey('4x4,5 Rektangel')).toBe('dim:4x4.5');
        expect(normalizeBahamaSizeKey('JUMBRELLA Textilduk 4,5x4')).toBe('dim:4x4.5');

        const missingStandard = valuateBahamaItem(
            makeParasol({ type: 'Jumbrella', size: '4x4 Kvadrat', properties: { textil: '' } }),
            40,
            12.2
        );
        expect(missingStandard.baseEur).toBe(3120);
        expect(missingStandard.textileDeductionEur).toBe(1260);
        expect(missingStandard.totalRetailEur).toBe(3120 - 1260);

        const missing3x35 = valuateBahamaItem(
            makeParasol({ type: 'Jumbrella', size: '3x3,5 Rektangel', properties: { textil: 'Ingen' } }),
            40,
            12.2
        );
        expect(missing3x35.baseEur).toBe(2630);
        expect(missing3x35.textileDeductionEur).toBe(1060);
        expect(missing3x35.totalRetailEur).toBe(2630 - 1060);

        const missing4x45 = valuateBahamaItem(
            makeParasol({ type: 'Jumbrella', size: '4x4,5 Rektangel', properties: { textil: 'Saknas' } }),
            40,
            12.2
        );
        expect(missing4x45.baseEur).toBe(3630);
        expect(missing4x45.textileDeductionEur).toBe(1300);
        expect(missing4x45.totalRetailEur).toBe(3630 - 1300);

        const missingPure = valuateBahamaItem(
            makeParasol({ type: 'Pure', size: 'Ø3', properties: { textil: '' } }),
            40,
            12.2
        );
        expect(missingPure.baseEur).toBe(1490);
        expect(missingPure.textileDeductionEur).toBe(700);
        expect(missingPure.totalRetailEur).toBe(1490 - 700);

        const missingXl = valuateBahamaItem(
            makeParasol({ type: 'XL', size: '5x5 Kvadrat', properties: { textil: '' } }),
            40,
            12.2
        );
        expect(missingXl.baseEur).toBe(7590);
        expect(missingXl.textileDeductionEur).toBe(3410);
        expect(missingXl.totalRetailEur).toBe(7590 - 3410);
    });

    it('adds Heaters (4x FLEX), Premod, Classic, Magic and Fancy Frame (Oak/Rust/Concrete) prices', () => {
        const jumbFull = valuateBahamaItem(
            makeParasol({
                type: 'Jumbrella',
                size: '5x5 Kvadrat',
                properties: {
                    stativ: 'Oak',
                    textil: '9947 - mushroom',
                    fot: 'Tipping',
                    belysning: 'Classic',
                    varme: 'Heaters'
                }
            }),
            40,
            10
        );
        expect(jumbFull.baseEur).toBe(4150);
        expect(jumbFull.heatingEur).toBe(3150);
        expect(jumbFull.lightingEur).toBe(660);
        expect(jumbFull.frameEur).toBe(690);
        expect(jumbFull.totalRetailEur).toBe(4150 + 3150 + 660 + 690);
        expect(jumbFull.retailSek).toBe((4150 + 3150 + 660 + 690) * 10);
        expect(jumbFull.costSek).toBeCloseTo((4150 + 3150 + 660 + 690) * 10 * 0.6, 6);

        const jumbPremod = valuateBahamaItem(
            makeParasol({
                type: 'Jumbrella',
                size: '4x4 Kvadrat',
                properties: {
                    stativ: 'Rust',
                    textil: '',
                    belysning: 'Magic',
                    varme: 'Premod'
                }
            }),
            40,
            10
        );
        expect(jumbPremod.totalRetailEur).toBe(3120 - 1260 + 1550 + 1440 + 690);

        const xlPremod = valuateBahamaItem(
            makeParasol({
                type: 'XL',
                size: '6x6 Kvadrat',
                properties: {
                    stativ: 'Concrete',
                    textil: '9947 - mushroom',
                    belysning: 'Magic',
                    varme: 'Premod'
                }
            }),
            40,
            10
        );
        expect(xlPremod.totalRetailEur).toBe(8850 + 2030 + 1730 + 920);

        const pureWithOptions = valuateBahamaItem(
            makeParasol({
                type: 'Pure',
                size: '4x4',
                properties: {
                    stativ: 'Oak',
                    textil: '9947 - mushroom',
                    belysning: 'Classic',
                    varme: 'Heaters'
                }
            }),
            40,
            10
        );
        expect(pureWithOptions.totalRetailEur).toBe(2200);
    });

    it('excludes sold items, separates used items, includes reserved/needs-review in active and flags unpriced items', () => {
        const items = [
            makeParasol({ qrId: '1', id: 'BA-001', status: 'available', type: 'Jumbrella', size: '4x4 Kvadrat' }),
            makeParasol({ qrId: '2', id: 'BA-002', status: 'reserved', type: 'Pure', size: '3x3' }),
            makeParasol({ qrId: '3', id: 'BA-003', status: 'needs-review', type: 'Pure', size: '2x2' }),
            makeParasol({ qrId: '4', id: 'BA-004', status: 'used', type: 'Jumbrella', size: '5x5 Kvadrat' }),
            makeParasol({ qrId: '5', id: 'BA-005', status: 'sold', type: 'XL', size: '7x7 Kvadrat' }),
            makeParasol({ qrId: '6', id: 'BA-006', status: 'available', type: 'Specialmodell', size: '9x9' })
        ];

        const valuation = calculateBahamaInventoryValue(items, { marginPct: 40, exchangeRate: 10 });

        expect(valuation.active.total.qty).toBe(3);
        expect(valuation.active.total.retailEur).toBe(3120 + 1740 + 1500);
        expect(valuation.active.unpricedItems).toHaveLength(1);
        expect(valuation.active.unpricedItems[0].id).toBe('BA-006');

        expect(valuation.used.total.qty).toBe(1);
        expect(valuation.used.total.retailEur).toBe(4150);
        expect(valuation.soldCount).toBe(1);
    });

    it('prices BaHaMa One parasols case-insensitively with catalog base and RGBW lighting prices', () => {
        const oneSquare = makeParasol({
            qrId: '7',
            id: 'BA-015',
            type: 'ONE',
            size: '4x4 Kvadrat',
            properties: { stativ: '7016', textil: '9947 - mushroom', fot: '', belysning: '', varme: '' }
        });
        const oneWithMagic = makeParasol({
            qrId: '8',
            id: 'BA-016',
            type: 'One',
            size: '5* Runda',
            properties: { stativ: '7016', textil: '9947 - mushroom', fot: '', belysning: 'Magic', varme: '' }
        });

        const valuation = calculateBahamaInventoryValue([oneSquare, oneWithMagic], { marginPct: 40, exchangeRate: 10 });

        expect(valuation.active.total.qty).toBe(2);
        expect(valuation.active.byModel.One.qty).toBe(2);
        expect(valuation.active.byModel.One.retailEur).toBeCloseTo(5277.31 + 6176.47 + 1760, 2);
        expect(valuation.active.byModel.One.costSek).toBeCloseTo((5277.31 + 6176.47 + 1760) * 10 * 0.6, 2);
    });

    it('uses manualValueSek directly in SEK without margin deduction for odd models and used parasols', () => {
        const oddOutside = makeParasol({
            qrId: '9',
            id: 'BA-021',
            type: 'outSide',
            size: '4x4',
            status: 'available',
            manualValueSek: 25000
        });
        const usedManual = makeParasol({
            qrId: '10',
            id: 'BA-014',
            type: 'Jumbrella',
            size: '4x2 Rektangel',
            status: 'used',
            manualValueSek: 8000
        });
        const zeroValue = makeParasol({
            qrId: '11',
            id: 'BA-099',
            type: 'Pure',
            size: '2x2',
            status: 'available',
            manualValueSek: 0
        });

        const valuation = calculateBahamaInventoryValue([oddOutside, usedManual, zeroValue], {
            marginPct: 40,
            exchangeRate: 12.2
        });

        expect(valuation.active.unpricedItems).toHaveLength(0);
        expect(valuation.active.total.qty).toBe(2);
        expect(valuation.active.total.costSek).toBe(25000);
        expect(valuation.active.manualValueCount).toBe(2);
        expect(valuation.active.rows[0].isManualValue).toBe(true);
        expect(valuation.active.rows[0].manualValueSek).toBe(25000);

        expect(valuation.used.total.qty).toBe(1);
        expect(valuation.used.total.costSek).toBe(8000);
        expect(valuation.used.manualValueCount).toBe(1);
    });
});
