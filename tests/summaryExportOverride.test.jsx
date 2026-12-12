// @vitest-environment jsdom

import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const toastState = vi.hoisted(() => Object.assign(vi.fn(), {
    error: vi.fn(),
    success: vi.fn(),
    loading: vi.fn(() => 'toast-id'),
    dismiss: vi.fn()
}));

const fileUtilsState = vi.hoisted(() => ({
    downloadBlob: vi.fn(),
    saveBlobWithPicker: vi.fn(async () => 'saved')
}));

const activityState = vi.hoisted(() => ({
    safeLogActivity: vi.fn(async () => ({ ok: true }))
}));

const excelExportState = vi.hoisted(() => ({
    generateExcel: vi.fn()
}));

const quoteSaveState = vi.hoisted(() => ({
    repairCrm: vi.fn(async () => ({ status: 'no-repair-needed' })),
    save: vi.fn(async () => ({
        saved: { quoteId: 'quote-1' },
        isNewQuote: false,
        statePatch: {
            activeQuoteId: 'quote-1',
            activeQuoteVersion: 3,
            quoteNumber: 'BRIXX - 260423-101',
            quoteStatus: 'draft'
        }
    }))
}));

const subscribeQuoteCrmLink = vi.hoisted(() => vi.fn(() => () => {}));

const orderRequestState = vi.hoisted(() => ({
    getOrderRequestByQuoteVersion: vi.fn(async () => null),
    createOrderRequest: vi.fn(async () => ({
        id: 'quote-1__v2',
        quoteId: 'quote-1',
        quoteNumber: 'BRIXX - 260423-101',
        quoteVersion: 2,
        retailerName: 'Nordvind',
        retailerEmail: 'retailer@example.com',
        retailerId: 'retailer-1',
        customerName: 'Ada',
        company: 'Brixx',
        reference: 'REF-1',
        customerReference: 'ER-1',
        selectedLines: ['BaHaMa'],
        totalSek: 0,
        status: 'new',
        createdAtMs: 1,
        updatedAtMs: 1,
        createdByUid: 'user-1',
        createdByEmail: 'sales@example.com',
        statusUpdatedByUid: 'user-1',
        statusUpdatedByEmail: 'sales@example.com',
        quoteOwnerUid: 'user-1'
    }))
}));

vi.mock('react-hot-toast', () => ({
    default: toastState
}));

vi.mock('../src/components/features/CustomerInfoForm', () => ({
    CustomerInfoForm: () => React.createElement('div', null, 'CustomerInfoFormMock')
}));

vi.mock('../src/components/features/FinalSummaryTable', () => ({
    FinalSummaryTable: () => React.createElement('div', null, 'FinalSummaryTableMock')
}));

vi.mock('../src/components/features/TermsAndPaymentPanel', () => ({
    TermsAndPaymentPanel: () => React.createElement('div', null, 'TermsAndPaymentPanelMock')
}));

vi.mock('../src/utils/fileUtils', () => ({
    downloadBlob: fileUtilsState.downloadBlob,
    saveBlobWithPicker: fileUtilsState.saveBlobWithPicker
}));

vi.mock('../src/services/quotePdfService', () => ({
    createQuotePdfBlob: vi.fn(async () => new Blob(['pdf']))
}));

vi.mock('../src/features/excelExport', () => ({
    generateExcel: excelExportState.generateExcel
}));

vi.mock('../src/services/quoteRepositoryClient', () => ({
    quoteRepository: {},
    subscribeQuoteCrmLink
}));

vi.mock('../src/services/quoteSaveService', () => ({
    quoteSave: {
        save: quoteSaveState.save,
        repairCrm: quoteSaveState.repairCrm
    }
}));

vi.mock('../src/services/activityLogService', () => ({
    safeLogActivity: activityState.safeLogActivity
}));

vi.mock('../src/services/orderRequestService', () => ({
    getOrderRequestStatusLabel: (status) => ({
        new: 'Ny',
        reviewing: 'Under behandling',
        completed: 'Slutförd'
    }[status] || 'Ny'),
    getRetailerOrderRequestStatusLabel: (status) => ({
        new: 'Skickad',
        reviewing: 'I väntar',
        completed: 'Accepterad'
    }[status] || 'Skickad'),
    orderRequestService: {
        getOrderRequestByQuoteVersion: orderRequestState.getOrderRequestByQuoteVersion,
        createOrderRequest: orderRequestState.createOrderRequest
    }
}));

