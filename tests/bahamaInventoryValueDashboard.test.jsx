// @vitest-environment jsdom

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthContext } from '../src/store/AuthContext';
import { BahamaInventoryValueDashboard } from '../src/components/features/BahamaInventoryValueDashboard';
import { createDefaultInventoryData } from '../src/views/inventoryData';

const marginServiceMocks = vi.hoisted(() => ({
    getQuoteMarginSettings: vi.fn()
}));

vi.mock('../src/services/marginSettingsService', async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        marginSettingsService: {
            ...actual.marginSettingsService,
            getQuoteMarginSettings: marginServiceMocks.getQuoteMarginSettings
        }
    };
});

function makeItem(overrides = {}) {
    return {
        qrId: '11111111-1111-4111-8111-111111111111',
        id: 'BA-001',
        type: 'Jumbrella',
        size: '4x4 Kvadrat',
        status: 'available',
        location: 'Grenställ 1 våning 5 främre plats',
        properties: {
            stativ: '7016',
            textil: '9947 - mushroom',
            fot: '',
            belysning: '',
            varme: ''
        },
        comment: '',
        createdAt: '2026-08-01T10:00:00.000Z',
        updatedAt: '2026-08-01T10:00:00.000Z',
        updatedByUid: 'admin-1',
        updatedByEmail: 'admin@example.com',
        ...overrides
    };
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

beforeEach(() => {
    marginServiceMocks.getQuoteMarginSettings.mockResolvedValue({
        marginsByLine: { BaHaMa: 40, ClickitUp: 32, Fiesta: 30 },
        updatedAt: 0,
        updatedBy: '',
        updatedByUid: ''
    });
});

function renderDashboard({
    canViewEverything = true,
    inventoryData = createDefaultInventoryData(),
    cloudInventoryData = createDefaultInventoryData(),
    defaultExchangeRate = 12.2
} = {}) {
    return render(
        <AuthContext.Provider value={{
            user: { uid: 'admin-1', email: 'admin@example.com' },
            loading: false,
            accessLevel: canViewEverything ? 'full' : 'quote-only',
            canViewEverything,
            canStartQuote: true,
            canAccessSketch: canViewEverything,
            canAccessQuoteHistory: true,
            canExportSketchToQuote: canViewEverything,
            login: vi.fn(),
            logout: vi.fn(),
            retailer: null,
            isRetailer: false
        }}>
            <BahamaInventoryValueDashboard
                inventoryData={inventoryData}
                cloudInventoryData={cloudInventoryData}
                defaultExchangeRate={defaultExchangeRate}
            />
        </AuthContext.Provider>
    );
}

describe('BahamaInventoryValueDashboard', () => {
    it('renders nothing for non-admin users and skips fetching internal margins', () => {
        const { container } = renderDashboard({ canViewEverything: false });
        expect(container.firstChild).toBeNull();
        expect(marginServiceMocks.getQuoteMarginSettings).not.toHaveBeenCalled();
    });

    it('shows cost value after 40% margin, muted retail value, model cards, separate used card and expandable parasol table', async () => {
        const inventory = createDefaultInventoryData();
        inventory.bahamaV2 = [
            makeItem({
                qrId: '11111111-1111-4111-8111-111111111111',
                id: 'BA-001',
                type: 'Jumbrella',
                size: '4x4 Kvadrat',
                properties: { stativ: 'Oak', textil: '', fot: 'Tipping', belysning: 'Classic', varme: 'Premod' }
            }),
            makeItem({
                qrId: '22222222-2222-4222-8222-222222222222',
                id: 'BA-002',
                type: 'Pure',
                size: '3x3',
                status: 'used',
                properties: { stativ: '7016', textil: '9947 - mushroom', fot: '', belysning: '', varme: '' }
            }),
            makeItem({
                qrId: '33333333-3333-4333-8333-333333333333',
                id: 'BA-003',
                type: 'XL',
                size: '5x5 Kvadrat',
                status: 'sold',
                properties: { stativ: '7016', textil: '9947 - mushroom', fot: '', belysning: '', varme: '' }
            })
        ];

        renderDashboard({ inventoryData: inventory, cloudInventoryData: inventory, defaultExchangeRate: 10 });

        const region = screen.getByRole('region', { name: 'BaHaMa lagervärde' });
        const activeEur = 3120 - 1260 + 1550 + 660 + 690;
        const activeRetailSek = Math.round(activeEur * 10).toLocaleString('sv-SE');
        const activeCostSek = Math.round(activeEur * 10 * 0.6).toLocaleString('sv-SE');
        const usedCostSek = Math.round(1740 * 10 * 0.6).toLocaleString('sv-SE');

        expect(region.textContent).toContain(`${activeCostSek} kr`);
        expect(region.textContent).toContain(`Rek. ut till kund: ${activeRetailSek} kr`);
        expect(region.textContent).toContain('Inköpsvärde (−40% marginal)');
        expect(region.textContent).toContain('Begagnat · Referensvärde');
        expect(region.textContent).toContain(`${usedCostSek} kr`);
        expect(region.textContent).toContain('1 st utan textilduk');
        expect(region.textContent).toContain('1 st sålda parasoller ingår inte');

        fireEvent.click(screen.getByRole('button', { name: /Visa värdering per parasoll \(2\)/ }));
        const table = screen.getByRole('table');
        expect(table.textContent).toContain('BA-001');
        expect(table.textContent).toContain('−Duk');
        expect(table.textContent).toContain('+Premod');
        expect(table.textContent).toContain('+Classic');
        expect(table.textContent).toContain('+Oak');
        expect(table.textContent).toContain('BA-002');
        expect(table.textContent).not.toContain('BA-003');

        const rateInput = screen.getByLabelText('EUR-kurs i SEK');
        fireEvent.change(rateInput, { target: { value: '12' } });
        const updatedCostSek = Math.round(activeEur * 12 * 0.6).toLocaleString('sv-SE');
        expect(region.textContent).toContain(`${updatedCostSek} kr`);

        await waitFor(() => {
            expect(marginServiceMocks.getQuoteMarginSettings).toHaveBeenCalledTimes(1);
        });
    });

    it('applies custom BaHaMa margin fetched from marginSettingsService and displays unsaved delta', async () => {
        marginServiceMocks.getQuoteMarginSettings.mockResolvedValue({
            marginsByLine: { BaHaMa: 45, ClickitUp: 32, Fiesta: 30 },
            updatedAt: 1700000000000,
            updatedBy: 'admin@example.com',
            updatedByUid: 'admin-1'
        });

        const cloud = createDefaultInventoryData();
        const local = createDefaultInventoryData();
        local.bahamaV2 = [makeItem({ type: 'Jumbrella', size: '4x4 Kvadrat' })];

        renderDashboard({ inventoryData: local, cloudInventoryData: cloud, defaultExchangeRate: 10 });

        const expectedAt45 = Math.round(3120 * 10 * 0.55).toLocaleString('sv-SE');
        await waitFor(() => {
            expect(screen.getByText('Inköpsvärde (−45% marginal)')).toBeTruthy();
        });
        expect(screen.getByRole('region', { name: 'BaHaMa lagervärde' }).textContent).toContain(`Osparat +${expectedAt45} kr`);
    });

    it('invokes onSelectItem when clicking a parasol row or Lager-ID button in the valuation table', () => {
        const onSelectItem = vi.fn();
        const inventory = createDefaultInventoryData();
        inventory.bahamaV2 = [
            makeItem({ qrId: '11111111-1111-4111-8111-111111111111', id: 'BA-001' }),
            makeItem({ qrId: '22222222-2222-4222-8222-222222222222', id: 'BA-002', type: 'Pure', size: '3x3' })
        ];

        render(
            <AuthContext.Provider value={{
                user: { uid: 'admin-1', email: 'admin@example.com' },
                loading: false,
                accessLevel: 'full',
                canViewEverything: true,
                canStartQuote: true,
                canAccessSketch: true,
                canAccessQuoteHistory: true,
                canExportSketchToQuote: true,
                login: vi.fn(),
                logout: vi.fn(),
                retailer: null,
                isRetailer: false
            }}>
                <BahamaInventoryValueDashboard
                    inventoryData={inventory}
                    cloudInventoryData={inventory}
                    selectedItemQrId="11111111-1111-4111-8111-111111111111"
                    onSelectItem={onSelectItem}
                />
            </AuthContext.Provider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Visa värdering per parasoll \(2\)/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Öppna och redigera BA-002' }));
        expect(onSelectItem).toHaveBeenCalledTimes(1);
        expect(onSelectItem).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222');
        expect(screen.getByRole('region', { name: 'BaHaMa lagervärde' }).textContent).toContain('One');
    });

    it('supports inline editing and resetting manualValueSek directly in the valuation table', () => {
        const onUpdateManualValue = vi.fn();
        const inventory = createDefaultInventoryData();
        inventory.bahamaV2 = [
            makeItem({
                qrId: '11111111-1111-4111-8111-111111111111',
                id: 'BA-021',
                type: 'outSide',
                size: '4x4'
            }),
            makeItem({
                qrId: '22222222-2222-4222-8222-222222222222',
                id: 'BA-014',
                type: 'Jumbrella',
                size: '4x4 Kvadrat',
                status: 'used',
                manualValueSek: 8000
            })
        ];

        render(
            <AuthContext.Provider value={{
                user: { uid: 'admin-1', email: 'admin@example.com' },
                loading: false,
                accessLevel: 'full',
                canViewEverything: true,
                canStartQuote: true,
                canAccessSketch: true,
                canAccessQuoteHistory: true,
                canExportSketchToQuote: true,
                login: vi.fn(),
                logout: vi.fn(),
                retailer: null,
                isRetailer: false
            }}>
                <BahamaInventoryValueDashboard
                    inventoryData={inventory}
                    cloudInventoryData={inventory}
                    onUpdateManualValue={onUpdateManualValue}
                />
            </AuthContext.Provider>
        );

        expect(screen.getByRole('region', { name: 'BaHaMa lagervärde' }).textContent)
            .toContain('1 st med manuellt justerat lagervärde.');

        fireEvent.click(screen.getByRole('button', { name: /Visa värdering per parasoll \(2\)/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Justera värde för BA-021' }));

        const valueInput = screen.getByLabelText('Eget lagervärde i SEK för BA-021');
        fireEvent.change(valueInput, { target: { value: '25000' } });
        fireEvent.keyDown(valueInput, { key: 'Enter' });
        expect(onUpdateManualValue).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111', 25000);

        fireEvent.click(screen.getByRole('button', { name: 'Återställ katalogvärde för BA-014' }));
        expect(onUpdateManualValue).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222', null);
    });
});
