import { describe, expect, it } from 'vitest';
import {
    addBahamaAccessoryItem,
    buildBahamaAccessoryDisplayName,
    formatBahamaAccessorySpecs,
    getBahamaAccessoryCountProgress,
    normalizeBahamaAccessoryItems,
    removeBahamaAccessoryItem,
    resetBahamaAccessoryCounted,
    setBahamaAccessoryQuantity,
    toggleBahamaAccessoryCounted,
    updateBahamaAccessoryItem
} from '../src/services/bahamaAccessoryInventory';
import { getInventoryChanges } from '../src/services/inventoryChanges';
import { createDefaultInventoryData, normalizeStoredInventoryData } from '../src/views/inventoryData';
import { hydrateQuoteState } from '../src/store/quoteStateSchema';

describe('BaHaMa accessory inventory service', () => {
    it('builds descriptive auto-names and normalizes old, partial, and malformed payloads safely', () => {
        expect(buildBahamaAccessoryDisplayName({
            category: 'textildukar',
            model: 'Jumbrella',
            size: '4x4 Kvadrat',
            textile: '9947 - mushroom',
            withValance: true
        })).toBe('Textilduk Jumbrella 4x4 Kvadrat – 9947 - mushroom (med kappa)');

        expect(buildBahamaAccessoryDisplayName({
            category: 'profilror',
            model: 'XL',
            frameColor: '7016'
        })).toBe('Profilrör XL RAL 7016');

        expect(normalizeBahamaAccessoryItems([
            {
                id: 'acc-1',
                category: 'textildukar',
                model: 'Jumbrella',
                size: '4x4 Kvadrat',
                textile: '9947 - mushroom',
                withValance: true,
                condition: 'used',
                quantity: '3',
                note: ' Hylla A2 ',
                counted: true
            },
            { id: 'acc-1', category: 'ovrigt', name: 'Duplicate' },
            { id: 'acc-2', category: 'bad-cat', name: 'Hängränna 4x4', quantity: -2, condition: 'invalid', counted: 'yes' },
            { id: '', category: 'ovrigt', name: 'No id' }
        ])).toEqual([
            {
                id: 'acc-1',
                category: 'textildukar',
                name: 'Textilduk Jumbrella 4x4 Kvadrat – 9947 - mushroom (med kappa)',
                model: 'Jumbrella',
                size: '4x4 Kvadrat',
                textile: '9947 - mushroom',
                frameColor: '',
                withValance: true,
                condition: 'used',
                quantity: 3,
                note: 'Hylla A2',
                counted: true
            },
            {
                id: 'acc-2',
                category: 'ovrigt',
                name: 'Hängränna 4x4',
                model: '',
                size: '',
                textile: '',
                frameColor: '',
                withValance: false,
                condition: 'new',
                quantity: 0,
                note: '',
                counted: false
            }
        ]);

        expect(normalizeStoredInventoryData({ clickitup: {} }).bahamaAccessories).toEqual([]);
        const hydrated = hydrateQuoteState({
            inventoryData: {
                bahamaAccessories: [{ id: 'h1', category: 'hylsor-fotter', name: 'Gjuthylsa', model: 'Jumbrella', quantity: 12 }]
            }
        });
        expect(hydrated.inventoryData.bahamaAccessories).toHaveLength(1);
        expect(hydrated.inventoryData.bahamaAccessories[0]).toMatchObject({
            id: 'h1',
            category: 'hylsor-fotter',
            name: 'Gjuthylsa',
            model: 'Jumbrella',
            quantity: 12,
            condition: 'new',
            counted: false
        });
    });

    it('adds, edits, adjusts quantity, resets counted flags, and creates BaHaMa inventory logs', () => {
        const baseline = createDefaultInventoryData();
        const added = addBahamaAccessoryItem(baseline, {
            category: 'profilror',
            name: 'Profilrör',
            model: 'Jumbrella',
            frameColor: '7016',
            condition: 'new',
            quantity: 8,
            note: 'Rörställ 1'
        });
        expect(added.bahamaAccessories).toHaveLength(1);
        const created = added.bahamaAccessories[0];
        expect(formatBahamaAccessorySpecs(created)).toEqual(['Jumbrella', 'RAL 7016']);

        const addChanges = getInventoryChanges(added, baseline);
        expect(addChanges).toHaveLength(1);
        expect(addChanges[0].log).toMatchObject({
            action: 'Lades Till',
            category: 'bahama',
            targetType: 'bahama_accessory',
            targetId: created.id,
            delta: 8
        });

        const counted = toggleBahamaAccessoryCounted(added, created.id);
        expect(getBahamaAccessoryCountProgress(counted.bahamaAccessories)).toEqual({ done: 1, total: 1 });
        expect(getInventoryChanges(counted, added)[0].log).toBeUndefined();

        const adjusted = setBahamaAccessoryQuantity(counted, created.id, 11);
        expect(adjusted.bahamaAccessories[0].quantity).toBe(11);
        expect(adjusted.bahamaAccessories[0].counted).toBe(false);
        expect(getInventoryChanges(adjusted, added)[0].log).toMatchObject({ action: 'Justering', delta: 3 });

        const edited = updateBahamaAccessoryItem(adjusted, created.id, {
            category: 'profilror',
            name: 'Maströr',
            model: 'XL',
            frameColor: '9016',
            condition: 'used',
            note: 'Rörställ 2'
        });
        expect(edited.bahamaAccessories[0]).toMatchObject({
            name: 'Maströr',
            model: 'XL',
            frameColor: '9016',
            condition: 'used',
            note: 'Rörställ 2'
        });
        expect(formatBahamaAccessorySpecs(edited.bahamaAccessories[0])).toEqual(['XL', 'RAL 9016', 'Begagnad']);

        const recounted = toggleBahamaAccessoryCounted(edited, created.id);
        const reset = resetBahamaAccessoryCounted(recounted);
        expect(getBahamaAccessoryCountProgress(reset.bahamaAccessories)).toEqual({ done: 0, total: 1 });

        const removed = removeBahamaAccessoryItem(added, created.id);
        expect(removed.bahamaAccessories).toEqual([]);
        expect(getInventoryChanges(removed, added)[0].log).toMatchObject({ action: 'Togs Bort', delta: -8 });
    });
});
