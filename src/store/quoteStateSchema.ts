import { reconcileXdiFreight } from '../data/heaters';
import type {
    BahamaInventoryStatus,
    BahamaInventoryV2Item,
    ClickitupStockEntry,
    BuilderAddon,
    ContractingWorkRow,
    ContractingWorkState,
    GridAddonState,
    GridItemSelectionState,
    HydratedQuoteStatePayload,
    QuoteState,
    QuoteStatus,
    RawClickitupStockEntry,
    RawPersistedBuilderAddon,
    RawPersistedBuilderItem,
    RawPersistedCustomerInfo,
    RawPersistedGridLineSelection,
    RawPersistedInventoryData,
    RawPersistedSketchMeta,
    QuoteExportLanguage,
    StepInput,
    UnknownRecord
} from '../types/contracts';
import { DEFAULT_TEMPLATE_ID, getTemplateById, isBuiltinTemplateId } from '../config/legalTemplates.shared';
import { DEFAULT_PDF_THEME_ID, normalizePdfThemeId } from '../config/pdfThemes';
import { isContractingWorkProvider } from '../data/contractingCatalog';
import { DEFAULT_EXPORT_LANGUAGE, normalizeExportLanguage } from '../services/exportLocalization';
import { isContractingQuantity } from '../services/contractingWork';
import { stripPrivateQuoteStateData } from '../utils/quoteStateSanitization';
import { getGridItemsQtyTotal } from '../utils/gridAutoScale';
import { normalizeBahamaAccessoryItems } from '../services/bahamaAccessoryInventory';
import { normalizeClickitupAccessories, normalizeClickitupCounted, normalizeStockQuantity } from '../services/clickitupInventory';
import { normalizeOtherInventoryItems } from '../services/otherInventory';

export const QUOTE_STATE_STORAGE_KEY = 'offertverktyg_state';
export const CURRENT_STATE_VERSION = 9;

const VALID_QUOTE_STATUSES: QuoteStatus[] = ['draft', 'sent', 'won', 'lost', 'archived'];
const VALID_BAHAMA_STATUSES: BahamaInventoryStatus[] = ['available', 'reserved', 'needs-review', 'used', 'sold'];

function clone<T>(value: T): T {
    if (value === undefined) {
        return value;
    }
    return JSON.parse(JSON.stringify(value)) as T;
}

function isObject(value: unknown): value is UnknownRecord {
    return value != null && typeof value === 'object' && !Array.isArray(value);
}

function toRecord<T extends UnknownRecord = UnknownRecord>(value: unknown): T {
    return (isObject(value) ? value : {}) as T;
}

function cloneArray<T>(value: unknown): T[] {
    return Array.isArray(value) ? clone(value) : [];
}

function cloneValueOr<T>(value: unknown, fallback: T): T {
    return value === undefined ? fallback : clone(value as T);
}

function normalizeClickitupStockEntry(value: unknown): ClickitupStockEntry {
    const record = toRecord<RawClickitupStockEntry>(value);
    return {
        sektion: normalizeStockQuantity(record.sektion),
        dorr_h: normalizeStockQuantity(record.dorr_h),
        dorr_v: normalizeStockQuantity(record.dorr_v),
        hane_h: normalizeStockQuantity(record.hane_h),
        hane_v: normalizeStockQuantity(record.hane_v)
    };
}

function normalizeClickitupStockMap(value: unknown): QuoteState['inventoryData']['clickitup'] {
    if (!isObject(value)) {
        return {};
    }

    return Object.entries(value).reduce<QuoteState['inventoryData']['clickitup']>((acc, [size, entry]) => {
        acc[size] = normalizeClickitupStockEntry(entry);
        return acc;
    }, {});
}

function normalizeGridItemSelectionMap(value: unknown): Record<string, GridItemSelectionState> {
    if (!isObject(value)) {
        return {};
    }

    return Object.entries(value).reduce<Record<string, GridItemSelectionState>>((acc, [itemId, itemState]) => {
        const record = toRecord(itemState);
        acc[itemId] = {
            qty: normalizeNonNegativeInt(record.qty, 0),
            discountPct: toNumber(record.discountPct, 0)
        };
        return acc;
    }, {});
}

