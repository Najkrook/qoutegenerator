// @vitest-environment jsdom

import React, { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { OtherInventoryStock } from '../src/components/features/OtherInventoryStock';
import {
    addOtherInventoryItem,
    removeOtherInventoryItem,
    setOtherInventoryItemQuantity,
    toggleOtherInventoryItemCounted,
    updateOtherInventoryItem
} from '../src/services/otherInventory';
import { createDefaultInventoryData } from '../src/views/inventoryData';

afterEach(cleanup);

function OtherInventoryHarness({ initial = createDefaultInventoryData() } = {}) {
    const [inventory, setInventory] = useState(initial);
    return (
        <OtherInventoryStock
            items={inventory.otherItems || []}
            cloudItems={initial.otherItems || []}
            onAddItem={(input) => setInventory((current) => addOtherInventoryItem(current, input))}
            onUpdateItem={(id, updates) => setInventory((current) => updateOtherInventoryItem(current, id, updates))}
            onSetQuantity={(id, value) => setInventory((current) => setOtherInventoryItemQuantity(current, id, value))}
            onToggleCounted={(id) => setInventory((current) => toggleOtherInventoryItemCounted(current, id))}
            onDeleteItem={(item) => setInventory((current) => removeOtherInventoryItem(current, item.id))}
        />
    );
}

describe('OtherInventoryStock UI', () => {
    it('starts empty and lets the user add, count, adjust, edit, filter, and delete items', () => {
        render(<OtherInventoryHarness />);
        expect(screen.getByText('Inga artiklar i Värmare & övrigt ännu')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: '+ Lägg till första artikeln' }));
        fireEvent.change(screen.getByLabelText('Artikelnamn'), { target: { value: 'FIESTA Biogasstolpe 12 kW' } });
        fireEvent.change(screen.getByLabelText('Anteckning / placering (valfritt)'), { target: { value: 'Svart, pall 3' } });
        fireEvent.change(screen.getByLabelText('Antal'), { target: { value: '4' } });
        fireEvent.click(screen.getByRole('button', { name: 'Lägg till' }));

        const heaterGroup = within(screen.getByRole('region', { name: 'Värmare' }));
        expect(heaterGroup.getByText('FIESTA Biogasstolpe 12 kW')).toBeTruthy();
        expect(heaterGroup.getByText('Svart, pall 3')).toBeTruthy();
        expect(heaterGroup.getByRole('textbox', { name: 'Antal FIESTA Biogasstolpe 12 kW' }).value).toBe('4');

        fireEvent.click(screen.getByRole('button', { name: '+ Lägg till artikel' }));
        fireEvent.change(screen.getByLabelText('Artikelnamn'), { target: { value: 'Markplatta 60x60' } });
        fireEvent.click(screen.getByRole('radio', { name: 'Foderrör & markplattor' }));
        fireEvent.change(screen.getByLabelText('Antal'), { target: { value: '12' } });
        fireEvent.click(screen.getByRole('button', { name: 'Lägg till' }));

        expect(screen.getByRole('region', { name: 'Foderrör & markplattor' })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Markplatta 60x60: ej räknad' }));
        expect(screen.getByRole('button', { name: 'Markplatta 60x60: räknad' }).getAttribute('aria-pressed')).toBe('true');

        fireEvent.click(screen.getByRole('button', { name: 'Öka Markplatta 60x60 med 1' }));
        expect(screen.getByRole('textbox', { name: 'Antal Markplatta 60x60' }).value).toBe('13');
        expect(screen.getByRole('button', { name: 'Markplatta 60x60: ej räknad' }).getAttribute('aria-pressed')).toBe('false');

        fireEvent.click(screen.getByRole('button', { name: 'Foderrör & markplattor (1)' }));
        expect(screen.queryByRole('region', { name: 'Värmare' })).toBeNull();
        expect(screen.getByRole('region', { name: 'Foderrör & markplattor' })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Ta bort' }));
        expect(screen.getByText('Inga artiklar matchar det valda filtret.')).toBeTruthy();
    });
});
