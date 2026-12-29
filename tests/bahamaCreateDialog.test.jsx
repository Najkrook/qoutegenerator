// @vitest-environment jsdom

import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const notificationMocks = vi.hoisted(() => ({
    notifyError: vi.fn()
}));

vi.mock('../src/services/notificationService', () => notificationMocks);

import { BahamaCreateDialog } from '../src/components/features/BahamaCreateDialog';
import { groupBahamaInventoryByStorageLocation } from '../src/services/bahamaStorageLocation';

function createItem(id, qrId, location) {
    return {
        qrId,
        id,
        type: 'Jumbrella',
        size: '4x4 Kvadrat',
        status: 'available',
        location,
        properties: { stativ: '7016', textil: '', fot: '', belysning: '', varme: '' },
        comment: '',
        createdAt: '2026-08-01T10:00:00.000Z',
        updatedAt: '2026-08-01T10:00:00.000Z',
        updatedByUid: '',
        updatedByEmail: ''
    };
}

function DialogHarness({ initialItems = [], initialLocation = null, defaultRack = 1, onClose = vi.fn(), onAdded = vi.fn() }) {
    const [items, setItems] = useState(initialItems);
    const grouping = groupBahamaInventoryByStorageLocation(items);

    return (
        <BahamaCreateDialog
            initialLocation={initialLocation}
            defaultRack={defaultRack}
            existingIds={items.map((item) => item.id)}
            grouping={grouping}
            onAdd={(item) => {
                setItems((prev) => [...prev, item]);
                onAdded(item);
            }}
            onClose={onClose}
        />
    );
}

afterEach(() => {
    cleanup();
});

beforeEach(() => {
    notificationMocks.notifyError.mockReset();
});

