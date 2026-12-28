// @vitest-environment jsdom

import React, { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ClickitupAccessoryStock } from '../src/components/features/ClickitupAccessoryStock';
import { ClickitupStockGrid } from '../src/components/features/ClickitupStockGrid';
import {
    getOpeningAccessoryBalances,
    setClickitupAccessoryQuantity,
    setClickitupSizeQuantity,
    toggleClickitupCounted,
    toggleClickitupFieldCounted
} from '../src/services/clickitupInventory';
import { createDefaultInventoryData } from '../src/views/inventoryData';

afterEach(cleanup);

function AccessoriesHarness() {
    const [inventory, setInventory] = useState(() => ({ ...createDefaultInventoryData(), clickitupAccessories: getOpeningAccessoryBalances() }));
    return <ClickitupAccessoryStock
        inventoryData={inventory}
        cloudInventoryData={createDefaultInventoryData()}
        onSetStock={(id, value) => setInventory((current) => setClickitupAccessoryQuantity(current, id, value))}
        onToggleCounted={(id) => setInventory((current) => toggleClickitupCounted(current, 'accessory', id))}
    />;
}

function SectionsHarness({ initialInventory = createDefaultInventoryData() } = {}) {
    const [inventory, setInventory] = useState(initialInventory);
    return <ClickitupStockGrid
        inventoryData={inventory}
        cloudInventoryData={createDefaultInventoryData()}
        onSetStock={(size, field, value) => setInventory((current) => setClickitupSizeQuantity(current, size, field, value))}
        onToggleFieldCounted={(size, field) => setInventory((current) => toggleClickitupFieldCounted(current, size, field))}
    />;
}

