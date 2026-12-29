// @vitest-environment jsdom

import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const notificationMocks = vi.hoisted(() => ({
    notifyError: vi.fn()
}));

vi.mock('../src/services/notificationService', () => notificationMocks);

import { InventoryItemModal } from '../src/components/features/InventoryItemModal';
import { groupBahamaInventoryByStorageLocation } from '../src/services/bahamaStorageLocation';

const mountedRoots = [];

async function renderModal(props = {}) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const onDelete = vi.fn();

    await act(async () => {
        root.render(
            <InventoryItemModal
                item={null}
                mode="create"
                existingIds={[]}
                onSave={onSave}
                onDelete={onDelete}
                onCancel={onCancel}
                {...props}
            />
        );
        await Promise.resolve();
    });

    mountedRoots.push({ root, container });
    return { container, onSave, onCancel, onDelete };
}

function setInputValue(input, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

function setSelectValue(select, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    setter.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
}

async function openOptionsForInput(input) {
    await act(async () => {
        input.focus();
        input.dispatchEvent(new Event('focus', { bubbles: true }));
        await Promise.resolve();
    });

    return Array.from(input.parentElement.querySelectorAll('[role="option"]')).map((option) => option.textContent);
}

async function openPopupRowsForInput(input) {
    await act(async () => {
        input.focus();
        input.dispatchEvent(new Event('focus', { bubbles: true }));
        await Promise.resolve();
    });

    return Array.from(input.parentElement.querySelectorAll('[role="listbox"] > *')).map((row) => row.textContent);
}

function findGroupButton(container, groupLabel, buttonText) {
    const group = container.querySelector(`[role="group"][aria-label="${groupLabel}"]`);
    return Array.from(group.querySelectorAll('button')).find((button) => button.textContent === buttonText);
}

afterEach(() => {
    while (mountedRoots.length > 0) {
        const mounted = mountedRoots.pop();
        act(() => {
            mounted.root.unmount();
        });
        mounted.container.remove();
    }
});

beforeEach(() => {
    notificationMocks.notifyError.mockReset();
});

describe('InventoryItemModal', () => {
    it('shows a notification instead of alert when ID is missing', async () => {
        const { container, onSave } = await renderModal();
        const form = container.querySelector('form');

        await act(async () => {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            await Promise.resolve();
        });

        expect(notificationMocks.notifyError).toHaveBeenCalledWith('Du måste ange ett lager-ID.');
        expect(onSave).not.toHaveBeenCalled();
    });

    it('trims and saves BaHaMa V2 inventory fields including custom legacy location text', async () => {
        const { container, onSave } = await renderModal({
            item: {
                qrId: '11111111-1111-4111-8111-111111111111',
                id: ' BA-001 ',
                type: ' Parasoll ',
                size: ' 4x4 ',
                status: 'reserved',
                location: ' Grenställ 3 ',
                properties: {
                    stativ: ' RAL 7016 ',
                    textil: ' 9947 - mushroom ',
                    fot: ' Tipping ',
                    belysning: ' Classic ',
                    varme: ' Heaters '
                },
                comment: ' Reserverad ',
                createdAt: '2026-06-01T10:00:00.000Z',
                updatedAt: '2026-06-01T10:00:00.000Z',
                updatedByUid: '',
                updatedByEmail: ''
            },
            mode: 'edit',
            existingIds: [' BA-001 ']
        });
        const form = container.querySelector('form');

        await act(async () => {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            await Promise.resolve();
        });

        expect(onSave).toHaveBeenCalledWith({
            qrId: '11111111-1111-4111-8111-111111111111',
            id: 'BA-001',
            type: 'Parasoll',
            size: '4x4',
            status: 'reserved',
            location: 'Grenställ 3',
            properties: {
                stativ: 'RAL 7016',
                textil: '9947 - mushroom',
                fot: 'Tipping',
                belysning: 'Classic',
                varme: 'Heaters'
            },
            comment: 'Reserverad',
            createdAt: '2026-06-01T10:00:00.000Z',
            updatedAt: '2026-06-01T10:00:00.000Z',
            updatedByUid: '',
            updatedByEmail: ''
        }, ' BA-001 ');
    });

    it('validates that lager-ID is unique', async () => {
        const { container, onSave } = await renderModal({
            item: {
                qrId: '11111111-1111-4111-8111-111111111111',
                id: 'BA-001',
                type: '',
                size: '',
                status: 'available',
                location: '',
                properties: { stativ: '', textil: '', fot: '', belysning: '', varme: '' },
                comment: '',
                createdAt: '2026-06-01T10:00:00.000Z',
                updatedAt: '2026-06-01T10:00:00.000Z',
                updatedByUid: '',
                updatedByEmail: ''
            },
            mode: 'edit',
            existingIds: ['BA-001', 'BA-002']
        });
        const idInput = container.querySelector('input[aria-label="Lager-ID"]');
        const form = container.querySelector('form');

        await act(async () => {
            setInputValue(idInput, 'BA-002');
            await Promise.resolve();
        });

        await act(async () => {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            await Promise.resolve();
        });

        expect(notificationMocks.notifyError).toHaveBeenCalledWith('Lager-ID måste vara unikt.');
        expect(onSave).not.toHaveBeenCalled();
    });

    it('offers 1-click quick-select pills and free-text fallback alongside grouped textile presets', async () => {
        const { container, onSave } = await renderModal();
        const idInput = container.querySelector('input[aria-label="Lager-ID"]');
        const textileInput = container.querySelector('input[aria-label="Textil"]');
        const form = container.querySelector('form');

        expect(findGroupButton(container, 'Typ', 'Pure')).toBeTruthy();
        expect(findGroupButton(container, 'Typ', 'Jumbrella')).toBeTruthy();
        expect(findGroupButton(container, 'Typ', 'XL')).toBeTruthy();
        expect(await openOptionsForInput(textileInput)).toContain('9947 - mushroom');
        expect(await openOptionsForInput(textileInput)).toContain('2821 - Silver');
        expect(await openPopupRowsForInput(textileInput)).toEqual(expect.arrayContaining([
            '--- BETEX 05 ---',
            '--- AKRYL ---'
        ]));

        await act(async () => {
            setInputValue(idInput, 'BA-FRI');
            findGroupButton(container, 'Typ', 'Annan…').click();
            findGroupButton(container, 'Stativ', '7016').click();
            setInputValue(textileInput, 'Custom textil');
            await Promise.resolve();
        });

        const customTypeInput = container.querySelector('input[aria-label="Typ (eget värde)"]');
        await act(async () => {
            setInputValue(customTypeInput, 'Specialmodell');
            await Promise.resolve();
        });

        await act(async () => {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            await Promise.resolve();
        });

        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
            id: 'BA-FRI',
            type: 'Specialmodell',
            properties: expect.objectContaining({
                stativ: '7016',
                textil: 'Custom textil'
            })
        }), null);
    });

    it('saves canonical rack locations and custom free-text locations from the structured picker', async () => {
        const { container, onSave } = await renderModal();
        const idInput = container.querySelector('input[aria-label="Lager-ID"]');
        const form = container.querySelector('form');

        await act(async () => {
            setInputValue(idInput, 'BA-003');
            findGroupButton(container, 'Typ av lagerplats', 'Grenställ').click();
            await Promise.resolve();
        });

        const rackSelect = container.querySelector('select[aria-label="Grenställ"]');
        const floorSelect = container.querySelector('select[aria-label="Våning"]');
        const depthSelect = container.querySelector('select[aria-label="Djup"]');

        await act(async () => {
            setSelectValue(rackSelect, '3');
            setSelectValue(floorSelect, '4');
            setSelectValue(depthSelect, 'back');
            await Promise.resolve();
        });

        await act(async () => {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            await Promise.resolve();
        });

        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
            id: 'BA-003',
            location: 'Grenställ 3 våning 4 bakre plats'
        }), null);

        await act(async () => {
            findGroupButton(container, 'Typ av lagerplats', 'Annan plats').click();
            await Promise.resolve();
        });

        const customLocationInput = container.querySelector('input[aria-label="Annan lagerplats"]');
        await act(async () => {
            setInputValue(customLocationInput, 'Utställning');
            await Promise.resolve();
        });

        await act(async () => {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            await Promise.resolve();
        });

        expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({
            id: 'BA-003',
            location: 'Utställning'
        }), null);
    });

    it('blocks saving onto an already occupied storage slot', async () => {
        const existingItem = {
            qrId: '22222222-2222-4222-8222-222222222222',
            id: 'BA-001',
            type: 'Jumbrella',
            size: '4x4',
            status: 'available',
            location: 'Grenställ 1 våning 5 främre plats',
            properties: { stativ: '7016', textil: '', fot: '', belysning: '', varme: '' },
            comment: '',
            createdAt: '2026-06-01T10:00:00.000Z',
            updatedAt: '2026-06-01T10:00:00.000Z',
            updatedByUid: '',
            updatedByEmail: ''
        };
        const grouping = groupBahamaInventoryByStorageLocation([existingItem]);
        const { container, onSave } = await renderModal({
            grouping,
            existingIds: ['BA-001']
        });
        const idInput = container.querySelector('input[aria-label="Lager-ID"]');
        const form = container.querySelector('form');

        await act(async () => {
            setInputValue(idInput, 'BA-002');
            findGroupButton(container, 'Typ av lagerplats', 'Grenställ').click();
            await Promise.resolve();
        });

        const floorSelect = container.querySelector('select[aria-label="Våning"]');
        const depthSelect = container.querySelector('select[aria-label="Djup"]');
        await act(async () => {
            setSelectValue(floorSelect, '5');
            setSelectValue(depthSelect, 'front');
            await Promise.resolve();
        });

        expect(container.textContent).toContain('Upptagen av BA-001');

        await act(async () => {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            await Promise.resolve();
        });

        expect(notificationMocks.notifyError).toHaveBeenCalledWith('Platsen används redan av BA-001. Välj en ledig plats.');
        expect(onSave).not.toHaveBeenCalled();
    });

    it('updates size presets from the selected parasol type without clearing the current size', async () => {
        const { container } = await renderModal({
            item: {
                qrId: '11111111-1111-4111-8111-111111111111',
                id: 'BA-001',
                type: 'Pure',
                size: 'Fri storlek',
                status: 'available',
                location: '',
                properties: { stativ: '', textil: '', fot: '', belysning: '', varme: '' },
                comment: '',
                createdAt: '2026-06-01T10:00:00.000Z',
                updatedAt: '2026-06-01T10:00:00.000Z',
                updatedByUid: '',
                updatedByEmail: ''
            },
            mode: 'edit'
        });
        const sizeInput = container.querySelector('input[aria-label="Storlek"]');

        expect(sizeInput.value).toBe('Fri storlek');
        expect(await openOptionsForInput(sizeInput)).toContain('2x2');
        expect(await openOptionsForInput(sizeInput)).not.toContain('7x7 Kvadrat');
        expect(await openPopupRowsForInput(sizeInput)).toEqual(expect.arrayContaining([
            '--- KVADRAT ---',
            '--- RUNDA ---',
            '--- REKTANGEL ---'
        ]));

        await act(async () => {
            findGroupButton(container, 'Typ', 'XL').click();
            await Promise.resolve();
        });

        expect(sizeInput.value).toBe('Fri storlek');
        expect(await openOptionsForInput(sizeInput)).toContain('7x7 Kvadrat');
        expect(await openOptionsForInput(sizeInput)).not.toContain('2x2');
    });

    it('allows setting and clearing an optional manualValueSek override in the inspector', async () => {
        const { container, onSave } = await renderModal({
            item: {
                qrId: '11111111-1111-4111-8111-111111111111',
                id: 'BA-014',
                type: 'Jumbrella',
                size: '4x4 Kvadrat',
                status: 'used',
                location: '',
                properties: { stativ: '7016', textil: '', fot: '', belysning: '', varme: '' },
                comment: '',
                createdAt: '2026-06-01T10:00:00.000Z',
                updatedAt: '2026-06-01T10:00:00.000Z',
                updatedByUid: '',
                updatedByEmail: ''
            },
            mode: 'edit',
            existingIds: ['BA-014']
        });

        const manualInput = container.querySelector('input[aria-label="Eget lagervärde i SEK"]');
        const form = container.querySelector('form');

        await act(async () => {
            setInputValue(manualInput, '18500');
            await Promise.resolve();
        });

        await act(async () => {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            await Promise.resolve();
        });

        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
            id: 'BA-014',
            manualValueSek: 18500
        }), 'BA-014');

        const clearButton = Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Rensa');
        await act(async () => {
            clearButton.click();
            await Promise.resolve();
        });

        await act(async () => {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            await Promise.resolve();
        });

        const lastSaved = onSave.mock.calls.at(-1)[0];
        expect(lastSaved.manualValueSek).toBeUndefined();
    });
});
