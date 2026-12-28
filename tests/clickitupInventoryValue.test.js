import { describe, expect, it } from 'vitest';
import {
    calculateClickitupInventoryValue,
    getClickitupAccessoryUnitRetailSek,
    getClickitupGlassUnitRetailSek
} from '../src/services/clickitupInventoryValue';

describe('ClickitUp inventory valuation', () => {
    it('includes svartanodiserade profiler and stoppknapp on every glass unit and applies 32% margin', () => {
        expect(getClickitupGlassUnitRetailSek('1000', 'sektion')).toBe(11134 + 340 + 564);
        expect(getClickitupGlassUnitRetailSek('1000', 'dorr_h')).toBe(16932 + 340 + 564);
        expect(getClickitupGlassUnitRetailSek('1000', 'dorr_v')).toBe(16932 + 340 + 564);
        expect(getClickitupGlassUnitRetailSek('1000', 'hane_h')).toBe(11869 + 340 + 564);
        expect(getClickitupGlassUnitRetailSek('1000', 'hane_v')).toBe(11869 + 340 + 564);
        expect(getClickitupGlassUnitRetailSek('1100', 'sektion')).toBe(11379 + 904);
        expect(getClickitupGlassUnitRetailSek('1100', 'dorr_h')).toBe(17177 + 904);
        expect(getClickitupGlassUnitRetailSek('1100', 'hane_h')).toBe(12114 + 904);

        const valuation = calculateClickitupInventoryValue(
            {
                '1000': { sektion: 2, dorr_h: 1, dorr_v: 0, hane_h: 1, hane_v: 0 }
            },
            {}
        );

        const expectedSektionRetail = 2 * (11134 + 904);
        const expectedDorrRetail = 1 * (16932 + 904);
        const expectedHaneRetail = 1 * (11869 + 904);
        const expectedTotalRetail = expectedSektionRetail + expectedDorrRetail + expectedHaneRetail;

        expect(valuation.marginPct).toBe(32);
        expect(valuation.svartanodiseradePriceSek).toBe(340);
        expect(valuation.stoppknappPriceSek).toBe(564);
        expect(valuation.glassUnitAddonSek).toBe(904);

        expect(valuation.glass.sektion.qty).toBe(2);
        expect(valuation.glass.sektion.retailSek).toBe(expectedSektionRetail);
        expect(valuation.glass.sektion.costSek).toBeCloseTo(expectedSektionRetail * 0.68, 6);

        expect(valuation.glass.dorr.qty).toBe(1);
        expect(valuation.glass.dorr.retailSek).toBe(expectedDorrRetail);
        expect(valuation.glass.dorr.costSek).toBeCloseTo(expectedDorrRetail * 0.68, 6);

        expect(valuation.glass.hane.qty).toBe(1);
        expect(valuation.glass.hane.retailSek).toBe(expectedHaneRetail);
        expect(valuation.glass.hane.costSek).toBeCloseTo(expectedHaneRetail * 0.68, 6);

        expect(valuation.glass.total.qty).toBe(4);
        expect(valuation.glass.total.retailSek).toBe(expectedTotalRetail);
        expect(valuation.glass.total.costSek).toBeCloseTo(expectedTotalRetail * 0.68, 6);
        expect(valuation.glass.bySize).toHaveLength(1);
        expect(valuation.glass.bySize[0]).toMatchObject({
            size: '1000',
            qty: 4,
            sektionQty: 2,
            dorrQty: 1,
            haneQty: 1
        });
    });

    it('prices 980 special using 1000 mm rates and derives 1200+ special door and hane prices from catalog premiums', () => {
        expect(getClickitupGlassUnitRetailSek('980 special', 'sektion')).toBe(11134 + 904);
        expect(getClickitupGlassUnitRetailSek('980 special', 'dorr_h')).toBe(16932 + 904);
        expect(getClickitupGlassUnitRetailSek('980 special', 'hane_v')).toBe(11869 + 904);

        expect(getClickitupGlassUnitRetailSek('1200', 'dorr_h')).toBe(11624 + (16932 - 11134) + 904);
        expect(getClickitupGlassUnitRetailSek('1200', 'hane_h')).toBe(11624 + (11869 - 11134) + 904);

        const valuation = calculateClickitupInventoryValue(
            {
                '980 special': { sektion: 1, dorr_h: 0, dorr_v: 0, hane_h: 0, hane_v: 0 },
                '1200': { sektion: 0, dorr_h: 1, dorr_v: 0, hane_h: 0, hane_v: 0 },
                'unknown-size': { sektion: 3, dorr_h: 0, dorr_v: 0, hane_h: 0, hane_v: 0 }
            },
            {},
            35
        );

        const expectedRetail = (11134 + 904) + (11624 + 5798 + 904);
        expect(valuation.marginPct).toBe(35);
        expect(valuation.glass.total.qty).toBe(2);
        expect(valuation.glass.total.retailSek).toBe(expectedRetail);
        expect(valuation.glass.total.costSek).toBeCloseTo(expectedRetail * 0.65, 6);
        expect(valuation.glass.unpricedQty).toBe(3);
    });

    it('values catalog-priced stickfötter separately from glass units and tracks unpriced accessories', () => {
        expect(getClickitupAccessoryUnitRetailSek('stickfot_std_singel')).toBe(222);
        expect(getClickitupAccessoryUnitRetailSek('stickfot_plus30_dubbel')).toBe(412);
        expect(getClickitupAccessoryUnitRetailSek('stolpe')).toBeNull();
        expect(getClickitupAccessoryUnitRetailSek('gangjarn_hane_v')).toBeNull();

        const valuation = calculateClickitupInventoryValue(
            {
                '1000': { sektion: 1, dorr_h: 0, dorr_v: 0, hane_h: 0, hane_v: 0 }
            },
            {
                stickfot_std_singel: 10,
                stickfot_plus30_dubbel: 5,
                stolpe: 26,
                gangjarn_hane_v: 23
            }
        );

        const expectedGlassRetail = 11134 + 904;
        const expectedAccessoryRetail = (10 * 222) + (5 * 412);

        expect(valuation.glass.total.retailSek).toBe(expectedGlassRetail);
        expect(valuation.glass.total.costSek).toBeCloseTo(expectedGlassRetail * 0.68, 6);

        expect(valuation.accessories.priced.qty).toBe(15);
        expect(valuation.accessories.priced.retailSek).toBe(expectedAccessoryRetail);
        expect(valuation.accessories.priced.costSek).toBeCloseTo(expectedAccessoryRetail * 0.68, 6);
        expect(valuation.accessories.unpricedQty).toBe(49);
        expect(valuation.accessories.unpricedVariantCount).toBe(2);
    });
});
