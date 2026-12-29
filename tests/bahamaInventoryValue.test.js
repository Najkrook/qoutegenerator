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
        expect(valuation.active.total.retailEur).toBe(3060 + 1700 + 7440);
        expect(valuation.active.total.retailSek).toBeCloseTo((3060 + 1700 + 7440) * 12.2, 6);
        expect(valuation.active.total.costSek).toBeCloseTo((3060 + 1700 + 7440) * 12.2 * 0.6, 6);

        expect(valuation.active.byModel.Jumbrella.retailEur).toBe(3060);
        expect(valuation.active.byModel.Pure.retailEur).toBe(1700);
        expect(valuation.active.byModel['Jumbrella XL'].retailEur).toBe(7440);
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
        expect(missingStandard.baseEur).toBe(3060);
        expect(missingStandard.textileDeductionEur).toBe(1220);
        expect(missingStandard.totalRetailEur).toBe(3060 - 1220);

        const missing3x35 = valuateBahamaItem(
            makeParasol({ type: 'Jumbrella', size: '3x3,5 Rektangel', properties: { textil: 'Ingen' } }),
            40,
            12.2
        );
        expect(missing3x35.baseEur).toBe(2650);
        expect(missing3x35.textileDeductionEur).toBe(1020);
        expect(missing3x35.totalRetailEur).toBe(2650 - 1020);

        const missing4x45 = valuateBahamaItem(
            makeParasol({ type: 'Jumbrella', size: '4x4,5 Rektangel', properties: { textil: 'Saknas' } }),
            40,
            12.2
        );
        expect(missing4x45.baseEur).toBe(3540);
        expect(missing4x45.textileDeductionEur).toBe(1260);
        expect(missing4x45.totalRetailEur).toBe(3540 - 1260);

        const missingPure = valuateBahamaItem(
            makeParasol({ type: 'Pure', size: 'Ø3', properties: { textil: '' } }),
            40,
            12.2
        );
        expect(missingPure.baseEur).toBe(1450);
        expect(missingPure.textileDeductionEur).toBe(670);
        expect(missingPure.totalRetailEur).toBe(1450 - 670);

        const missingXl = valuateBahamaItem(
            makeParasol({ type: 'XL', size: '5x5 Kvadrat', properties: { textil: '' } }),
            40,
            12.2
        );
        expect(missingXl.baseEur).toBe(7440);
        expect(missingXl.textileDeductionEur).toBe(3310);
        expect(missingXl.totalRetailEur).toBe(7440 - 3310);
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
        expect(jumbFull.baseEur).toBe(4070);
        expect(jumbFull.heatingEur).toBe(3070);
        expect(jumbFull.lightingEur).toBe(640);
        expect(jumbFull.frameEur).toBe(670);
        expect(jumbFull.totalRetailEur).toBe(4070 + 3070 + 640 + 670);
        expect(jumbFull.retailSek).toBe((4070 + 3070 + 640 + 670) * 10);
        expect(jumbFull.costSek).toBeCloseTo((4070 + 3070 + 640 + 670) * 10 * 0.6, 6);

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
        expect(jumbPremod.totalRetailEur).toBe(3060 - 1220 + 1510 + 1400 + 670);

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
        expect(xlPremod.totalRetailEur).toBe(8670 + 1980 + 1690 + 890);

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
        expect(pureWithOptions.totalRetailEur).toBe(2150);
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
        expect(valuation.active.total.retailEur).toBe(3060 + 1700 + 1460);
        expect(valuation.active.unpricedItems).toHaveLength(1);
        expect(valuation.active.unpricedItems[0].id).toBe('BA-006');

        expect(valuation.used.total.qty).toBe(1);
        expect(valuation.used.total.retailEur).toBe(4070);
        expect(valuation.soldCount).toBe(1);
    });
});