import { SummaryExport } from '../src/views/SummaryExport';
import { AuthContext } from '../src/store/AuthContext';
import { QuoteContext } from '../src/store/QuoteContext';
import { QuoteCrmLinkProvider } from '../src/store/QuoteCrmLinkContext';
import { createInitialQuoteState } from '../src/store/quoteStateSchema';
import { createQuotePdfBlob } from '../src/services/quotePdfService';

const mountedRoots = [];

function createAuthValue(overrides = {}) {
    return {
        user: { uid: 'user-1', email: 'sales@example.com' },
        loading: false,
        accessLevel: 'quote-only',
        canViewEverything: false,
        canStartQuote: true,
        canAccessSketch: false,
        canAccessQuoteHistory: true,
        canExportSketchToQuote: false,
        login: vi.fn(),
        logout: vi.fn(),
        retailer: null,
        isRetailer: false,
        ...overrides
    };
}

function createQuoteState(overrides = {}) {
    return {
        ...createInitialQuoteState(),
        step: 4,
        customerInfo: {
            ...createInitialQuoteState().customerInfo,
            name: 'Ada',
            company: 'Brixx',
            date: '2026-04-23'
        },
        includeTerms: false,
        includePaymentBox: false,
        includeSignatureBlock: false,
        ...overrides
    };
}

async function renderSummaryExport({ stateOverrides = {}, authOverrides = {}, props = {}, hasUnsavedChanges = true, quoteRoute } = {}) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const dispatch = vi.fn();

    const renderWith = async (nextStateOverrides = stateOverrides) => {
        const summary = <SummaryExport onPrev={() => {}} {...props} />;
        await act(async () => {
            root.render(
                <AuthContext.Provider value={createAuthValue(authOverrides)}>
                    <QuoteContext.Provider value={{ state: createQuoteState(nextStateOverrides), dispatch, hasUnsavedChanges, workspaceGeneration: 0 }}>
                        {quoteRoute ? (
                            <MemoryRouter initialEntries={[quoteRoute]}>
                                <QuoteCrmLinkProvider>{summary}</QuoteCrmLinkProvider>
                            </MemoryRouter>
                        ) : summary}
                    </QuoteContext.Provider>
                </AuthContext.Provider>
            );
            await Promise.resolve();
        });
    };

    await renderWith();

    mountedRoots.push({ root, container });
    return { container, dispatch, rerender: renderWith };
}

function findButton(container, label) {
    const button = Array.from(container.querySelectorAll('button')).find((candidate) => (
        candidate.textContent?.includes(label)
    ));

    expect(button).toBeTruthy();
    return button;
}

async function clickButton(container, label) {
    const button = findButton(container, label);

    await act(async () => {
        button.click();
        await Promise.resolve();
    });

    return button;
}

async function waitForPreviewDebounce() {
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 450));
        await Promise.resolve();
    });
}

beforeEach(() => {
    globalThis.sessionStorage.clear();
    subscribeQuoteCrmLink.mockReset().mockReturnValue(() => {});
    fileUtilsState.downloadBlob.mockReset();
    fileUtilsState.saveBlobWithPicker.mockReset();
    fileUtilsState.saveBlobWithPicker.mockResolvedValue('saved');
    activityState.safeLogActivity.mockReset();
    activityState.safeLogActivity.mockResolvedValue({ ok: true });
    excelExportState.generateExcel.mockReset();
    excelExportState.generateExcel.mockResolvedValue(undefined);
    quoteSaveState.save.mockReset();
    quoteSaveState.repairCrm.mockReset();
    quoteSaveState.repairCrm.mockResolvedValue({ status: 'no-repair-needed' });
    quoteSaveState.save.mockResolvedValue({
        saved: { quoteId: 'quote-1' },
        isNewQuote: false,
        statePatch: {
            activeQuoteId: 'quote-1',
            activeQuoteVersion: 3,
            quoteNumber: 'BRIXX - 260423-101',
            quoteStatus: 'draft'
        }
    });
    orderRequestState.getOrderRequestByQuoteVersion.mockReset();
    orderRequestState.getOrderRequestByQuoteVersion.mockResolvedValue(null);
    orderRequestState.createOrderRequest.mockReset();
    orderRequestState.createOrderRequest.mockResolvedValue({
        id: 'quote-1__v2',
        quoteId: 'quote-1',
        quoteNumber: 'BRIXX - 260423-101',
        quoteVersion: 2,
        retailerName: 'Nordvind',
        retailerEmail: 'retailer@example.com',
        retailerId: 'retailer-1',
        customerName: 'Ada',
        company: 'Brixx',
        reference: 'REF-1',
        customerReference: 'ER-1',
        selectedLines: ['BaHaMa'],
        totalSek: 0,
        status: 'new',
        createdAtMs: 1,
        updatedAtMs: 1,
        createdByUid: 'user-1',
        createdByEmail: 'sales@example.com',
        statusUpdatedByUid: 'user-1',
        statusUpdatedByEmail: 'sales@example.com',
        quoteOwnerUid: 'user-1'
    });
    toastState.error.mockReset();
    toastState.success.mockReset();
    toastState.mockReset();
    toastState.loading.mockReset();
    toastState.dismiss.mockReset();
    createQuotePdfBlob.mockClear();

    Object.defineProperty(globalThis.navigator, 'clipboard', {
        value: {
            writeText: vi.fn(async () => {})
        },
        configurable: true
    });

    if (!globalThis.URL.createObjectURL) {
        globalThis.URL.createObjectURL = vi.fn(() => 'blob:preview');
    } else {
        vi.spyOn(globalThis.URL, 'createObjectURL').mockImplementation(() => 'blob:preview');
    }

    if (!globalThis.URL.revokeObjectURL) {
        globalThis.URL.revokeObjectURL = vi.fn();
    } else {
        vi.spyOn(globalThis.URL, 'revokeObjectURL').mockImplementation(() => {});
    }
});

