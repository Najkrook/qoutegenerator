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
    toggleClickitupFieldCounted,
    toggleClickitupSizeCounted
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
        onToggleSizeCounted={(size, fields) => setInventory((current) => toggleClickitupSizeCounted(current, size, fields))}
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

    it('shows parenthetical door/hane dimensions on 1000 and 1100 and keeps 700 and 980 special unchanged', () => {
        render(<SectionsHarness />);

        const card1000 = within(screen.getByRole('region', { name: 'Storlek 1000' }));
        expect(card1000.getByText('Sektion')).toBeTruthy();
        expect(card1000.getByText('Dörr H (980 mm)')).toBeTruthy();
        expect(card1000.getByText('Dörr V (980 mm)')).toBeTruthy();
        expect(card1000.getByText('Hane H (980 mm)')).toBeTruthy();
        expect(card1000.getByText('Hane V (980 mm)')).toBeTruthy();

        const card1100 = within(screen.getByRole('region', { name: 'Storlek 1100' }));
        expect(card1100.getByText('Sektion')).toBeTruthy();
        expect(card1100.getByText('Dörr H (1080 mm)')).toBeTruthy();
        expect(card1100.getByText('Dörr V (1080 mm)')).toBeTruthy();
        expect(card1100.getByText('Hane H (1080 mm)')).toBeTruthy();
        expect(card1100.getByText('Hane V (1080 mm)')).toBeTruthy();

        const card700 = within(screen.getByRole('region', { name: 'Storlek 700' }));
        expect(card700.getByText('Dörr H')).toBeTruthy();
        expect(card700.getByText('Hane V')).toBeTruthy();

        const cardSpecial = within(screen.getByRole('region', { name: 'Storlek 980 special' }));
        expect(cardSpecial.getByText('Dörr H')).toBeTruthy();
        expect(cardSpecial.getByText('Hane V')).toBeTruthy();
    });

    it('hides door/hane fields on 1200+ behind a special toggle and auto-expands when special stock exists', () => {
        const initial = createDefaultInventoryData();
        initial.clickitup['1300'] = { sektion: 5, dorr_h: 2, dorr_v: 0, hane_h: 0, hane_v: 0 };
        render(<SectionsHarness initialInventory={initial} />);

        const card1200 = within(screen.getByRole('region', { name: 'Storlek 1200' }));
        expect(card1200.getByText('Sektion')).toBeTruthy();
        expect(card1200.queryByText('Dörr H')).toBeNull();
        expect(card1200.queryByRole('button', { name: /Storlek 1200:/ })).toBeNull();

        fireEvent.click(card1200.getByRole('button', { name: '+ Special (dörr/hane)' }));
        expect(card1200.getByText('Dörr H')).toBeTruthy();
        expect(card1200.getByText('Hane V')).toBeTruthy();
        expect(card1200.getByRole('button', { name: 'Dölj special' })).toBeTruthy();

        fireEvent.click(card1200.getByRole('button', { name: 'Dölj special' }));
        expect(card1200.queryByText('Dörr H')).toBeNull();

        const card1300 = within(screen.getByRole('region', { name: 'Storlek 1300' }));
        expect(card1300.getByText('Dörr H')).toBeTruthy();
        expect(card1300.getByRole('textbox', { name: 'Antal Dörr H 1300' }).value).toBe('2');
        expect(card1300.queryByRole('button', { name: 'Dölj special' })).toBeNull();
    });

    it('supports per-part counted buttons alongside whole-size toggle without clearing unrelated parts', () => {
        render(<SectionsHarness />);
        const card = within(screen.getByRole('region', { name: 'Storlek 1000' }));

        fireEvent.click(card.getByRole('button', { name: 'Öka Sektion 1000 med 1' }));
        expect(card.getByRole('textbox', { name: 'Antal Sektion 1000' }).value).toBe('1');

        fireEvent.click(card.getByRole('button', { name: 'Sektion 1000: ej räknad' }));
        expect(card.getByRole('button', { name: 'Sektion 1000: räknad' }).getAttribute('aria-pressed')).toBe('true');
        expect(card.getByText('1/5 räknade')).toBeTruthy();

        fireEvent.click(card.getByRole('button', { name: 'Öka Dörr H (980 mm) 1000 med 1' }));
        expect(card.getByRole('button', { name: 'Sektion 1000: räknad' }).getAttribute('aria-pressed')).toBe('true');

        fireEvent.click(card.getByRole('button', { name: 'Storlek 1000: ej räknad' }));
        expect(card.getByRole('button', { name: 'Storlek 1000: räknad' }).getAttribute('aria-pressed')).toBe('true');
        expect(card.getByRole('button', { name: 'Dörr H (980 mm) 1000: räknad' }).getAttribute('aria-pressed')).toBe('true');

        fireEvent.click(card.getByRole('button', { name: 'Öka Dörr H (980 mm) 1000 med 1' }));
        expect(card.getByRole('button', { name: 'Dörr H (980 mm) 1000: ej räknad' }).getAttribute('aria-pressed')).toBe('false');
        expect(card.getByRole('button', { name: 'Sektion 1000: räknad' }).getAttribute('aria-pressed')).toBe('true');
        expect(card.getByText('4/5 räknade')).toBeTruthy();
        expect(card.getByRole('button', { name: 'Storlek 1000: ej räknad' })).toBeTruthy();
    });
});