function normalizeGridAddonStateMap(value: unknown): Record<string, GridAddonState> {
    if (!isObject(value)) {
        return {};
    }

    return Object.entries(value).reduce<Record<string, GridAddonState>>((acc, [addonId, addonState]) => {
        const record = toRecord(addonState);
        const syncMode = record.syncMode === 'manual' ? 'manual' : record.syncMode === 'auto' ? 'auto' : undefined;
        const discountSyncMode = record.discountSyncMode === 'manual'
            ? 'manual'
            : record.discountSyncMode === 'global'
                ? 'global'
                : undefined;

        acc[addonId] = {
            qty: normalizeNonNegativeInt(record.qty, 0),
            discountPct: toNumber(record.discountPct, 0),
            ...(syncMode ? { syncMode } : {}),
            ...(discountSyncMode ? { discountSyncMode } : {})
        };
        return acc;
    }, {});
}

function toNumber(value: unknown, fallback: number): number;
function toNumber(value: unknown, fallback: null): number | null;
function toNumber(value: unknown, fallback: number | null = 0): number | null {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizePositiveInt(value: unknown, fallback: number): number {
    const parsed = Number.parseInt(String(value), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeNonNegativeInt(value: unknown, fallback = 0): number {
    const parsed = Number.parseInt(String(value), 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function normalizeNonNegativeNumber(value: unknown, fallback = 0): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : fallback;
}

function normalizeDraftUpdatedAtMs(value: unknown): number | null {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
}

function normalizePercentage(value: unknown, fallback: number): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : fallback;
}

function preserveText(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

function normalizeContractingWork(value: unknown): ContractingWorkState {
    const record = toRecord(value);
    const margin = toRecord(record.margin);
    const ata = toRecord(record.ata);
    const provider = isContractingWorkProvider(record.provider) ? record.provider : undefined;
    const seenServices = new Set<string>();

    return {
        enabled: record.enabled === true,
        ...(provider ? { provider } : {}),
        projectName: preserveText(record.projectName),
        rows: Array.isArray(record.rows)
            ? record.rows.flatMap<ContractingWorkRow>((row, index) => {
                const safeRow = toRecord(row);
                const id = preserveText(safeRow.id).trim();
                const workPackage = preserveText(safeRow.workPackage);
                const scope = preserveText(safeRow.scope);
                const unit = preserveText(safeRow.unit);

                if (provider) {
                    const { quantity, unitPriceExVatSek } = safeRow;
                    if (!id || seenServices.has(id) || !workPackage.trim()
                        || !isContractingQuantity(quantity) || typeof unitPriceExVatSek !== 'number'
                        || !Number.isFinite(unitPriceExVatSek) || unitPriceExVatSek < 0
                        || !Number.isFinite(quantity * unitPriceExVatSek)) {
                        return [];
                    }

                    seenServices.add(id);
                    return [{ id, workPackage, scope, unit, quantity, unitPriceExVatSek,
                        priceExVatSek: quantity * unitPriceExVatSek }];
                }

                return [{
                    id: id || `contracting_work_row_${index + 1}`,
                    workPackage,
                    scope,
                    unit,
                    priceExVatSek: normalizeNonNegativeNumber(safeRow.priceExVatSek)
                }];
            })
            : [],
        margin: {
            enabled: margin.enabled === true,
            percent: normalizePercentage(margin.percent, 15)
        },
        ata: {
            enabled: ata.enabled === true,
            percent: normalizePercentage(ata.percent, 15)
        }
    };
}

function normalizeOptionalDisplayName(value: unknown): string | undefined {
    const normalized = String(value ?? '').trim();
    return normalized.length > 0 ? normalized : undefined;
}

function normalizeInventoryString(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

function normalizeBahamaInventoryStatus(value: unknown): BahamaInventoryStatus {
    const normalized = normalizeInventoryString(value).toLowerCase();
    return VALID_BAHAMA_STATUSES.includes(normalized as BahamaInventoryStatus)
        ? (normalized as BahamaInventoryStatus)
        : 'available';
}

function normalizeBahamaV2Items(value: unknown): BahamaInventoryV2Item[] {
    if (!Array.isArray(value)) {
        return [];
    }

    const seen = new Set<string>();
    const now = new Date().toISOString();
    return value.flatMap((entry) => {
        const record = toRecord(entry);
        const id = normalizeInventoryString(record.id);
        if (!id || seen.has(id)) {
            return [];
        }
        seen.add(id);

        const properties = toRecord(record.properties);
        const rawManualValue = record.manualValueSek;
        const parsedManualValue = rawManualValue === null || rawManualValue === undefined || rawManualValue === ''
            ? NaN
            : Number(typeof rawManualValue === 'string' ? rawManualValue.replace(/\s+/g, '').replace(',', '.') : rawManualValue);
        const manualValueSek = Number.isFinite(parsedManualValue) && parsedManualValue >= 0
            ? Math.round(parsedManualValue)
            : undefined;
        return [{
            qrId: normalizeInventoryString(record.qrId),
            id,
            type: normalizeInventoryString(record.type),
            size: normalizeInventoryString(record.size),
            status: normalizeBahamaInventoryStatus(record.status),
            location: normalizeInventoryString(record.location),
            properties: {
                stativ: normalizeInventoryString(properties.stativ),
                textil: normalizeInventoryString(properties.textil),
                fot: normalizeInventoryString(properties.fot),
                belysning: normalizeInventoryString(properties.belysning),
                varme: normalizeInventoryString(properties.varme)
            },
            comment: normalizeInventoryString(record.comment),
            ...(manualValueSek !== undefined ? { manualValueSek } : {}),
            createdAt: normalizeInventoryString(record.createdAt) || now,
            updatedAt: normalizeInventoryString(record.updatedAt) || normalizeInventoryString(record.createdAt) || now,
            updatedByUid: normalizeInventoryString(record.updatedByUid),
            updatedByEmail: normalizeInventoryString(record.updatedByEmail)
        }];
    });
}

function parseValidityDays(value: unknown): number | null {
    const match = String(value ?? '').match(/(\d+)/);
    if (!match) return null;
    const parsed = Number.parseInt(match[1], 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function formatValidityLabel(days: number): string {
    return `${days} dagar`;
}

function normalizeQuoteStatus(status: unknown): QuoteStatus {
    const normalized = String(status || '').toLowerCase();
    return VALID_QUOTE_STATUSES.includes(normalized as QuoteStatus) ? (normalized as QuoteStatus) : 'draft';
}

function normalizeStep(step: unknown, fallback: StepInput = 0): StepInput {
    if (typeof step === 'number' && Number.isFinite(step)) return step;
    if (typeof step === 'string' && step.trim()) return step;
    return fallback;
}

function normalizeInventoryData(value: RawPersistedInventoryData | unknown): QuoteState['inventoryData'] {
    const record = toRecord<RawPersistedInventoryData>(value);

    return {
        bahama: cloneArray(record.bahama),
        bahamaV2: normalizeBahamaV2Items(record.bahamaV2),
        bahamaAccessories: normalizeBahamaAccessoryItems(record.bahamaAccessories),
        clickitup: normalizeClickitupStockMap(record.clickitup),
        clickitupAccessories: normalizeClickitupAccessories(record.clickitupAccessories),
        clickitupCounted: normalizeClickitupCounted(record.clickitupCounted),
        otherItems: normalizeOtherInventoryItems(record.otherItems),
        notes: typeof record.notes === 'string' ? record.notes : ''
    };
}

function normalizeGridCustomAddonsByCategory(
    value: unknown
): QuoteState['gridSelections'][string]['customAddonsByCategory'] {
    if (!isObject(value)) {
        return {};
    }

    return Object.entries(value).reduce<QuoteState['gridSelections'][string]['customAddonsByCategory']>((acc, [categoryId, rows]) => {
        acc[categoryId] = Array.isArray(rows)
            ? rows.map((row, index) => {
                const safeRow = toRecord(row);
                return {
                    id: String(safeRow.id || `custom_addon_${index}`),
                    name: String(safeRow.name || ''),
                    price: toNumber(safeRow.price, 0),
                    qty: normalizeNonNegativeInt(safeRow.qty, 1),
                    discountPct: toNumber(safeRow.discountPct, 0)
                };
            })
            : [];
        return acc;
    }, {});
}

function normalizeGridCustomItems(value: unknown): NonNullable<QuoteState['gridSelections'][string]['customItems']> {
    if (!Array.isArray(value)) {
        return [];
    }

    return value.map((row, index) => {
        const safeRow = toRecord(row);
        return {
            id: String(safeRow.id || `custom_item_${index}`),
            name: String(safeRow.name || ''),
            size: String(safeRow.size || ''),
            price: toNumber(safeRow.price, 0),
            qty: normalizeNonNegativeInt(safeRow.qty, 1),
            discountPct: toNumber(safeRow.discountPct, 0)
        };
    });
}

function normalizeGridSelections(value: unknown): QuoteState['gridSelections'] {
    if (!isObject(value)) {
        return {};
    }

    return Object.entries(value).reduce<QuoteState['gridSelections']>((acc, [lineId, lineSelection]) => {
        const key = lineId === 'ClickitUP' ? 'ClickitUp' : lineId;
        const safeLineSelection = toRecord<RawPersistedGridLineSelection>(lineSelection);

        acc[key] = {
            items: normalizeGridItemSelectionMap(safeLineSelection.items),
            addons: normalizeGridAddonStateMap(safeLineSelection.addons),
            customAddonsByCategory: normalizeGridCustomAddonsByCategory(safeLineSelection.customAddonsByCategory),
            customItems: normalizeGridCustomItems(safeLineSelection.customItems),
            rowOrder: Array.isArray(safeLineSelection.rowOrder)
                ? [...new Set(safeLineSelection.rowOrder.filter((key): key is string => typeof key === 'string' && key.length > 0))]
                : []
        };
        return acc;
    }, {});
}

function normalizeBuilderAddon(addon: unknown, index: number): BuilderAddon {
    const safeAddon = toRecord<RawPersistedBuilderAddon>(addon);
    const isCustom = safeAddon.isCustom === true;

    if (!isCustom) {
        return {
            id: String(safeAddon.id || `addon_${index}`),
            qty: normalizePositiveInt(safeAddon.qty, 1),
            discountPct: toNumber(safeAddon.discountPct, 0),
            displayName: normalizeOptionalDisplayName(safeAddon.displayName)
        };
    }

    return {
        id: String(safeAddon.id || `custom_builder_addon_${index}`),
        qty: normalizePositiveInt(safeAddon.qty, 1),
        discountPct: toNumber(safeAddon.discountPct, 0),
        isCustom: true,
        name: String(safeAddon.name || ''),
        price: toNumber(safeAddon.price, 0),
        categoryId: String(safeAddon.categoryId || '__uncategorized__'),
        displayName: normalizeOptionalDisplayName(safeAddon.displayName)
    };
}

function normalizeBuilderItems(value: unknown): QuoteState['builderItems'] {
    if (!Array.isArray(value)) {
        return [];
    }

    return reconcileXdiFreight(value.map((item, index) => {
        const safeItem = toRecord<RawPersistedBuilderItem>(item);
        const source = normalizeOptionalDisplayName(safeItem.source);
        const sourceType = normalizeOptionalDisplayName(safeItem.sourceType);
        return {
            id: String(safeItem.id || `builder_item_${index}`),
            line: String(safeItem.line || ''),
            model: String(safeItem.model || ''),
            size: String(safeItem.size || ''),
            qty: normalizePositiveInt(safeItem.qty, 1),
            discountPct: toNumber(safeItem.discountPct, 0),
            displayName: normalizeOptionalDisplayName(safeItem.displayName),
            addons: Array.isArray(safeItem.addons)
                ? safeItem.addons.map((addon, addonIndex) => normalizeBuilderAddon(addon, addonIndex))
                : [],
            ...(source ? { source } : {}),
            ...(sourceType ? { sourceType } : {})
        };
    }));
}

function createBaseInitialState(): QuoteState {
    const defaultTemplate = getTemplateById(DEFAULT_TEMPLATE_ID);

    return {
        stateVersion: CURRENT_STATE_VERSION,
        draftUpdatedAtMs: null,
        step: 0,
        selectedLines: [],
        builderItems: [],
        gridSelections: {},
        customCosts: [],
        contractingWork: {
            enabled: false,
            projectName: '',
            rows: [],
            margin: {
                enabled: false,
                percent: 15
            },
            ata: {
                enabled: false,
                percent: 15
            }
        },
        includesVat: false,
        globalDiscountPct: 0,
        prevGlobalDiscountPct: 0,
        exchangeRate: 12.2,
        customerInfo: {
            name: '',
            company: '',
            email: '',
            reference: '',
            customerReference: '',
            date: '',
            validity: '30 dagar',
            extraNotes: ''
        },
        inventoryData: { bahama: [], bahamaV2: [], bahamaAccessories: [], clickitup: {}, clickitupAccessories: {}, clickitupCounted: {}, otherItems: [], notes: '' },
        cloudInventoryData: { bahama: [], bahamaV2: [], bahamaAccessories: [], clickitup: {}, clickitupAccessories: {}, clickitupCounted: {}, otherItems: [], notes: '' },
        sketchDraft: null,
        advancedSketchDraft: null,
        sketchMeta: { addedBahamaLine: false, addedFiestaLine: false },
        inventoryBasket: [],
        activeQuoteId: null,
        quoteNumber: null,
        activeQuoteVersion: 0,
        quoteStatus: 'draft',
        includeTerms: true,
        termsText: defaultTemplate?.body || '',
        termsTemplateId: DEFAULT_TEMPLATE_ID,
        termsCustomized: false,
        includeSignatureBlock: false,
        includePaymentBox: false,
        includeSustainabilityBlock: true,
        hideZeroDiscountReferencesInPdf: false,
        pdfThemeId: DEFAULT_PDF_THEME_ID,
        exportLanguage: DEFAULT_EXPORT_LANGUAGE,
        paymentTermsDays: 30,
        quoteValidityDays: 30
    };
}

export function createInitialQuoteState(): QuoteState {
    return clone(createBaseInitialState());
}

function migrateV0ToV1(rawState: UnknownRecord = {}): UnknownRecord {
    const next = toRecord(rawState);
    const customerInfo = toRecord<RawPersistedCustomerInfo>(next.customerInfo);
    const validityFromCustomer = parseValidityDays(customerInfo.validity);
    const inventoryData = normalizeInventoryData(next.inventoryData);
    const cloudInventoryData = Object.prototype.hasOwnProperty.call(next, 'cloudInventoryData')
        ? normalizeInventoryData(next.cloudInventoryData)
        : clone(inventoryData);
    const sketchMeta = toRecord<RawPersistedSketchMeta>(next.sketchMeta);

    return {
        ...next,
        stateVersion: 1,
        step: normalizeStep(next.step, 0),
        selectedLines: Array.isArray(next.selectedLines)
            ? clone(next.selectedLines).map((line) => line === 'ClickitUP' ? 'ClickitUp' : String(line))
            : [],
        builderItems: normalizeBuilderItems(next.builderItems),
        gridSelections: normalizeGridSelections(next.gridSelections),
        customCosts: cloneArray(next.customCosts),
        includesVat: Boolean(next.includesVat),
        globalDiscountPct: toNumber(next.globalDiscountPct, 0),
        prevGlobalDiscountPct: toNumber(next.prevGlobalDiscountPct, toNumber(next.globalDiscountPct, 0)),
        exchangeRate: toNumber(next.exchangeRate, 12.2),
        customerInfo: {
            ...customerInfo,
            name: String(customerInfo.name || ''),
            company: String(customerInfo.company || ''),
            email: String(customerInfo.email || ''),
            reference: String(customerInfo.reference || ''),
            customerReference: String(customerInfo.customerReference || ''),
            date: String(customerInfo.date || ''),
            validity: String(customerInfo.validity || formatValidityLabel(normalizePositiveInt(next.quoteValidityDays, validityFromCustomer || 30))),
            extraNotes: String(customerInfo.extraNotes || '')
        },
        inventoryData,
        cloudInventoryData,
        sketchDraft: Object.prototype.hasOwnProperty.call(next, 'sketchDraft') ? cloneValueOr(next.sketchDraft, null) : null,
        advancedSketchDraft: Object.prototype.hasOwnProperty.call(next, 'advancedSketchDraft') ? cloneValueOr(next.advancedSketchDraft, null) : null,
        sketchMeta: {
            addedBahamaLine: Boolean(sketchMeta.addedBahamaLine),
            addedFiestaLine: Boolean(sketchMeta.addedFiestaLine)
        },
        inventoryBasket: cloneArray(next.inventoryBasket),
        activeQuoteId: next.activeQuoteId ? String(next.activeQuoteId) : null,
        quoteNumber: next.quoteNumber ? String(next.quoteNumber) : null,
        activeQuoteVersion: toNumber(next.activeQuoteVersion, 0),
        quoteStatus: normalizeQuoteStatus(next.quoteStatus),
        includeTerms: next.includeTerms !== false,
        termsText: typeof next.termsText === 'string' ? next.termsText : '',
        termsTemplateId: typeof next.termsTemplateId === 'string' && next.termsTemplateId
            ? next.termsTemplateId
            : DEFAULT_TEMPLATE_ID,
        termsCustomized: Boolean(next.termsCustomized),
        includeSignatureBlock: next.includeSignatureBlock === true,
        includePaymentBox: next.includePaymentBox === true,
        hideZeroDiscountReferencesInPdf: next.hideZeroDiscountReferencesInPdf === true,
        exportLanguage: normalizeExportLanguage(next.exportLanguage),
        paymentTermsDays: normalizePositiveInt(next.paymentTermsDays, 30),
        quoteValidityDays: normalizePositiveInt(next.quoteValidityDays, validityFromCustomer || 30)
    };
}

function migrateV1ToV2(rawState: UnknownRecord = {}): UnknownRecord {
    const next = toRecord(rawState);

    return {
        ...next,
        stateVersion: 2,
        pdfThemeId: normalizePdfThemeId(next.pdfThemeId)
    };
}

function migrateV2ToV3(rawState: UnknownRecord = {}): UnknownRecord {
    const next = toRecord(rawState);

    return {
        ...next,
        stateVersion: 3,
        exportLanguage: normalizeExportLanguage(next.exportLanguage)
    };
}

function migrateV3ToV4(rawState: UnknownRecord = {}): UnknownRecord {
    const next = toRecord(rawState);

    return {
        ...next,
        stateVersion: 4,
        contractingWork: normalizeContractingWork(next.contractingWork)
    };
}

function migrateV4ToV5(rawState: UnknownRecord = {}): UnknownRecord {
    const next = toRecord(rawState);

    return {
        ...next,
        stateVersion: 5,
        contractingWork: normalizeContractingWork(next.contractingWork)
    };
}

function migrateV5ToV6(rawState: UnknownRecord = {}): UnknownRecord {
    const next = toRecord(rawState);

    return {
        ...next,
        stateVersion: 6,
        draftUpdatedAtMs: normalizeDraftUpdatedAtMs(next.draftUpdatedAtMs)
    };
}

function migrateV6ToV7(rawState: UnknownRecord = {}): UnknownRecord {
    const next = toRecord(rawState);
    const gridSelections = normalizeGridSelections(next.gridSelections);
    const previousGlobalDiscount = normalizePercentage(next.globalDiscountPct, 0);

    for (const lineId of ['ClickitUp', 'ClickitUpFixed']) {
        const lineSelection = gridSelections[lineId];
        if (!lineSelection) continue;

        const freight = lineSelection.addons.frakt_glas;
        if (freight?.discountSyncMode !== 'global' && freight) continue;
        if (!freight && (previousGlobalDiscount === 0 || getGridItemsQtyTotal(lineSelection) === 0)) continue;

        lineSelection.addons.frakt_glas = {
            ...(freight || { qty: 0 }),
            discountPct: previousGlobalDiscount,
            syncMode: freight?.syncMode ?? 'auto',
            discountSyncMode: 'manual'
        };
    }

    return {
        ...next,
        stateVersion: 7,
        gridSelections
    };
}

function migrateV7ToV8(rawState: UnknownRecord = {}): UnknownRecord {
    const next = toRecord(rawState);
    return {
        ...next,
        stateVersion: 8,
        gridSelections: normalizeGridSelections(next.gridSelections)
    };
}

function migrateV8ToV9(rawState: UnknownRecord = {}): UnknownRecord {
    const next = toRecord(rawState);
    return {
        ...next,
        stateVersion: 9,
        includeSustainabilityBlock: next.includeSustainabilityBlock !== false
    };
}

export function migrateQuoteState(fromVersion: unknown, rawState: unknown): UnknownRecord {
    let version = Number.isFinite(Number(fromVersion)) ? Number(fromVersion) : 0;
    let nextState: UnknownRecord = isObject(rawState) ? clone(rawState) : {};

    while (version < CURRENT_STATE_VERSION) {
        if (version === 0) {
            nextState = migrateV0ToV1(nextState);
            version = 1;
            continue;
        }

        if (version === 1) {
            nextState = migrateV1ToV2(nextState);
            version = 2;
            continue;
        }

        if (version === 2) {
            nextState = migrateV2ToV3(nextState);
            version = 3;
            continue;
        }

        if (version === 3) {
            nextState = migrateV3ToV4(nextState);
            version = 4;
            continue;
        }

        if (version === 4) {
            nextState = migrateV4ToV5(nextState);
            version = 5;
            continue;
        }

        if (version === 5) {
            nextState = migrateV5ToV6(nextState);
            version = 6;
            continue;
        }

        if (version === 6) {
            nextState = migrateV6ToV7(nextState);
            version = 7;
            continue;
        }

        if (version === 7) {
            nextState = migrateV7ToV8(nextState);
            version = 8;
            continue;
        }

        if (version === 8) {
            nextState = migrateV8ToV9(nextState);
            version = 9;
            continue;
        }

        break;
    }

    return nextState;
}

export function hydrateQuoteState(input: HydratedQuoteStatePayload): QuoteState {
    const initialState = createInitialQuoteState();
    if (!isObject(input)) {
        return initialState;
    }

    const rawState = stripPrivateQuoteStateData(clone(input)) as UnknownRecord;
    const rawVersion = Object.prototype.hasOwnProperty.call(rawState, 'stateVersion')
        ? Number(rawState.stateVersion)
        : 0;

    let migratedState: UnknownRecord = rawState;
    if (rawVersion > CURRENT_STATE_VERSION) {
        console.warn(
            `Quote state version ${rawVersion} is newer than supported version ${CURRENT_STATE_VERSION}. Conservatively hydrating known fields.`
        );
    } else {
        migratedState = stripPrivateQuoteStateData(migrateQuoteState(rawVersion, rawState)) as UnknownRecord;
    }

    const mergedState: QuoteState & UnknownRecord = { ...initialState, ...migratedState };
    const customerInfoSource = toRecord<RawPersistedCustomerInfo>(mergedState.customerInfo);
    const validityFromCustomer = parseValidityDays(customerInfoSource.validity);
    const normalizedValidityDays = normalizePositiveInt(
        mergedState.quoteValidityDays,
        validityFromCustomer || initialState.quoteValidityDays
    );
    const safeTemplateId = typeof mergedState.termsTemplateId === 'string' && mergedState.termsTemplateId
        ? mergedState.termsTemplateId
        : DEFAULT_TEMPLATE_ID;
    const builtinTemplate = isBuiltinTemplateId(safeTemplateId) ? getTemplateById(safeTemplateId) : null;
    const inventoryData = normalizeInventoryData(mergedState.inventoryData);
    const cloudInventoryData = Object.prototype.hasOwnProperty.call(mergedState, 'cloudInventoryData')
        ? normalizeInventoryData(mergedState.cloudInventoryData)
        : clone(inventoryData);
    const normalizedGlobalDiscount = toNumber(mergedState.globalDiscountPct, initialState.globalDiscountPct);
    const sketchMeta = toRecord<RawPersistedSketchMeta>(mergedState.sketchMeta);
    return {
        stateVersion: CURRENT_STATE_VERSION,
        draftUpdatedAtMs: normalizeDraftUpdatedAtMs(mergedState.draftUpdatedAtMs),
        step: normalizeStep(mergedState.step, initialState.step),
        selectedLines: Array.isArray(mergedState.selectedLines)
            ? clone(mergedState.selectedLines).map((line) => line === 'ClickitUP' ? 'ClickitUp' : String(line))
            : [],
        builderItems: normalizeBuilderItems(mergedState.builderItems),
        gridSelections: normalizeGridSelections(mergedState.gridSelections),
        customCosts: Array.isArray(mergedState.customCosts)
            ? mergedState.customCosts.map((cost) => {
                const safeCost = toRecord(cost);
                return {
                    description: String(safeCost.description || ''),
                    price: toNumber(safeCost.price, 0),
                    qty: normalizeNonNegativeInt(safeCost.qty, 1),
                    discountPct: toNumber(safeCost.discountPct, 0)
                };
            })
            : [],
        contractingWork: normalizeContractingWork(mergedState.contractingWork),
        includesVat: Boolean(mergedState.includesVat),
        globalDiscountPct: normalizedGlobalDiscount,
        prevGlobalDiscountPct: toNumber(mergedState.prevGlobalDiscountPct, normalizedGlobalDiscount),
        exchangeRate: toNumber(mergedState.exchangeRate, initialState.exchangeRate),
        customerInfo: {
            name: String(customerInfoSource.name || ''),
            company: String(customerInfoSource.company || ''),
            email: String(customerInfoSource.email || ''),
            reference: String(customerInfoSource.reference || ''),
            customerReference: String(customerInfoSource.customerReference || ''),
            date: String(customerInfoSource.date || ''),
            validity: formatValidityLabel(normalizedValidityDays),
            extraNotes: String(customerInfoSource.extraNotes || '')
        },
        inventoryData,
        cloudInventoryData,
        sketchDraft: Object.prototype.hasOwnProperty.call(mergedState, 'sketchDraft')
            ? cloneValueOr(mergedState.sketchDraft, initialState.sketchDraft)
            : initialState.sketchDraft,
        advancedSketchDraft: Object.prototype.hasOwnProperty.call(mergedState, 'advancedSketchDraft')
            ? cloneValueOr(mergedState.advancedSketchDraft, initialState.advancedSketchDraft)
            : initialState.advancedSketchDraft,
        sketchMeta: {
            ...initialState.sketchMeta,
            addedBahamaLine: Boolean(sketchMeta.addedBahamaLine),
            addedFiestaLine: Boolean(sketchMeta.addedFiestaLine)
        },
        inventoryBasket: cloneArray(mergedState.inventoryBasket),
        activeQuoteId: mergedState.activeQuoteId ? String(mergedState.activeQuoteId) : null,
        quoteNumber: mergedState.quoteNumber ? String(mergedState.quoteNumber) : null,
        activeQuoteVersion: toNumber(mergedState.activeQuoteVersion, initialState.activeQuoteVersion),
        quoteStatus: normalizeQuoteStatus(mergedState.quoteStatus),
        includeTerms: mergedState.includeTerms !== false,
        termsTemplateId: safeTemplateId,
        termsText: typeof mergedState.termsText === 'string' && mergedState.termsText.trim().length > 0
            ? mergedState.termsText
            : (builtinTemplate?.body || initialState.termsText),
        termsCustomized: typeof mergedState.termsCustomized === 'boolean'
            ? mergedState.termsCustomized
            : false,
        includeSignatureBlock: mergedState.includeSignatureBlock === true,
        includePaymentBox: mergedState.includePaymentBox === true,
        includeSustainabilityBlock: mergedState.includeSustainabilityBlock !== false,
        hideZeroDiscountReferencesInPdf: mergedState.hideZeroDiscountReferencesInPdf === true,
        pdfThemeId: normalizePdfThemeId(mergedState.pdfThemeId),
        exportLanguage: normalizeExportLanguage(mergedState.exportLanguage) as QuoteExportLanguage,
        paymentTermsDays: normalizePositiveInt(mergedState.paymentTermsDays, initialState.paymentTermsDays),
        quoteValidityDays: normalizedValidityDays
    };
}