describe('BahamaCreateDialog', () => {
    it('auto-fills next BA-XXX ID and pre-filled slot from Tom plats, then closes on Lägg till', () => {
        const onClose = vi.fn();
        const onAdded = vi.fn();

        render(
            <DialogHarness
                initialItems={[createItem('BA-001', '11111111-1111-4111-8111-111111111111', 'Grenställ 1 våning 5 främre plats')]}
                initialLocation={{ rack: 1, floor: 5, depth: 'back' }}
                onClose={onClose}
                onAdded={onAdded}
            />
        );

        const idInput = screen.getByLabelText('Lager-ID');
        expect(idInput.value).toBe('BA-002');
        expect(within(screen.getByRole('group', { name: 'Typ' })).getByRole('button', { name: 'Jumbrella' }).getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByLabelText('Grenställ').value).toBe('1');
        expect(screen.getByLabelText('Våning').value).toBe('5');
        expect(screen.getByLabelText('Djup').value).toBe('back');

        fireEvent.click(within(screen.getByRole('group', { name: 'Stativ' })).getByRole('button', { name: '7016' }));
        fireEvent.click(within(screen.getByRole('group', { name: 'Fot' })).getByRole('button', { name: 'Tipping' }));
        fireEvent.change(screen.getByLabelText('Kommentar'), { target: { value: 'Ny leverans' } });

        fireEvent.click(screen.getByRole('button', { name: 'Lägg till' }));

        expect(onAdded).toHaveBeenCalledWith(expect.objectContaining({
            id: 'BA-002',
            type: 'Jumbrella',
            location: 'Grenställ 1 våning 5 bakre plats',
            properties: expect.objectContaining({
                stativ: '7016',
                fot: 'Tipping'
            }),
            comment: 'Ny leverans'
        }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('keeps properties, clears comment, increments BA-XXX and advances to the next empty rack slot on Lägg till & skapa en till', () => {
        const onClose = vi.fn();
        const onAdded = vi.fn();

        render(
            <DialogHarness
                initialLocation={{ rack: 1, floor: 5, depth: 'front' }}
                onClose={onClose}
                onAdded={onAdded}
            />
        );

        fireEvent.click(within(screen.getByRole('group', { name: 'Typ' })).getByRole('button', { name: 'Pure' }));
        fireEvent.change(screen.getByLabelText('Storlek'), { target: { value: '3x3' } });
        fireEvent.click(within(screen.getByRole('group', { name: 'Stativ' })).getByRole('button', { name: '9016' }));
        fireEvent.change(screen.getByLabelText('Kommentar'), { target: { value: 'Första röret' } });

        fireEvent.click(screen.getByRole('button', { name: 'Lägg till & skapa en till' }));

        expect(onClose).not.toHaveBeenCalled();
        expect(onAdded).toHaveBeenNthCalledWith(1, expect.objectContaining({
            id: 'BA-001',
            type: 'Pure',
            size: '3x3',
            location: 'Grenställ 1 våning 5 främre plats',
            properties: expect.objectContaining({ stativ: '9016' }),
            comment: 'Första röret'
        }));

        expect(screen.getByLabelText('Lager-ID').value).toBe('BA-002');
        expect(screen.getByLabelText('Storlek').value).toBe('3x3');
        expect(screen.getByLabelText('Kommentar').value).toBe('');
        expect(screen.getByLabelText('Grenställ').value).toBe('1');
        expect(screen.getByLabelText('Våning').value).toBe('5');
        expect(screen.getByLabelText('Djup').value).toBe('back');
        expect(screen.getByText('1 artikel tillagd i den här omgången')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Lägg till' }));

        expect(onAdded).toHaveBeenNthCalledWith(2, expect.objectContaining({
            id: 'BA-002',
            type: 'Pure',
            size: '3x3',
            location: 'Grenställ 1 våning 5 bakre plats',
            properties: expect.objectContaining({ stativ: '9016' }),
            comment: ''
        }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('falls back to Ej placerad when the current rack becomes full during Lägg till & skapa en till', () => {
        const nineItems = Array.from({ length: 5 }, (_, index) => index + 1)
            .flatMap((floor) => ['front', 'back'].map((depth) => ({ floor, depth })))
            .filter(({ floor, depth }) => !(floor === 1 && depth === 'back'))
            .map(({ floor, depth }, index) => createItem(
                `BA-00${index + 1}`,
                `00000000-0000-4000-8000-00000000000${index}`,
                `Grenställ 2 våning ${floor} ${depth === 'front' ? 'främre' : 'bakre'} plats`
            ));

        render(
            <DialogHarness
                initialItems={nineItems}
                initialLocation={{ rack: 2, floor: 1, depth: 'back' }}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Lägg till & skapa en till' }));

        const unplacedButton = within(screen.getByRole('group', { name: 'Typ av lagerplats' }))
            .getByRole('button', { name: 'Ej placerad' });
        expect(unplacedButton.getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByLabelText('Lager-ID').value).toBe('BA-011');
    });

    it('keeps custom free-text location when clicking Lägg till & skapa en till', () => {
        const onAdded = vi.fn();

        render(<DialogHarness onAdded={onAdded} />);

        fireEvent.click(within(screen.getByRole('group', { name: 'Typ av lagerplats' })).getByRole('button', { name: 'Annan plats' }));
        fireEvent.change(screen.getByLabelText('Annan lagerplats'), { target: { value: 'Utställning' } });

        fireEvent.click(screen.getByRole('button', { name: 'Lägg till & skapa en till' }));
        expect(screen.getByLabelText('Annan lagerplats').value).toBe('Utställning');

        fireEvent.click(screen.getByRole('button', { name: 'Lägg till' }));
        expect(onAdded).toHaveBeenNthCalledWith(1, expect.objectContaining({ id: 'BA-001', location: 'Utställning' }));
        expect(onAdded).toHaveBeenNthCalledWith(2, expect.objectContaining({ id: 'BA-002', location: 'Utställning' }));
    });

    it('confirms matching Storlek and Textil suggestions with Tab without overwriting empty or custom values', () => {
        render(<DialogHarness />);

        const sizeInput = screen.getByLabelText('Storlek');
        fireEvent.focus(sizeInput);
        fireEvent.change(sizeInput, { target: { value: '5' } });
        fireEvent.keyDown(sizeInput, { key: 'Tab' });
        expect(sizeInput.value).toBe('5x5 Kvadrat');

        const textileInput = screen.getByLabelText('Textil');
        fireEvent.focus(textileInput);
        fireEvent.keyDown(textileInput, { key: 'Tab' });
        expect(textileInput.value).toBe('');

        fireEvent.focus(textileInput);
        fireEvent.change(textileInput, { target: { value: '9947' } });
        fireEvent.keyDown(textileInput, { key: 'Tab' });
        expect(textileInput.value).toBe('9947 - mushroom');

        fireEvent.focus(textileInput);
        fireEvent.change(textileInput, { target: { value: 'Egen specialduk' } });
        fireEvent.keyDown(textileInput, { key: 'Tab' });
        expect(textileInput.value).toBe('Egen specialduk');
    });
});
