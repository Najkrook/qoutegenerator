// @vitest-environment jsdom

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AppShell } from '../src/components/layout/AppShell';
import { AuthContext } from '../src/store/AuthContext';
import { QuoteContext } from '../src/store/QuoteContext';
import { createInitialQuoteState } from '../src/store/quoteStateSchema';

const subscribeQuoteCrmLink = vi.hoisted(() => vi.fn());

vi.mock('../src/services/quoteRepositoryClient', async (importOriginal) => ({
    ...await importOriginal(),
    subscribeQuoteCrmLink
}));

function LocationProbe() {
    const location = useLocation();
    return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function createAuth(overrides = {}) {
    return {
        user: { uid: 'user-1', email: 'user@example.com' },
        loading: false,
        accessLevel: 'quote-only',
        canViewEverything: false,
        canStartQuote: true,
        canAccessSketch: false,
        canAccessQuoteHistory: true,
        canExportSketchToQuote: false,
        login: vi.fn(),
        logout: vi.fn(async () => {}),
        retailer: null,
        isRetailer: false,
        ...overrides
    };
}

function renderHeader({
    auth = createAuth(),
    route = '/',
    state = createInitialQuoteState(),
    dispatch = vi.fn()
} = {}) {
    const renderShell = (quoteState, detachedFromSourceQuote = false) => (
        <MemoryRouter initialEntries={[route]}>
            <AuthContext.Provider value={auth}>
                <QuoteContext.Provider value={{ state: quoteState, dispatch, detachedFromSourceQuote }}>
                    <AppShell ownerUid={auth.user?.uid}>
                        <LocationProbe />
                    </AppShell>
                </QuoteContext.Provider>
            </AuthContext.Provider>
        </MemoryRouter>
    );
    const result = render(renderShell(state));

    return {
        ...result,
        dispatch,
        rerenderQuote: (quoteState, detachedFromSourceQuote = false) => {
            result.rerender(renderShell(quoteState, detachedFromSourceQuote));
        }
    };
}

describe('AppShell navigation', () => {
    beforeEach(() => {
        subscribeQuoteCrmLink.mockReset().mockReturnValue(() => {});
        Object.defineProperty(window, 'requestAnimationFrame', {
            configurable: true,
            value: (callback) => {
                callback();
                return 1;
            }
        });
    });

    afterEach(() => {
        cleanup();
        document.body.style.overflow = '';
    });

    it('shows only the navigation groups available to a quote-only user', () => {
        renderHeader();

        expect(screen.getByRole('button', { name: 'Ny offert' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Prislista' }).getAttribute('href')).toBe('/price-list');
        expect(screen.getByRole('link', { name: 'Offerter' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Mer' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'CRM' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'Lager' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'Skiss' })).toBeNull();
    });

    it('shows admin and retailer destinations only for the matching role', () => {
        const admin = renderHeader({
            auth: createAuth({
                accessLevel: 'full',
                canViewEverything: true,
                canAccessSketch: true,
                canExportSketchToQuote: true
            })
        });

        const adminPrimaryRow = screen.getByRole('group', { name: 'Primära funktioner' });
        const adminSecondaryRow = screen.getByRole('group', { name: 'Övriga funktioner' });
        expect(within(adminPrimaryRow).getByRole('link', { name: 'CRM' })).toBeTruthy();
        expect(within(adminSecondaryRow).getByRole('link', { name: 'Lager' })).toBeTruthy();
        expect(within(adminSecondaryRow).getByRole('link', { name: 'Orderförfrågningar' })).toBeTruthy();
        const externalTools = screen.getByRole('group', { name: 'Externa verktyg' });
        const masseKladdLink = within(externalTools).getByRole('link', { name: 'Masse Kladd' });
        expect(masseKladdLink.getAttribute('href')).toBe('https://masse-kladd.web.app');
        expect(masseKladdLink.getAttribute('target')).toBe('_blank');
        expect(masseKladdLink.getAttribute('rel')).toBe('noopener noreferrer');
        const modelViewerLink = within(externalTools).getByRole('link', { name: 'PURE modellvisare' });
        expect(modelViewerLink.getAttribute('href')).toBe('https://pure-model-viewer-najk.web.app/');
        expect(modelViewerLink.getAttribute('target')).toBe('_blank');
        expect(modelViewerLink.getAttribute('rel')).toBe('noopener noreferrer');
        const bahamaConfiguratorLink = within(externalTools).getByRole('link', { name: 'BaHaMa konfigurator' });
        expect(bahamaConfiguratorLink.getAttribute('href')).toBe('https://bahama-konfigurator-najk.web.app/');
        expect(bahamaConfiguratorLink.getAttribute('target')).toBe('_blank');
        expect(bahamaConfiguratorLink.getAttribute('rel')).toBe('noopener noreferrer');
        expect(screen.queryByRole('button', { name: 'Mer' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'Mina ordrar' })).toBeNull();

        admin.unmount();
        renderHeader({
            auth: createAuth({
                accessLevel: 'retailer',
                isRetailer: true,
                retailer: { id: 'retailer-1', name: 'Nordvind' }
            })
        });

        const retailerPrimaryRow = screen.getByRole('group', { name: 'Primära funktioner' });
        const retailerSecondaryRow = screen.getByRole('group', { name: 'Övriga funktioner' });
        expect(within(retailerSecondaryRow).getByRole('link', { name: 'Mina ordrar' })).toBeTruthy();
        expect(within(retailerSecondaryRow).getByRole('link', { name: 'Dokument' })).toBeTruthy();
        expect(within(retailerPrimaryRow).getByRole('link', { name: 'Prislista' })).toBeTruthy();
        expect(within(retailerPrimaryRow).queryByRole('link', { name: 'Mina ordrar' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Mer' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'CRM' })).toBeNull();
    });

    it('shows QR destinations to admins and routes the generator click', () => {
        renderHeader({
            auth: createAuth({
                accessLevel: 'full',
                canViewEverything: true,
                canAccessSketch: true
            })
        });

        fireEvent.click(screen.getByRole('button', { name: 'Meny' }));
        const mobileNavigation = screen.getByRole('navigation', { name: 'Mobil huvudnavigation' });
        expect(within(mobileNavigation).getByRole('link', { name: 'Skanna parasoll' }).getAttribute('href')).toBe('/scan');
        const qrLink = within(mobileNavigation).getByRole('link', { name: 'QR-etiketter' });
        expect(qrLink.getAttribute('href')).toBe('/inventory/qr');
        const mobileMasseKladdLink = within(mobileNavigation).getByRole('link', { name: 'Masse Kladd' });
        expect(mobileMasseKladdLink.getAttribute('href')).toBe('https://masse-kladd.web.app');
        expect(mobileMasseKladdLink.getAttribute('target')).toBe('_blank');
        const mobileModelViewerLink = within(mobileNavigation).getByRole('link', { name: 'PURE modellvisare' });
        expect(mobileModelViewerLink.getAttribute('href')).toBe('https://pure-model-viewer-najk.web.app/');
        expect(mobileModelViewerLink.getAttribute('target')).toBe('_blank');
        const mobileBahamaConfiguratorLink = within(mobileNavigation).getByRole('link', { name: 'BaHaMa konfigurator' });
        expect(mobileBahamaConfiguratorLink.getAttribute('href')).toBe('https://bahama-konfigurator-najk.web.app/');
        expect(mobileBahamaConfiguratorLink.getAttribute('target')).toBe('_blank');

        fireEvent.click(qrLink);
        expect(screen.getByTestId('location').textContent).toBe('/inventory/qr');
    });

    it('shows every authorized admin destination directly in two desktop rows', () => {
        renderHeader({
            auth: createAuth({
                accessLevel: 'full',
                canViewEverything: true,
                canAccessSketch: true
            })
        });
        const primaryRow = screen.getByRole('group', { name: 'Primära funktioner' });
        const secondaryRow = screen.getByRole('group', { name: 'Övriga funktioner' });

        expect(Array.from(primaryRow.querySelectorAll('a, button')).map((item) => item.textContent)).toEqual([
            'Hem',
            'Ny offert',
            'Prislista',
            'Offerter',
            'CRM'
        ]);
        expect(within(secondaryRow).getAllByRole('link').map((item) => item.textContent)).toEqual([
            'Orderförfrågningar',
            'Skiss',
            'Skanna parasoll',
            'Lager',
            'Planering',
            'Återförsäljare',
            'Dokument',
            'Aktiviteter',
            'Lagerloggar',
            'QR-etiketter'
        ]);
        const externalTools = screen.getByRole('group', { name: 'Externa verktyg' });
        expect(within(externalTools).getAllByRole('link').map((item) => item.textContent)).toEqual([
            'Masse Kladd',
            'PURE modellvisare',
            'BaHaMa konfigurator'
        ]);
        expect(secondaryRow.className).toContain('border-t');
        expect(screen.queryByRole('button', { name: 'Mer' })).toBeNull();
    });

    it('opens an accessible mobile drawer, closes with Escape, and restores focus', () => {
        renderHeader();
        const menuButton = screen.getByRole('button', { name: 'Meny' });

        fireEvent.click(menuButton);

        expect(menuButton.getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByRole('dialog', { name: 'Meny' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Stäng' })).toBe(document.activeElement);
        expect(document.body.style.overflow).toBe('hidden');

        fireEvent.keyDown(document, { key: 'Escape' });

        expect(screen.queryByRole('dialog', { name: 'Meny' })).toBeNull();
        expect(menuButton.getAttribute('aria-expanded')).toBe('false');
        expect(menuButton).toBe(document.activeElement);
    });

    it('keeps locked quote steps focusable and explains their blocker', () => {
        renderHeader({ route: '/quote/new/product-lines' });

        const configurationStep = screen.getByRole('button', { name: /Konfiguration/ });
        expect(configurationStep.getAttribute('aria-disabled')).toBe('true');
        expect(configurationStep.hasAttribute('disabled')).toBe(false);
        const descriptionId = configurationStep.getAttribute('aria-describedby');
        expect(document.getElementById(descriptionId)?.textContent).toContain(
            'Slutför steg 1, Offertinnehåll'
        );

        configurationStep.focus();
        fireEvent.click(configurationStep);
        expect(screen.getByTestId('location').textContent).toBe('/quote/new/product-lines');
    });

    it('keeps later prerequisites specific to the locked steps once the next step is available', () => {
        renderHeader({
            route: '/quote/new/product-lines',
            state: { ...createInitialQuoteState(), selectedLines: ['BaHaMa'] }
        });
        expect(screen.getByRole('link', { name: /Konfiguration/ })).toBeTruthy();
        const pricing = screen.getByRole('button', { name: /Prissättning/ });
        const reason = document.getElementById(pricing.getAttribute('aria-describedby'));
        expect(reason.textContent).toContain('Slutför steg 2');
        expect(screen.queryByText(/Slutför steg 2/, { selector: 'p' })).toBeNull();
    });

    it('preserves CRM context between quote steps but drops it for a global new quote', () => {
        const state = {
            ...createInitialQuoteState(),
            selectedLines: ['BaHaMa'],
            builderItems: [{
                id: 'item-1',
                line: 'BaHaMa',
                model: 'Jumbrella',
                size: '4x4 Kvadrat',
                qty: 1,
                discountPct: 0,
                addons: []
            }]
        };
        const { unmount } = renderHeader({
            route: '/quote/new/pricing?crmDealId=deal-1&quoteOwnerUid=owner-1',
            state
        });

        fireEvent.click(screen.getByRole('link', { name: /Sammanställning/ }));
        expect(screen.getByTestId('location').textContent).toBe(
            '/quote/new/summary?crmDealId=deal-1&quoteOwnerUid=owner-1'
        );

        unmount();
        const emptyState = createInitialQuoteState();
        const second = renderHeader({
            route: '/quote/new/configuration?crmDealId=deal-1&quoteOwnerUid=owner-1',
            state: emptyState
        });

        fireEvent.click(screen.getByRole('button', { name: 'Ny offert' }));
        expect(screen.getByTestId('location').textContent).toBe('/quote/new/product-lines');
        expect(second.dispatch).toHaveBeenCalledWith({ type: 'RESET_QUOTE_DRAFT' });
    });

    it('shows that the CRM link will be created on save for a draft started from a deal', () => {
        renderHeader({
            auth: createAuth({ accessLevel: 'full', canViewEverything: true }),
            route: '/quote/new/product-lines?crmDealId=deal-1'
        });

        expect(screen.getByText('Kopplas till CRM när du sparar')).toBeTruthy();
        expect(screen.queryByText('Kopplad till CRM')).toBeNull();
        expect(subscribeQuoteCrmLink).not.toHaveBeenCalled();
    });

    it('waits for the draft replacement decision before showing the new deal context', () => {
        renderHeader({
            auth: createAuth({ accessLevel: 'full', canViewEverything: true }),
            route: '/quote/new/product-lines?crmDealId=next-deal&start=1',
            state: { ...createInitialQuoteState(), activeQuoteId: 'original-quote', activeQuoteVersion: 1 }
        });

        expect(screen.queryByText(/Kopplas till CRM|Kopplad till CRM|CRM-länk/)).toBeNull();
        expect(subscribeQuoteCrmLink).not.toHaveBeenCalled();
    });

    it('updates the live CRM status from saved quote metadata for the correct owner', async () => {
        renderHeader({
            auth: createAuth({ accessLevel: 'full', canViewEverything: true }),
            route: '/quote/new/summary?quoteOwnerUid=owner-1',
            state: { ...createInitialQuoteState(), activeQuoteId: 'quote-1', activeQuoteVersion: 1 }
        });
        await waitFor(() => expect(subscribeQuoteCrmLink).toHaveBeenCalled());
        const [reference, receiveMetadata] = subscribeQuoteCrmLink.mock.calls[0];
        expect(reference).toEqual({ ownerUid: 'owner-1', quoteId: 'quote-1' });

        act(() => receiveMetadata({
            crmDealId: null,
            crmSynchronizationIssue: { code: 'pending', dealId: 'deal-1' }
        }));
        expect(screen.getByText('CRM-länk väntar på synkronisering')).toBeTruthy();

        act(() => receiveMetadata({
            crmDealId: 'deal-1',
            crmSynchronizationIssue: { code: 'timeout', dealId: 'deal-1' }
        }));
        expect(screen.getByText('CRM-länken behöver repareras')).toBeTruthy();
        expect(screen.queryByText('Kopplad till CRM')).toBeNull();

        act(() => receiveMetadata({ crmDealId: 'deal-1', crmSynchronizationIssue: null }));
        expect(screen.getByText('Kopplad till CRM')).toBeTruthy();
        expect(screen.queryByText('CRM-länken behöver repareras')).toBeNull();
    });

    it.each(['quote-only', 'retailer'])('hides CRM quote status for %s users', (accessLevel) => {
        renderHeader({
            auth: createAuth({ accessLevel, isRetailer: accessLevel === 'retailer' }),
            route: '/quote/new/summary?crmDealId=deal-1',
            state: { ...createInitialQuoteState(), activeQuoteId: 'quote-1', activeQuoteVersion: 1 }
        });

        expect(screen.queryByText(/Kopplas till CRM|Kopplad till CRM|CRM-länk/)).toBeNull();
        expect(subscribeQuoteCrmLink).not.toHaveBeenCalled();
    });

    it('drops the source quote CRM status when the workspace detaches to a saved copy', async () => {
        const unsubscribe = vi.fn();
        subscribeQuoteCrmLink.mockReturnValue(unsubscribe);
        const state = { ...createInitialQuoteState(), activeQuoteId: 'quote-1', activeQuoteVersion: 1 };
        const { rerenderQuote } = renderHeader({
            auth: createAuth({ accessLevel: 'full', canViewEverything: true }),
            route: '/quote/new/summary?crmDealId=deal-1',
            state
        });
        await waitFor(() => expect(subscribeQuoteCrmLink).toHaveBeenCalled());
        const [, receiveMetadata] = subscribeQuoteCrmLink.mock.calls[0];
        act(() => receiveMetadata({ crmDealId: 'deal-1', crmSynchronizationIssue: null }));
        expect(screen.getByText('Kopplad till CRM')).toBeTruthy();

        rerenderQuote({ ...state, activeQuoteId: 'copy-1' }, true);
        expect(unsubscribe).toHaveBeenCalledOnce();
        act(() => receiveMetadata({ crmDealId: 'deal-1', crmSynchronizationIssue: null }));
        expect(screen.queryByText(/Kopplas till CRM|Kopplad till CRM|CRM-länk/)).toBeNull();
    });

    it('marks CRM subroutes active and does not mark Lager active on Lagerloggar', () => {
        const auth = createAuth({
            accessLevel: 'full',
            canViewEverything: true,
            canAccessSketch: true
        });
        const first = renderHeader({ auth, route: '/crm/deals/deal-1' });
        expect(screen.getByRole('link', { name: 'CRM' }).getAttribute('aria-current')).toBe('page');

        first.unmount();
        renderHeader({ auth, route: '/inventory/logs' });
        expect(screen.getByRole('link', { name: 'Lagerloggar' }).getAttribute('aria-current')).toBe('page');
        expect(screen.getByRole('link', { name: 'Lager' }).getAttribute('aria-current')).toBeNull();
    });

    it('provides a skip link to the application content', () => {
        renderHeader();

        expect(screen.getByRole('link', { name: 'Hoppa till innehållet' }).getAttribute('href')).toBe('#main-content');
    });
});
