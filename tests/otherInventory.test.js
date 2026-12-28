import { describe, expect, it } from 'vitest';
import {
    addOtherInventoryItem,
    getOtherInventoryCategoryLabel,
    getOtherInventoryCountProgress,
    normalizeOtherInventoryItems,
    removeOtherInventoryItem,
    resetOtherInventoryCounted,
    setOtherInventoryItemQuantity,
    toggleOtherInventoryItemCounted,
    updateOtherInventoryItem
} from '../src/services/otherInventory';
import { getInventoryChanges } from '../src/services/inventoryChanges';
import { createDefaultInventoryData, normalizeStoredInventoryData } from '../src/views/inventoryData';
import { hydrateQuoteState } from '../src/store/quoteStateSchema';

describe('Värmare & övrigt inventory service', () => {
    it('normalizes old, partial, duplicate, and malformed payloads safely', () => {
        expect(normalizeOtherInventoryItems(null)).toEqual([]);
        expect(normalizeOtherInventoryItems([
            { id: 'other-1', name: ' FIESTA 12 kW ', category: 'varmare', quantity: '4', note: ' Svart ', counted: true },
            { id: 'other-1', name: 'Duplicate', category: 'ovrigt', quantity: 2 },
            { id: 'other-2', name: 'Markplatta', category: 'unknown-cat', quantity: -3, note: 123, counted: 'yes' },
            { id: '', name: 'Missing id' },
            { id: 'other-3', name: '   ' }
        ])).toEqual([
            { id: 'other-1', name: 'FIESTA 12 kW', category: 'varmare', quantity: 4, note: 'Svart', counted: true },
            { id: 'other-2', name: 'Markplatta', category: 'ovrigt', quantity: 0, note: '', counted: false }
        ]);

        const stored = normalizeStoredInventoryData({ clickitup: {} });
        expect(stored.otherItems).toEqual([]);

        const hydrated = hydrateQuoteState({
            inventoryData: {
                otherItems: [{ id: 'a1', name: 'Foderrör', category: 'foderror-markplattor', quantity: 7, note: 'Pall 1', counted: true }]
            }
        });
        expect(hydrated.inventoryData.otherItems).toEqual([
            { id: 'a1', name: 'Foderrör', category: 'foderror-markplattor', quantity: 7, note: 'Pall 1', counted: true }
        ]);
        expect(getOtherInventoryCategoryLabel('foderror-markplattor')).toBe('Foderrör & markplattor');
    });

    it('adds, edits, adjusts quantity, tracks counted state, resets round, and generates inventory changes', () => {
        const baseline = createDefaultInventoryData();
        const added = addOtherInventoryItem(baseline, {
            name: 'Rostfritt foderrör',
            category: 'foderror-markplattor',
            quantity: 6,
            note: 'Hylla B'
        });
        expect(added.otherItems).toHaveLength(1);
        const created = added.otherItems[0];
        expect(created).toMatchObject({
            name: 'Rostfritt foderrör',
            category: 'foderror-markplattor',
            quantity: 6,
            note: 'Hylla B',
            counted: false
        });

        const addChanges = getInventoryChanges(added, baseline);
        expect(addChanges).toHaveLength(1);
        expect(addChanges[0].log).toMatchObject({
            action: 'Lades Till',
            category: 'other',
            targetType: 'other_item',
            targetId: created.id,
            delta: 6
        });

        const counted = toggleOtherInventoryItemCounted(added, created.id);
        expect(getOtherInventoryCountProgress(counted.otherItems)).toEqual({ done: 1, total: 1 });
        const markerOnlyChanges = getInventoryChanges(counted, added);
        expect(markerOnlyChanges).toHaveLength(1);
        expect(markerOnlyChanges[0].log).toBeUndefined();

        const adjusted = setOtherInventoryItemQuantity(counted, created.id, 9);
        expect(adjusted.otherItems[0].quantity).toBe(9);
        expect(adjusted.otherItems[0].counted).toBe(false);
        const qtyChanges = getInventoryChanges(adjusted, added);
        expect(qtyChanges).toHaveLength(1);
        expect(qtyChanges[0].log).toMatchObject({ action: 'Justering', category: 'other', delta: 3 });

        const edited = updateOtherInventoryItem(adjusted, created.id, {
            name: 'Rostfritt foderrör + markplatta',
            category: 'foderror-markplattor',
            note: 'Hylla C'
        });
        const recounted = toggleOtherInventoryItemCounted(edited, created.id);
        expect(getOtherInventoryCountProgress(recounted.otherItems)).toEqual({ done: 1, total: 1 });
        const reset = resetOtherInventoryCounted(recounted);
        expect(getOtherInventoryCountProgress(reset.otherItems)).toEqual({ done: 0, total: 1 });
        expect(reset.otherItems[0].quantity).toBe(9);

        const removed = removeOtherInventoryItem(added, created.id);
        expect(removed.otherItems).toEqual([]);
        const delChanges = getInventoryChanges(removed, added);
        expect(delChanges).toHaveLength(1);
        expect(delChanges[0].log).toMatchObject({ action: 'Togs Bort', category: 'other', delta: -6 });
    });
});
