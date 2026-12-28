// @vitest-environment jsdom

import React, { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { BahamaAccessoryStock } from '../src/components/features/BahamaAccessoryStock';
import {
    addBahamaAccessoryItem,
    removeBahamaAccessoryItem,
    setBahamaAccessoryQuantity,
    toggleBahamaAccessoryCounted,
    updateBahamaAccessoryItem
} from '../src/services/bahamaAccessoryInventory';
import { createDefaultInventoryData } from '../src/views/inventoryData';

afterEach(cleanup);

function BahamaAccessoryHarness({ initial = createDefaultInventoryData() } = {}) {
    const [inventory, setInventory] = useState(initial);
    return (
        <BahamaAccessoryStock
            items={inventory.bahamaAccessories || []}
            cloudItems={initial.bahamaAccessories || []}
            onAddItem={(input) => setInventory((current) => addBahamaAccessoryItem(current, input))}
            onUpdateItem={(id, updates) => setInventory((current) => updateBahamaAccessoryItem(current, id, updates))}
            onSetQuantity={(id, value) => setInventory((current) => setBahamaAccessoryQuantity(current, id, value))}
            onToggleCounted={(id) => setInventory((current) => toggleBahamaAccessoryCounted(current, id))}
            onDeleteItem={(item) => setInventory((current) => removeBahamaAccessoryItem(current, item.id))}
        />
    );
}

describe('BahamaAccessoryStock UI', () => {
    it('supports category-tailored creation for textildukar and hylsor, duplication, filtering, and counting', () => {
        render(<BahamaAccessoryHarness />);
        expect(screen.getByText('Inga BaHaMa-tillbehör inlagda ännu')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: '+ Lägg till textilduk' }));
        fireEvent.change(screen.getByLabelText('Modell'), { target: { value: 'Jumbrella' } });
        fireEvent.change(screen.getByLabelText('Storlek'), { target: { value: '4x4 Kvadrat' } });
        fireEvent.change(screen.getByLabelText('Textil / färg'), { target: { value: '9947 - mushroom' } });
        fireEvent.click(screen.getByLabelText('Med kappa'));
        fireEvent.click(screen.getByRole('radio', { name: 'Begagnad' }));
        fireEvent.change(screen.getByLabelText('Antal'), { target: { value: '3' } });
        fireEvent.change(screen.getByLabelText('Plats / anteckning (valfritt)'), { target: { value: 'Hylla A2' } });
        fireEvent.click(screen.getByRole('button', { name: 'Lägg till' }));

        const textileGroup = within(screen.getByRole('region', { name: 'Textildukar' }));
        expect(textileGroup.getByText('Textilduk Jumbrella 4x4 Kvadrat – 9947 - mushroom (med kappa)')).toBeTruthy();
        expect(textileGroup.getByText('Begagnad')).toBeTruthy();
        expect(textileGroup.getByText('Hylla A2')).toBeTruthy();

        fireEvent.click(textileGroup.getByRole('button', { name: 'Duplicera' }));
        fireEvent.change(screen.getByLabelText('Textil / färg'), { target: { value: '9577 - snow' } });
        fireEvent.click(screen.getByRole('radio', { name: 'Ny' }));
        fireEvent.click(screen.getByRole('button', { name: 'Lägg till' }));
        expect(within(screen.getByRole('region', { name: 'Textildukar' })).getByText('Textilduk Jumbrella 4x4 Kvadrat – 9577 - snow (med kappa)')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: '+ Lägg till tillbehör' }));
        fireEvent.click(screen.getByRole('radio', { name: 'Hylsor' }));
        fireEvent.click(screen.getByRole('button', { name: 'Gjuthylsa 0451' }));
        expect(screen.getByRole('button', { name: 'Tipping base' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Markrör' })).toBeNull();
        fireEvent.change(screen.getByLabelText('Antal'), { target: { value: '12' } });
        fireEvent.click(screen.getByRole('button', { name: 'Lägg till' }));

        expect(screen.getByRole('region', { name: 'Hylsor' })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Gjuthylsa 0451: ej räknad' }));
        expect(screen.getByRole('button', { name: 'Gjuthylsa 0451: räknad' }).getAttribute('aria-pressed')).toBe('true');

        fireEvent.click(screen.getByRole('button', { name: 'Öka Gjuthylsa 0451 med 1' }));
        expect(screen.getByRole('textbox', { name: 'Antal Gjuthylsa 0451' }).value).toBe('13');
        expect(screen.getByRole('button', { name: 'Gjuthylsa 0451: ej räknad' }).getAttribute('aria-pressed')).toBe('false');

        fireEvent.change(screen.getByLabelText('Sök bland BaHaMa-tillbehör'), { target: { value: 'mushroom' } });
        expect(screen.queryByRole('region', { name: 'Hylsor' })).toBeNull();
        expect(screen.getByText('Textilduk Jumbrella 4x4 Kvadrat – 9947 - mushroom (med kappa)')).toBeTruthy();
        expect(screen.queryByText('Textilduk Jumbrella 4x4 Kvadrat – 9577 - snow (med kappa)')).toBeNull();
    });
});