afterEach(() => {
    while (mountedRoots.length > 0) {
        const mounted = mountedRoots.pop();
        act(() => {
            mounted.root.unmount();
        });
        mounted.container.remove();
    }

    vi.restoreAllMocks();
});

describe('SummaryExport PDF override', () => {
    it('toggles sustainability and regenerates the PDF preview with the updated setting', async () => {
        const stateOverrides = { customCosts: [{ description: 'Product', price: 1000, qty: 1 }] };
        const { container, dispatch, rerender } = await renderSummaryExport({ stateOverrides });
        const checkbox = container.querySelector('input[type="checkbox"]');
        expect(checkbox?.closest('label')?.textContent).toContain('Miljö & hållbarhet i PDF');
        expect(checkbox.checked).toBe(true);
        await act(async () => checkbox.click());
        expect(dispatch).toHaveBeenCalledWith({ type: 'SET_INCLUDE_SUSTAINABILITY_BLOCK', payload: false });
        await rerender({ ...stateOverrides, includeSustainabilityBlock: false });
        await waitForPreviewDebounce();
        expect(container.querySelector('input[type="checkbox"]').checked).toBe(false);
        expect(createQuotePdfBlob.mock.calls.at(-1)[0].agreement.includeSustainabilityBlock).toBe(false);
    });

    it('renders when the draft retains a zero-quantity custom grid add-on', async () => {
        const { container } = await renderSummaryExport({
            stateOverrides: {
                customCosts: [{ description: 'Aktiv produkt', price: 1000, qty: 1, discountPct: 0 }],
                gridSelections: {
                    ClickitUp: {
                        items: {},
                        addons: {},
                        customAddonsByCategory: {
                            doors: [{
                                id: 'inactive-addon',
                                name: 'Inaktiv specialdörr',
                                price: 1500,
                                qty: 0,
                                discountPct: 0
                            }]
                        }
                    }
                }
            }
        });

        expect(container.textContent).toContain('FinalSummaryTableMock');
        expect(container.textContent).toContain('Exportera PDF');
    });

    it('renders the shared export language selector beside the PDF preview', async () => {
        const { container } = await renderSummaryExport();
        const languageGroup = container.querySelector('[role="group"][aria-label="Exportspråk"]');

        expect(container.textContent).toContain('Exportspråk');
        expect(languageGroup).toBeTruthy();
        expect(languageGroup.querySelectorAll('button')).toHaveLength(2);
    });

    it('renders the offer theme dropdown and dispatches theme changes', async () => {
        const { container, dispatch } = await renderSummaryExport();
        const select = container.querySelector('select[name="pdfThemeId"]');

        expect(container.textContent).toContain('Offert tema');
        expect(select).toBeTruthy();
        expect(select.value).toBe('brixx');
        expect(Array.from(select.options).map((option) => option.textContent)).toEqual(['BRIXX', 'Eget tema', 'Roslagsmarkisen']);

        await act(async () => {
            select.value = 'custom';
            select.dispatchEvent(new Event('change', { bubbles: true }));
            await Promise.resolve();
        });

        expect(dispatch).toHaveBeenCalledWith({
            type: 'SET_PDF_THEME_ID',
            payload: 'custom'
        });
    });

    it('renders the export language selector, dispatches language changes, and uses it for preview', async () => {
        const { container, dispatch } = await renderSummaryExport({
            stateOverrides: { exportLanguage: 'en' }
        });
        await waitForPreviewDebounce();

        expect(container.textContent).toContain('Exportspråk');
        expect(findButton(container, 'EN').getAttribute('aria-pressed')).toBe('true');
        expect(createQuotePdfBlob).toHaveBeenCalledWith(
            expect.objectContaining({
                presentation: expect.objectContaining({ exportLanguage: 'en' })
            })
        );

        await clickButton(container, 'SV');

        expect(dispatch).toHaveBeenCalledWith({
            type: 'SET_EXPORT_LANGUAGE',
            payload: 'sv'
        });
    });

    it('offers saving first and one optional unnumbered PDF alongside it', async () => {
        const { container } = await renderSummaryExport({
            stateOverrides: { quoteNumber: null }
        });

        expect(container.textContent).toContain('Spara offerten för att få ett offertnummer.');
        expect(container.textContent).not.toContain('Åtgärd krävs');
        expect(findButton(container, 'Spara offert').nextElementSibling).toBe(findButton(container, 'Exportera PDF utan offertnummer'));
        expect(Array.from(container.querySelectorAll('button')).filter((button) => (
            button.textContent?.trim() === 'Spara offert'
        ))).toHaveLength(1);
        expect(container.textContent).not.toContain('Skapa PDF');
        expect(container.textContent).not.toContain('Duplicera offert');
        expect(container.textContent).not.toContain('Exportera Excel');
        expect(findButton(container, 'Exportera PDF utan offertnummer').disabled).toBe(false);

        await clickButton(container, 'Exportera PDF utan offertnummer');

        expect(fileUtilsState.saveBlobWithPicker).toHaveBeenCalledTimes(1);
        expect(toastState.error).not.toHaveBeenCalled();
        expect(activityState.safeLogActivity).toHaveBeenCalledWith(expect.objectContaining({
            metadata: expect.objectContaining({
                missingQuoteNumber: true
            })
        }));
    });

    it('uses the normal PDF button when quoteNumber exists', async () => {
        const { container } = await renderSummaryExport({
            stateOverrides: { quoteNumber: 'BRIXX - 260423-101' }
        });

        expect(container.textContent).not.toContain('Exportera PDF utan offertnummer');
        expect(findButton(container, 'Skapa PDF').disabled).toBe(false);
        expect(findButton(container, 'Spara offert').disabled).toBe(false);

        await clickButton(container, 'Skapa PDF');

        expect(fileUtilsState.saveBlobWithPicker).toHaveBeenCalledTimes(1);
        expect(activityState.safeLogActivity).toHaveBeenCalledWith(expect.objectContaining({
            metadata: expect.objectContaining({
                missingQuoteNumber: false
            })
        }));
    });

    it('prefixes the suggested PDF filename with the localized offer label', async () => {
        const swedish = await renderSummaryExport({
            stateOverrides: {
                quoteNumber: 'BRIXX - 260423-101',
                customerInfo: {
                    ...createInitialQuoteState().customerInfo,
                    company: 'Dolce Sicilia Drottningtorget',
                    date: '2026-08-19'
                }
            }
        });

        await clickButton(swedish.container, 'Skapa PDF');

        expect(fileUtilsState.saveBlobWithPicker).toHaveBeenLastCalledWith(
            expect.any(Blob),
            'Offert-Dolce-Sicilia-Drottningtorget-2026-08-19.pdf'
        );

        const english = await renderSummaryExport({
            stateOverrides: {
                quoteNumber: 'BRIXX - 260423-102',
                exportLanguage: 'en',
                customerInfo: {
                    ...createInitialQuoteState().customerInfo,
                    company: 'Dolce Sicilia',
                    date: '2026-08-19'
                }
            }
        });

        await clickButton(english.container, 'Skapa PDF');

        expect(fileUtilsState.saveBlobWithPicker).toHaveBeenLastCalledWith(
            expect.any(Blob),
            'Quote-Dolce-Sicilia-2026-08-19.pdf'
        );
    });

    it('reuses the completed preview blob for export when the quote has not changed', async () => {
        const { container } = await renderSummaryExport({
            stateOverrides: { quoteNumber: 'BRIXX - 260423-102' }
        });
        await waitForPreviewDebounce();

        expect(createQuotePdfBlob).toHaveBeenCalledTimes(1);
        await clickButton(container, 'Skapa PDF');

        expect(createQuotePdfBlob).toHaveBeenCalledTimes(1);
        expect(fileUtilsState.saveBlobWithPicker).toHaveBeenCalledTimes(1);
    });

    it('reuses preview caching for equivalent prepared meaning and invalidates it when meaning changes', async () => {
        const { rerender } = await renderSummaryExport({
            stateOverrides: { quoteNumber: 'BRIXX - 260423-102' }
        });
        await waitForPreviewDebounce();
        expect(createQuotePdfBlob).toHaveBeenCalledTimes(1);

        await rerender({
            quoteNumber: 'BRIXX - 260423-102',
            draftUpdatedAtMs: 123
        });
        await waitForPreviewDebounce();
        expect(createQuotePdfBlob).toHaveBeenCalledTimes(1);

        await rerender({
            quoteNumber: 'BRIXX - 260423-102',
            customerInfo: {
                ...createInitialQuoteState().customerInfo,
                name: 'Grace',
                company: 'Brixx',
                date: '2026-04-23'
            }
        });
        await waitForPreviewDebounce();
        expect(createQuotePdfBlob).toHaveBeenCalledTimes(2);
    });

    it.each([false, true])('shows the yellow save action only when dirty=%s', async (hasUnsavedChanges) => {
        const { container } = await renderSummaryExport({
            hasUnsavedChanges,
            stateOverrides: { activeQuoteId: 'quote-1', quoteNumber: 'BRIXX-1' }
        });
        expect(findButton(container, 'Spara ny version').className.includes('bg-yellow-400')).toBe(hasUnsavedChanges);
        expect(container.textContent.includes('Osparade ändringar')).toBe(hasUnsavedChanges);
    });

    it('shows one version-save action and blocks delivery actions while saving', async () => {
        let resolveSave;
        quoteSaveState.save.mockReturnValueOnce(new Promise((resolve) => {
            resolveSave = resolve;
        }));
        const { container } = await renderSummaryExport({
            authOverrides: {
                accessLevel: 'retailer',
                isRetailer: true,
                retailer: {
                    id: 'retailer-1',
                    name: 'Nordvind',
                    email: 'retailer@example.com'
                }
            },
            stateOverrides: {
                activeQuoteId: 'quote-1',
                quoteNumber: 'BRIXX - 260423-101',
                activeQuoteVersion: 2
            }
        });

        expect(Array.from(container.querySelectorAll('button')).filter((button) => (
            button.textContent?.trim() === 'Spara ny version'
        ))).toHaveLength(1);

        await clickButton(container, 'Spara ny version');

        expect(findButton(container, 'Duplicera offert').disabled).toBe(true);
        expect(findButton(container, 'Skapa PDF').disabled).toBe(true);
        expect(findButton(container, 'Exportera Excel').disabled).toBe(true);
        expect(findButton(container, 'Kopiera länk').disabled).toBe(true);
        expect(findButton(container, 'Skicka orderförfrågan').disabled).toBe(true);

        await act(async () => {
            resolveSave({
                saved: { quoteId: 'quote-1' },
                isNewQuote: false,
                statePatch: {
                    activeQuoteId: 'quote-1',
                    activeQuoteVersion: 3,
                    quoteNumber: 'BRIXX - 260423-101',
                    quoteStatus: 'draft'
                }
            });
            await Promise.resolve();
        });

        expect(findButton(container, 'Skapa PDF').disabled).toBe(false);
    });

    it('saves the displayed quote as a copy once, even when both save actions are clicked together', async () => {
        let finish;
        quoteSaveState.save.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
        const { container, dispatch } = await renderSummaryExport({
            stateOverrides: { activeQuoteId: 'source', quoteNumber: 'BRIXX-1', activeQuoteVersion: 3 },
            props: { crmDealId: 'source-deal', quoteOwnerUid: 'another-owner' }
        });
        const copy = findButton(container, 'Duplicera offert');
        const version = findButton(container, 'Spara ny version');
        expect(version.nextElementSibling).toBe(copy);
        await act(async () => { copy.click(); copy.click(); version.click(); });
        expect(quoteSaveState.save).toHaveBeenCalledTimes(1);
        expect(quoteSaveState.save).toHaveBeenCalledWith(expect.objectContaining({
            target: { kind: 'copy' },
            state: expect.objectContaining({ activeQuoteId: 'source', customerInfo: expect.objectContaining({ date: '2026-04-23' }) })
        }));
        expect(copy.disabled && version.disabled).toBe(true);
        expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'QUOTE_COPY_SAVED' }));
        const statePatch = { activeQuoteId: 'copy', quoteNumber: 'BRIXX-2', activeQuoteVersion: 1, quoteStatus: 'draft' };
        await act(async () => { finish({ status: 'saved', isNewQuote: true, statePatch }); });
        expect(dispatch).toHaveBeenCalledWith({ type: 'QUOTE_COPY_SAVED', payload: expect.objectContaining({ statePatch }) });
        expect(toastState.success).toHaveBeenCalledWith(expect.stringContaining('BRIXX-2'), expect.any(Object));
    });

    it('keeps the original active and allows retry when saving a copy fails', async () => {
        quoteSaveState.save.mockResolvedValueOnce({ status: 'not-saved', failure: { message: 'offline' } });
        const { container, dispatch } = await renderSummaryExport({
            stateOverrides: { activeQuoteId: 'original', quoteNumber: 'BRIXX-1', activeQuoteVersion: 3 }
        });
        await clickButton(container, 'Duplicera offert');
        expect(toastState.error).toHaveBeenCalledWith(expect.stringContaining('Kunde inte spara kopian'), expect.any(Object));
        expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'QUOTE_COPY_SAVED' }));
        expect(findButton(container, 'Duplicera offert').disabled).toBe(false);
        expect(container.textContent).toContain('Osparade ändringar');
    });

    it('loads the retailer order status for the copy without carrying over the original order', async () => {
        orderRequestState.getOrderRequestByQuoteVersion.mockResolvedValueOnce({ quoteId: 'original', quoteVersion: 3, status: 'new' });
        const { container, rerender } = await renderSummaryExport({
            authOverrides: { isRetailer: true, retailer: { id: 'retailer-1', pdfThemes: [] } },
            stateOverrides: { activeQuoteId: 'original', quoteNumber: 'BRIXX-1', activeQuoteVersion: 3 }
        });
        expect(container.textContent).toContain('Registrerad för version v3.');
        let finishLookup;
        orderRequestState.getOrderRequestByQuoteVersion.mockReturnValueOnce(new Promise(resolve => { finishLookup = resolve; }));
        await rerender({ activeQuoteId: 'copy', quoteNumber: 'BRIXX-2', activeQuoteVersion: 1 });
        expect(container.textContent).not.toContain('Registrerad för version v3.');
        expect(orderRequestState.getOrderRequestByQuoteVersion).toHaveBeenLastCalledWith({ userId: 'user-1', quoteId: 'copy', quoteVersion: 1 });
        await act(async () => { finishLookup(null); });
        expect(findButton(container, 'Skicka orderförfrågan').disabled).toBe(false);
        expect(orderRequestState.createOrderRequest).not.toHaveBeenCalled();
    });

    it('dispatches the saved identity and reports a durable CRM repair outcome', async () => {
        quoteSaveState.save.mockResolvedValueOnce({
            status: 'saved-needs-crm-repair',
            quote: { ownerUid: 'user-1', quoteId: 'quote-1' },
            isNewQuote: false,
            statePatch: {
                activeQuoteId: 'quote-1',
                activeQuoteVersion: 3,
                quoteNumber: 'BRIXX - 260423-101',
                quoteStatus: 'draft'
            },
            crm: { dealId: 'deal-1', status: 'repair-pending' }
        });
        const { container, dispatch } = await renderSummaryExport({
            stateOverrides: {
                activeQuoteId: 'quote-1',
                quoteNumber: 'BRIXX - 260423-101',
                activeQuoteVersion: 2
            },
            props: { crmDealId: 'deal-1' }
        });

        await clickButton(container, 'Spara ny version');

        expect(quoteSaveState.save).toHaveBeenCalledWith(expect.objectContaining({
            actor: expect.objectContaining({ uid: 'user-1' }),
            state: expect.any(Object),
            target: {
                kind: 'existing',
                quote: { ownerUid: 'user-1', quoteId: 'quote-1' },
                crmDealId: 'deal-1'
            }
        }));
        expect(dispatch).toHaveBeenCalledWith({
            type: 'QUOTE_SAVED',
            payload: expect.objectContaining({ statePatch: expect.objectContaining({ activeQuoteVersion: 3 }) })
        });
        expect(toastState.success).toHaveBeenCalled();
        expect(toastState).toHaveBeenCalledWith(
            expect.stringContaining('repareras automatiskt'),
            expect.any(Object)
        );
        expect(activityState.safeLogActivity).not.toHaveBeenCalled();
    });

    it('shows a return to the deal after saving and repairs the link without saving another revision', async () => {
        const quote = { ownerUid: 'user-1', quoteId: 'quote-1' };
        const dealId = 'deal/1';
        let publishMetadata;
        subscribeQuoteCrmLink.mockImplementation((_, onChange) => {
            publishMetadata = onChange;
            return () => {};
        });
        let finishRepair;
        quoteSaveState.repairCrm.mockImplementationOnce(() => new Promise((resolve) => { finishRepair = resolve; }));
        const { container, dispatch, rerender } = await renderSummaryExport({
            authOverrides: { canViewEverything: true, accessLevel: 'full' },
            props: { crmDealId: dealId },
            quoteRoute: '/quote/new/summary?crmDealId=deal%2F1'
        });
        const returnLink = () => [...container.querySelectorAll('a')].find((item) => item.textContent === 'Tillbaka till affären');

        expect(returnLink()).toBeUndefined();
        await clickButton(container, 'Spara offert');
        await rerender(dispatch.mock.calls[0][0].payload.statePatch);
        await act(async () => publishMetadata({
            crmDealId: null,
            crmSynchronizationIssue: { code: 'timeout', dealId, requiresRelink: false }
        }));
        expect(returnLink()?.getAttribute('href')).toBe('/crm/deals/deal%2F1');

        await clickButton(container, 'Försök reparera CRM-länken igen');
        expect(quoteSaveState.repairCrm).toHaveBeenCalledWith(expect.objectContaining({ quote, canManageAllQuotes: true }));
        expect(findButton(container, 'Spara ny version').disabled).toBe(true);
        await act(async () => {
            publishMetadata({ crmDealId: dealId, crmSynchronizationIssue: null });
            finishRepair({ status: 'repaired', quote, dealId });
        });
        expect(quoteSaveState.save).toHaveBeenCalledTimes(1);
        expect(returnLink()?.getAttribute('href')).toBe('/crm/deals/deal%2F1');
        expect(findButton(container, 'Spara ny version').disabled).toBe(false);
        expect(container.textContent).not.toContain('Försök reparera CRM-länken igen');
    });

    it('leaves retry recovery to Quote Save and keeps a failed save dirty', async () => {
        quoteSaveState.save.mockResolvedValueOnce({
            status: 'not-saved',
            failure: { code: 'persistence-ambiguous', message: 'Transport response lost.', retryable: true }
        });
        const { container, dispatch } = await renderSummaryExport();
        await clickButton(container, 'Spara offert');
        expect(quoteSaveState.save).toHaveBeenCalledTimes(1);
        expect(quoteSaveState.save.mock.calls[0][0]).not.toHaveProperty('retrySaveIntentId');
        expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'QUOTE_SAVED' }));
        expect(toastState.error).toHaveBeenCalled();
    });

    it('logs the English Excel filename when exporting in English', async () => {
        const { container } = await renderSummaryExport({
            stateOverrides: {
                quoteNumber: 'BRIXX - 260423-101',
                exportLanguage: 'en'
            }
        });

        await clickButton(container, 'Exportera Excel');

        expect(excelExportState.generateExcel).toHaveBeenCalledWith(
            expect.objectContaining({
                presentation: expect.objectContaining({ exportLanguage: 'en' }),
                commercial: expect.any(Object),
                visibility: expect.any(Object)
            })
        );
        expect(activityState.safeLogActivity).toHaveBeenCalledWith(expect.objectContaining({
            details: 'Excel exporterad: Quote.xlsx',
            metadata: expect.objectContaining({
                fileName: 'Quote.xlsx'
            })
        }));
    });

    it('passes the prepared persistence state to deep save and only saved identity to order submission', async () => {
        const { container } = await renderSummaryExport({
            authOverrides: {
                accessLevel: 'retailer',
                isRetailer: true,
                retailer: {
                    id: 'retailer-1',
                    name: 'Nordvind',
                    email: 'retailer@example.com',
                    pdfThemes: []
                }
            },
            stateOverrides: {
                activeQuoteId: 'quote-1',
                quoteNumber: 'BRIXX - 260423-101',
                activeQuoteVersion: 2,
                contractingWork: {
                    enabled: true,
                    projectName: 'Hidden retailer project',
                    rows: [{
                        id: 'hidden-work',
                        workPackage: 'Retailer-ineligible work',
                        scope: 'Saved only through preparation',
                        unit: 'work',
                        priceExVatSek: 50000
                    }],
                    margin: { enabled: true, percent: 40 },
                    ata: { enabled: true, percent: 15 }
                }
            }
        });
        await clickButton(container, 'Spara ny version');

        expect(quoteSaveState.save).toHaveBeenCalledWith(
            expect.objectContaining({
                state: expect.objectContaining({
                    contractingWork: expect.objectContaining({
                        enabled: false,
                        rows: [],
                        margin: { enabled: false, percent: 15 }
                    })
                })
            })
        );

        await clickButton(container, 'Skicka orderförfrågan');

        expect(orderRequestState.createOrderRequest).toHaveBeenCalledWith(
            expect.objectContaining({ quoteId: 'quote-1', quoteVersion: 2 })
        );
        expect(orderRequestState.createOrderRequest.mock.calls[0][0]).not.toHaveProperty('state');
        expect(orderRequestState.createOrderRequest.mock.calls[0][0]).not.toHaveProperty('summary');
        expect(orderRequestState.createOrderRequest.mock.calls[0][0]).not.toHaveProperty('preparedQuote');
    });

    it('shows the retailer order request CTA only for retailer users', async () => {
        const { container: retailerContainer } = await renderSummaryExport({
            authOverrides: {
                accessLevel: 'retailer',
                retailer: {
                    id: 'retailer-1',
                    name: 'Nordvind',
                    email: 'retailer@example.com'
                },
                isRetailer: true
            },
            stateOverrides: {
                activeQuoteId: 'quote-1',
                quoteNumber: 'BRIXX - 260423-101',
                activeQuoteVersion: 2
            }
        });

        expect(retailerContainer.textContent).toContain('Skicka orderförfrågan');

        const { container: nonRetailerContainer } = await renderSummaryExport();
        expect(nonRetailerContainer.textContent).not.toContain('Skicka orderförfrågan');
    });

    it('disables retailer order requests until the quote has been saved', async () => {
        const { container } = await renderSummaryExport({
            authOverrides: {
                accessLevel: 'retailer',
                retailer: {
                    id: 'retailer-1',
                    name: 'Nordvind',
                    email: 'retailer@example.com'
                },
                isRetailer: true
            },
            stateOverrides: {
                activeQuoteId: null,
                quoteNumber: null,
                activeQuoteVersion: 0
            }
        });

        expect(findButton(container, 'Skicka orderförfrågan').disabled).toBe(true);
        expect(container.textContent).toContain('Du kan skicka en förfrågan när offerten är sparad.');
    });

    it('creates an order request, shows a thank-you panel, and links to sent orders afterwards', async () => {
        const onOpenRetailerOrderHistory = vi.fn();
        const { container } = await renderSummaryExport({
            authOverrides: {
                accessLevel: 'retailer',
                retailer: {
                    id: 'retailer-1',
                    name: 'Nordvind',
                    email: 'retailer@example.com'
                },
                isRetailer: true
            },
            stateOverrides: {
                activeQuoteId: 'quote-1',
                quoteNumber: 'BRIXX - 260423-101',
                activeQuoteVersion: 2
            },
            props: {
                onOpenRetailerOrderHistory
            }
        });

        expect(container.textContent).toContain('Förfrågan gäller sparad version 2. Spara en ny version om du vill ta med dina ändringar.');
        await clickButton(container, 'Skicka orderförfrågan');

        expect(orderRequestState.createOrderRequest).toHaveBeenCalledTimes(1);
        expect(findButton(container, 'Orderförfrågan registrerad för v2').disabled).toBe(true);
        expect(container.textContent).toContain('Registrerad för version v2.');
        expect(container.textContent).toContain('Tack för din order!');
        expect(container.textContent).toContain('Skickad');

        await clickButton(container, 'Se skickade ordrar');
        expect(onOpenRetailerOrderHistory).toHaveBeenCalledTimes(1);
    });

    it('hides quote link copying until the quote has been saved', async () => {
        const { container } = await renderSummaryExport({
            stateOverrides: {
                activeQuoteId: null,
                activeQuoteVersion: 0
            }
        });

        expect(container.textContent).not.toContain('Kopiera länk');
    });

    it('copies the saved quote link', async () => {
        const { container } = await renderSummaryExport({
            stateOverrides: {
                activeQuoteId: 'quote-1',
                quoteNumber: 'BRIXX - 260423-101',
                activeQuoteVersion: 2
            }
        });

        await clickButton(container, 'Kopiera länk');

        expect(globalThis.navigator.clipboard.writeText).toHaveBeenCalledWith('http://localhost:3000/quotes?openQuote=quote-1&version=2');
        expect(toastState.success).toHaveBeenCalled();
    });

    it('shows an error when copying the saved quote link fails', async () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        globalThis.navigator.clipboard.writeText.mockRejectedValueOnce(new Error('denied'));
        const { container } = await renderSummaryExport({
            stateOverrides: {
                activeQuoteId: 'quote-1',
                quoteNumber: 'BRIXX - 260423-101',
                activeQuoteVersion: 2
            }
        });

        await clickButton(container, 'Kopiera länk');

        expect(consoleErrorSpy).toHaveBeenCalled();
        expect(toastState.error).toHaveBeenCalled();
    });
});