describe('ClickitUp counting controls', () => {
    it('shows grouped Excel accessories and supports tap, direct entry and recount', () => {
        render(<AccessoriesHarness />);
        expect(screen.getByRole('region', { name: 'Stickfötter' })).toBeTruthy();
        expect(screen.getByRole('region', { name: 'Gångjärn' })).toBeTruthy();
        expect(screen.getByRole('region', { name: 'Stolpe och smådelar' })).toBeTruthy();
        const input = screen.getByRole('textbox', { name: 'Antal Standard Singel' });
        expect(input.value).toBe('206');
        fireEvent.click(screen.getByRole('button', { name: 'Öka Standard Singel med 1' }));
        expect(input.value).toBe('207');
        fireEvent.change(input, { target: { value: '300' } });
        fireEvent.blur(input);
        expect(input.value).toBe('300');
        fireEvent.click(screen.getByRole('button', { name: 'Standard Singel: ej räknad' }));
        expect(screen.getByRole('button', { name: 'Standard Singel: räknad' }).getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(screen.getByRole('button', { name: 'Minska Standard Singel med 1' }));
        expect(input.value).toBe('299');
        expect(screen.getByRole('button', { name: 'Standard Singel: ej räknad' }).getAttribute('aria-pressed')).toBe('false');
    });

    it('separates Sektioner, Dörrar (980 / 1080 mm) and Hanar (1000 / 1100 mm) into dedicated sections', () => {
        render(<SectionsHarness />);

        const sectionsBlock = within(screen.getByRole('region', { name: 'Sektioner' }));
        expect(sectionsBlock.getByRole('region', { name: 'Sektion 700' })).toBeTruthy();
        expect(sectionsBlock.getByRole('region', { name: 'Sektion 1000' })).toBeTruthy();
        expect(sectionsBlock.getByRole('region', { name: 'Sektion 1200' })).toBeTruthy();
        expect(sectionsBlock.getByRole('region', { name: 'Sektion 980 special' })).toBeTruthy();
        expect(sectionsBlock.queryByText(/Dörr H/)).toBeNull();
        expect(sectionsBlock.queryByText(/Hane H/)).toBeNull();

        const doorsBlock = within(screen.getByRole('region', { name: 'Dörrar' }));
        const door980 = within(doorsBlock.getByRole('region', { name: 'Dörrar 980 mm' }));
        expect(door980.getByText('1000-öppning')).toBeTruthy();
        expect(door980.getByText('Dörr H (980 mm)')).toBeTruthy();
        expect(door980.getByText('Dörr V (980 mm)')).toBeTruthy();

        const door1080 = within(doorsBlock.getByRole('region', { name: 'Dörrar 1080 mm' }));
        expect(door1080.getByText('1100-öppning')).toBeTruthy();
        expect(door1080.getByText('Dörr H (1080 mm)')).toBeTruthy();
        expect(door1080.getByText('Dörr V (1080 mm)')).toBeTruthy();

        const hanarBlock = within(screen.getByRole('region', { name: 'Hanar' }));
        const hane1000 = within(hanarBlock.getByRole('region', { name: 'Hanar 1000 mm' }));
        expect(hane1000.getByText('Hane H')).toBeTruthy();
        expect(hane1000.getByText('Hane V')).toBeTruthy();

        const hane1100 = within(hanarBlock.getByRole('region', { name: 'Hanar 1100 mm' }));
        expect(hane1100.getByText('Hane H')).toBeTruthy();
        expect(hane1100.getByText('Hane V')).toBeTruthy();
    });

    it('reveals special door/hane sizes via the bottom picker and auto-displays sizes with existing special stock', () => {
        const initial = createDefaultInventoryData();
        initial.clickitup['1300'] = { sektion: 5, dorr_h: 2, dorr_v: 0, hane_h: 0, hane_v: 0 };
        render(<SectionsHarness initialInventory={initial} />);

        const specialBlock = within(screen.getByRole('region', { name: 'Specialdörrar och specialhanar' }));
        expect(specialBlock.getByRole('region', { name: 'Special 1300' })).toBeTruthy();
        expect(specialBlock.getByRole('textbox', { name: 'Antal Dörr H 1300' }).value).toBe('2');
        expect(specialBlock.queryByRole('region', { name: 'Special 1200' })).toBeNull();

        fireEvent.click(specialBlock.getByRole('button', { name: '+ Lägg till specialdörr / hane' }));
        fireEvent.click(specialBlock.getByRole('button', { name: '1200 mm' }));
        const special1200 = within(specialBlock.getByRole('region', { name: 'Special 1200' }));
        expect(special1200.getByText('Dörr H')).toBeTruthy();
        expect(special1200.getByText('Hane V')).toBeTruthy();

        fireEvent.click(special1200.getByRole('button', { name: 'Dölj' }));
        expect(specialBlock.queryByRole('region', { name: 'Special 1200' })).toBeNull();
    });

    it('tracks per-row counted toggles independently across Sektioner, Dörrar and Hanar', () => {
        render(<SectionsHarness />);
        const section1000 = within(screen.getByRole('region', { name: 'Sektion 1000' }));
        fireEvent.click(section1000.getByRole('button', { name: 'Öka Sektion 1000 med 1' }));
        expect(section1000.getByRole('textbox', { name: 'Antal Sektion 1000' }).value).toBe('1');
        fireEvent.click(section1000.getByRole('button', { name: 'Sektion 1000: ej räknad' }));
        expect(section1000.getByRole('button', { name: 'Sektion 1000: räknad' }).getAttribute('aria-pressed')).toBe('true');

        const door980 = within(screen.getByRole('region', { name: 'Dörrar 980 mm' }));
        fireEvent.click(door980.getByRole('button', { name: 'Dörr H (980 mm) 1000: ej räknad' }));
        expect(door980.getByText('1/2 räknade')).toBeTruthy();

        fireEvent.click(door980.getByRole('button', { name: 'Öka Dörr H (980 mm) 1000 med 1' }));
        expect(door980.getByRole('button', { name: 'Dörr H (980 mm) 1000: ej räknad' }).getAttribute('aria-pressed')).toBe('false');
        expect(section1000.getByRole('button', { name: 'Sektion 1000: räknad' }).getAttribute('aria-pressed')).toBe('true');
    });
});
