import { describe, expect, it } from 'vitest';
import {
    CLICKITUP_ACCESSORIES,
    CLICKITUP_SIZES,
    formatClickitupCountKeyLabel,
    getClickitupCountProgress,
    getClickitupCountProgressBreakdown,
    getClickitupFieldCountKey,
    getClickitupFieldLabel,
    getOpeningAccessoryBalances,
    hasSpecialDoorHaneData,
    hasStandardDoorHaneFields,
    normalizeClickitupAccessories,
    normalizeClickitupCounted,
    normalizeStockQuantity,
    seedMissingClickitupAccessories,
    setClickitupAccessoryQuantity,
    setClickitupSizeQuantity,
    toggleClickitupCounted,
    toggleClickitupFieldCounted,
    toggleClickitupSizeCounted
} from '../src/services/clickitupInventory';
import { getInventoryChanges } from '../src/services/inventoryChanges';
import { createDefaultInventoryData, normalizeStoredInventoryData } from '../src/views/inventoryData';
import { hydrateQuoteState } from '../src/store/quoteStateSchema';

describe('ClickitUp inventory', () => {
    it('contains every Excel variant and seeds only a missing accessory field', () => {
        const opening = getOpeningAccessoryBalances();
        expect(CLICKITUP_SIZES).toHaveLength(13);
        expect(CLICKITUP_ACCESSORIES).toHaveLength(19);
        expect(Object.values(opening).reduce((sum, value) => sum + value, 0)).toBe(843);
        expect(opening).toMatchObject({
            stickfot_std_singel: 206,
            stickfot_std_dubbel: 178,
            stickfot_std_kapad: 26,
            stickfot_std_rostfri: 0,
            stickfot_plus30_singel: 196,
            stickfot_plus30_dubbel: 53,
            stickfot_plus60_singel: 40,
            stickfot_plus60_dubbel: 31,
            gangjarn_hane_v: 23,
            gangjarn_hane_h: 23,
            gangjarn_dorr_v: 20,
            gangjarn_dorr_h: 19,
            stolpe: 26,
            stolpe_hane_h: 1,
            stolpe_svart_klister: 1
        });
        const oldCloud = normalizeStoredInventoryData({ clickitup: { '700': { sektion: 2 } } });
        const seeded = seedMissingClickitupAccessories(oldCloud, { clickitup: {} });
        expect(oldCloud.clickitupAccessories).toEqual({});
        expect(seeded.clickitupAccessories).toEqual(opening);
        expect(getInventoryChanges(seeded, oldCloud).filter((change) => change.log?.targetType === 'accessory')).toHaveLength(14);
        expect(seedMissingClickitupAccessories(oldCloud, { clickitupAccessories: {} }).clickitupAccessories).toEqual({});
        const allZero = { ...seeded, clickitupAccessories: Object.fromEntries(Object.keys(opening).map((id) => [id, 0])) };
        expect(getInventoryChanges(allZero, oldCloud).map((change) => change.key)).toContain('cu-accessories-initialized');
    });

    it('formats door labels with 20 mm shorter measurements on 1000 and 1100 only, leaving hane and sektion without suffix', () => {
        expect(getClickitupFieldLabel('1000', 'sektion')).toBe('Sektion');
        expect(getClickitupFieldLabel('1000', 'dorr_h')).toBe('Dörr H (980 mm)');
        expect(getClickitupFieldLabel('1000', 'dorr_v')).toBe('Dörr V (980 mm)');
        expect(getClickitupFieldLabel('1000', 'hane_h')).toBe('Hane H');
        expect(getClickitupFieldLabel('1000', 'hane_v')).toBe('Hane V');

        expect(getClickitupFieldLabel('1100', 'sektion')).toBe('Sektion');
        expect(getClickitupFieldLabel('1100', 'dorr_h')).toBe('Dörr H (1080 mm)');
        expect(getClickitupFieldLabel('1100', 'dorr_v')).toBe('Dörr V (1080 mm)');
        expect(getClickitupFieldLabel('1100', 'hane_h')).toBe('Hane H');
        expect(getClickitupFieldLabel('1100', 'hane_v')).toBe('Hane V');

        expect(getClickitupFieldLabel('700', 'dorr_h')).toBe('Dörr H');
        expect(getClickitupFieldLabel('1200', 'dorr_h')).toBe('Dörr H');
        expect(getClickitupFieldLabel('980 special', 'hane_v')).toBe('Hane V');

        expect(hasStandardDoorHaneFields('700')).toBe(false);
        expect(hasStandardDoorHaneFields('1000')).toBe(true);
        expect(hasStandardDoorHaneFields('1100')).toBe(true);
        expect(hasStandardDoorHaneFields('980 special')).toBe(false);
        expect(hasStandardDoorHaneFields('1200')).toBe(false);
        expect(hasStandardDoorHaneFields('2000')).toBe(false);

        expect(hasSpecialDoorHaneData('1200', { '1200': { sektion: 5, dorr_h: 0, dorr_v: 0, hane_h: 0, hane_v: 0 } })).toBe(false);
        expect(hasSpecialDoorHaneData('1200', { '1200': { sektion: 5, dorr_h: 1, dorr_v: 0, hane_h: 0, hane_v: 0 } })).toBe(true);
        expect(formatClickitupCountKeyLabel('field:1000:dorr_h')).toBe('1000 mm – Dörr H (980 mm)');
        expect(formatClickitupCountKeyLabel('field:980 special:sektion')).toBe('980 special – Sektion');
    });

    it('normalizes old, partial and malformed quantities and migrates legacy size markers', () => {
        expect(normalizeStockQuantity('-2')).toBe(0);
        expect(normalizeStockQuantity(1.5)).toBe(0);
        expect(normalizeStockQuantity(Infinity)).toBe(0);
        expect(normalizeClickitupAccessories({ stickfot_std_singel: '8', unknown: 7, gangjarn_hane_v: -1 })).toEqual({ stickfot_std_singel: 8, gangjarn_hane_v: 0 });
        expect(normalizeClickitupCounted({
            'size:1000': true,
            'size:700': true,
            'size:1200': true,
            'field:1100:sektion': true,
            'accessory:stolpe': true,
            'size:bad': true,
            'field:1000:unknown': true,
            'size:1100': 'yes'
        })).toEqual({
            'field:1000:sektion': true,
            'field:1000:dorr_h': true,
            'field:1000:dorr_v': true,
            'field:1000:hane_h': true,
            'field:1000:hane_v': true,
            'field:700:sektion': true,
            'field:1200:sektion': true,
            'field:1100:sektion': true,
            'accessory:stolpe': true
        });
        const hydrated = hydrateQuoteState({
            inventoryData: {
                clickitupAccessories: { stolpe: 3 },
                clickitupCounted: { 'size:1200': true, 'accessory:stolpe': true }
            }
        });
        expect(hydrated.inventoryData.clickitupAccessories).toEqual({ stolpe: 3 });
        expect(hydrated.inventoryData.clickitupCounted).toEqual({
            'field:1200:sektion': true,
            'accessory:stolpe': true
        });
        expect(normalizeStoredInventoryData({ clickitup: { '700': { sektion: -3, dorr_h: 2.5 } } }).clickitup['700']).toEqual({ sektion: 0, dorr_h: 0, dorr_v: 0, hane_h: 0, hane_v: 0 });
    });

    it('tracks per-field counting, clears only the modified field marker and accounts for special stock', () => {
        const baseline = createDefaultInventoryData();
        const checkedSektion = toggleClickitupFieldCounted(baseline, '1000', 'sektion');
        const checkedWithDoorAndAccessory = toggleClickitupCounted(
            toggleClickitupFieldCounted(checkedSektion, '1000', 'dorr_h'),
            'accessory',
            'stolpe'
        );
        expect(getClickitupCountProgress(checkedWithDoorAndAccessory.clickitupCounted, checkedWithDoorAndAccessory.clickitup)).toEqual({ done: 3, total: 40 });
        expect(getClickitupCountProgressBreakdown(checkedWithDoorAndAccessory.clickitupCounted, checkedWithDoorAndAccessory.clickitup)).toEqual({
            sektioner: { done: 1, total: 13 },
            dorrar: { done: 1, total: 4 },
            hanar: { done: 0, total: 4 },
            sections: { done: 2, total: 21 },
            accessories: { done: 1, total: 19 },
            total: { done: 3, total: 40 }
        });
        expect(getInventoryChanges(checkedWithDoorAndAccessory, baseline)).toHaveLength(3);
        expect(getInventoryChanges(checkedWithDoorAndAccessory, baseline).every((change) => !change.log)).toBe(true);

        const changedDoor = setClickitupSizeQuantity(checkedWithDoorAndAccessory, '1000', 'dorr_h', 4);
        expect(changedDoor.clickitupCounted[getClickitupFieldCountKey('1000', 'dorr_h')]).toBeUndefined();
        expect(changedDoor.clickitupCounted[getClickitupFieldCountKey('1000', 'sektion')]).toBe(true);

        const changedAccessory = setClickitupAccessoryQuantity(changedDoor, 'stolpe', 5);
        expect(changedAccessory.clickitupCounted['accessory:stolpe']).toBeUndefined();
        expect(changedAccessory.clickitupAccessories.stolpe).toBe(5);
        expect(getInventoryChanges(changedAccessory, baseline).flatMap((change) => change.log ? [change.log.delta] : [])).toEqual([4, 5]);

        const allSize1000 = toggleClickitupSizeCounted(changedAccessory, '1000');
        expect(allSize1000.clickitupCounted['field:1000:sektion']).toBe(true);
        expect(allSize1000.clickitupCounted['field:1000:dorr_h']).toBe(true);
        expect(allSize1000.clickitupCounted['field:1000:hane_v']).toBe(true);
        const clearedSize1000 = toggleClickitupSizeCounted(allSize1000, '1000');
        expect(clearedSize1000.clickitupCounted['field:1000:sektion']).toBeUndefined();
        expect(clearedSize1000.clickitupCounted['field:1000:dorr_h']).toBeUndefined();

        const withSpecial1200 = setClickitupSizeQuantity(baseline, '1200', 'dorr_h', 2);
        expect(getClickitupCountProgress(withSpecial1200.clickitupCounted, withSpecial1200.clickitup)).toEqual({ done: 0, total: 41 });
        const countedSpecial1200 = toggleClickitupFieldCounted(withSpecial1200, '1200', 'dorr_h');
        expect(getClickitupCountProgress(countedSpecial1200.clickitupCounted, countedSpecial1200.clickitup)).toEqual({ done: 1, total: 41 });
    });
});
