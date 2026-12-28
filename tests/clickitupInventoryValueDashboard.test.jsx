// @vitest-environment jsdom

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthContext } from '../src/store/AuthContext';
import { ClickitupInventoryValueDashboard } from '../src/components/features/ClickitupInventoryValueDashboard';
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

function renderDashboard({ canViewEverything = true, inventoryData = createDefaultInventoryData(), cloudInventoryData = createDefaultInventoryData() } = {}) {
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
            <ClickitupInventoryValueDashboard
                inventoryData={inventoryData}
                cloudInventoryData={cloudInventoryData}
            />
        </AuthContext.Provider>
    );
}

describe('ClickitupInventoryValueDashboard', () => {
    it('renders nothing for non-admin users and skips fetching internal margins', () => {
        const { container } = renderDashboard({ canViewEverything: false });
        expect(container.firstChild).toBeNull();
        expect(marginServiceMocks.getQuoteMarginSettings).not.toHaveBeenCalled();
    });

    it('shows glass cost value after 32% margin, retail secondary value, separate stickfötter card and expandable size table', async () => {
        const inventory = createDefaultInventoryData();
        inventory.clickitup = {
            '1000': { sektion: 2, dorr_h: 1, dorr_v: 0, hane_h: 0, hane_v: 0 }
        };
        inventory.clickitupAccessories = {
            stickfot_std_singel: 10,
            stolpe: 5
        };

        renderDashboard({ inventoryData: inventory, cloudInventoryData: inventory });

        const region = screen.getByRole('region', { name: 'ClickitUp lagervärde' });
        const glassRetail = (2 * 12038) + 17836;
        const glassCost = Math.round(glassRetail * 0.68).toLocaleString('sv-SE');
        const glassRetailText = Math.round(glassRetail).toLocaleString('sv-SE');
        const accessoryRetail = 10 * 222;
        const accessoryCost = Math.round(accessoryRetail * 0.68).toLocaleString('sv-SE');

        expect(region.textContent).toContain(`${glassCost} kr`);
        expect(region.textContent).toContain(`Rek. ut till kund: ${glassRetailText} kr`);
        expect(region.textContent).toContain('Inköpsvärde (−32% marginal)');
        expect(region.textContent).toContain('Tillbehör · Stickfötter');
        expect(region.textContent).toContain(`${accessoryCost} kr`);
        expect(region.textContent).toContain('10 st stickfötter med katalogpris');
        expect(region.textContent).toContain('5 st övriga tillbehör');

        fireEvent.click(screen.getByRole('button', { name: /Visa värde per storlek/ }));
        expect(screen.getByRole('table')).toBeTruthy();
        expect(screen.getByText('1000 mm')).toBeTruthy();

        await waitFor(() => {
            expect(marginServiceMocks.getQuoteMarginSettings).toHaveBeenCalledTimes(1);
        });
    });

    it('applies custom ClickitUp margin fetched from marginSettingsService and displays unsaved delta', async () => {
        marginServiceMocks.getQuoteMarginSettings.mockResolvedValue({
            marginsByLine: { BaHaMa: 40, ClickitUp: 35, Fiesta: 30 },
            updatedAt: 1700000000000,
            updatedBy: 'admin@example.com',
            updatedByUid: 'admin-1'
        });

        const cloud = createDefaultInventoryData();
        const local = createDefaultInventoryData();
        local.clickitup = {
            '1000': { sektion: 1, dorr_h: 0, dorr_v: 0, hane_h: 0, hane_v: 0 }
        };

        renderDashboard({ inventoryData: local, cloudInventoryData: cloud });

        const expectedAt35 = Math.round(12038 * 0.65).toLocaleString('sv-SE');
        await waitFor(() => {
            expect(screen.getByText('Inköpsvärde (−35% marginal)')).toBeTruthy();
        });
        expect(screen.getByRole('region', { name: 'ClickitUp lagervärde' }).textContent).toContain(`Osparat +${expectedAt35} kr`);
    });
});
