import { getBuilderCatalogLine } from '../data/catalogLookup';
import type { BahamaInventoryStatus, BahamaInventoryV2Item } from '../types/contracts';
import { clampMarginPct, DEFAULT_QUOTE_MARGINS_BY_LINE } from './marginSettingsService';

export type BahamaCatalogModelKey = 'Jumbrella' | 'Pure' | 'Jumbrella XL' | 'One';

export const DEFAULT_BAHAMA_EXCHANGE_RATE = 12.2;

export interface BahamaValueBucket {
    qty: number;
    retailEur: number;
    retailSek: number;
    costSek: number;
}

export interface BahamaParasolValuationRow {
    qrId: string;
    id: string;
    type: string;
    modelKey: BahamaCatalogModelKey | null;
    size: string;
    status: BahamaInventoryStatus;
    priced: boolean;
    isManualValue: boolean;
    manualValueSek: number | null;
    baseEur: number;
    textileDeductionEur: number;
    heatingEur: number;
    lightingEur: number;
    frameEur: number;
    totalRetailEur: number;
    retailSek: number;
    costSek: number;
    missingTextile: boolean;
    heatingLabel: string | null;
    lightingLabel: string | null;
    frameLabel: string | null;
    unpricedReason: string | null;
}

export interface BahamaInventoryValuation {
    marginPct: number;
    exchangeRate: number;
    active: {
        total: BahamaValueBucket;
        byModel: Record<BahamaCatalogModelKey, BahamaValueBucket>;
        missingTextileCount: number;
        missingTextileDeductionEur: number;
        missingTextileDeductionCostSek: number;
        addonsEur: number;
        addonsCostSek: number;
        manualValueCount: number;
        unpricedItems: BahamaParasolValuationRow[];
        rows: BahamaParasolValuationRow[];
    };
    used: {
        total: BahamaValueBucket;
        missingTextileCount: number;
        manualValueCount: number;
        unpricedCount: number;
        rows: BahamaParasolValuationRow[];
    };
    soldCount: number;
}

interface BahamaModelPricingTable {
    sizePrices: Map<string, number>;
    textilePrices: Map<string, number>;
    classicLightEur: number;
    magicLightEur: number;
    heatersEur: number;
    premodEur: number;
    fancyFrameEur: number;
}

type BahamaCatalogPricing = Record<BahamaCatalogModelKey, BahamaModelPricingTable>;

function parseNumericToken(token: string): number | null {
    const parsed = Number.parseFloat(token.replace(',', '.'));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function formatNormalizedNumber(value: number): string {
    return String(Number(value.toFixed(4)));
}

export function normalizeBahamaSizeKey(value: string): string | null {
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }

    const lower = trimmed.toLocaleLowerCase('sv-SE');
    const twoDimMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/);
    if (twoDimMatch) {
        const first = parseNumericToken(twoDimMatch[1]);
        const second = parseNumericToken(twoDimMatch[2]);
        if (first != null && second != null) {
            const ordered = first <= second ? [first, second] : [second, first];
            return `dim:${formatNormalizedNumber(ordered[0])}x${formatNormalizedNumber(ordered[1])}`;
        }
    }

    const isRound = lower.includes('rund') || trimmed.includes('*') || trimmed.includes('Ø') || trimmed.includes('ø');
    if (isRound) {
        const roundMatch = lower.match(/(\d+(?:[.,]\d+)?)/);
        if (roundMatch) {
            const diameter = parseNumericToken(roundMatch[1]);
            if (diameter != null) {
                return `round:${formatNormalizedNumber(diameter)}`;
            }
        }
    }

    return null;
}

export function resolveBahamaCatalogModel(typeValue: string): BahamaCatalogModelKey | null {
    const normalized = typeValue.trim().toLowerCase();
    if (normalized === 'jumbrella') {
        return 'Jumbrella';
    }
    if (normalized === 'pure') {
        return 'Pure';
    }
    if (normalized === 'xl' || normalized === 'jumbrella xl') {
        return 'Jumbrella XL';
    }
    if (normalized === 'one' || normalized === 'bahama one') {
        return 'One';
    }
    return null;
}

function buildAddonMap(modelKey: BahamaCatalogModelKey): Map<string, number> {
    const lineData = getBuilderCatalogLine('BaHaMa');
    const modelData = lineData?.models?.[modelKey];
    const addonPrices = new Map<string, number>();

    for (const category of modelData?.addonCategories || []) {
        for (const item of category.items || []) {
            if (Number.isFinite(item.price)) {
                addonPrices.set(item.id, Number(item.price));
            }
        }
    }

    return addonPrices;
}

function buildModelPricingTable(modelKey: BahamaCatalogModelKey): BahamaModelPricingTable {
    const lineData = getBuilderCatalogLine('BaHaMa');
    const modelData = lineData?.models?.[modelKey];
    const sizePrices = new Map<string, number>();
    const textilePrices = new Map<string, number>();

    for (const [sizeLabel, entry] of Object.entries(modelData?.sizes || {})) {
        const sizeKey = normalizeBahamaSizeKey(sizeLabel);
        if (sizeKey && Number.isFinite(entry?.price)) {
            sizePrices.set(sizeKey, Number(entry.price));
        }
    }

    for (const category of modelData?.addonCategories || []) {
        const categoryNameLower = String(category.name || '').toLocaleLowerCase('sv-SE');
        const categoryIdLower = String(category.id || '').toLocaleLowerCase('sv-SE');
        const isBaseTextileCategory = categoryNameLower.startsWith('textilduk')
            && !categoryNameLower.includes('kappa')
            && !categoryNameLower.includes('uppgradering')
            && !categoryIdLower.includes('valance');

        if (!isBaseTextileCategory) {
            continue;
        }

        for (const item of category.items || []) {
            if (!Number.isFinite(item.price)) {
                continue;
            }
            if (item.id === 'jumb_textil_35x35_rek') {
                textilePrices.set('dim:3x3.5', Number(item.price));
                continue;
            }
            const sizeKey = normalizeBahamaSizeKey(item.name);
            if (sizeKey) {
                textilePrices.set(sizeKey, Number(item.price));
            }
        }
    }

    const addons = buildAddonMap(modelKey);
    if (modelKey === 'Jumbrella') {
        return {
            sizePrices,
            textilePrices,
            classicLightEur: addons.get('classic_light') ?? 0,
            magicLightEur: addons.get('magic_light') ?? 0,
            heatersEur: addons.get('heating_4_kvarts') ?? 0,
            premodEur: addons.get('premod_heating') ?? 0,
            fancyFrameEur: addons.get('jumb_frame_fancy') ?? 0
        };
    }

    if (modelKey === 'Jumbrella XL') {
        return {
            sizePrices,
            textilePrices,
            classicLightEur: addons.get('xl_classic_light_4') ?? 0,
            magicLightEur: addons.get('xl_magic_light') ?? 0,
            heatersEur: addons.get('xl_kvarts_flex') ?? 0,
            premodEur: addons.get('xl_premod_heating') ?? 0,
            fancyFrameEur: addons.get('xl_frame_fancy') ?? 0
        };
    }

    if (modelKey === 'One') {
        return {
            sizePrices,
            textilePrices,
            classicLightEur: addons.get('one_led_spotlight') ?? 0,
            magicLightEur: addons.get('one_led_strips_8_comfort') ?? 0,
            heatersEur: 0,
            premodEur: 0,
            fancyFrameEur: 0
        };
    }

    return {
        sizePrices,
        textilePrices,
        classicLightEur: 0,
        magicLightEur: 0,
        heatersEur: 0,
        premodEur: 0,
        fancyFrameEur: 0
    };
}

const CATALOG_PRICING: BahamaCatalogPricing = {
    Jumbrella: buildModelPricingTable('Jumbrella'),
    Pure: buildModelPricingTable('Pure'),
    'Jumbrella XL': buildModelPricingTable('Jumbrella XL'),
    One: buildModelPricingTable('One')
};

function createEmptyBucket(): BahamaValueBucket {
    return { qty: 0, retailEur: 0, retailSek: 0, costSek: 0 };
}

function addToBucket(
    bucket: BahamaValueBucket,
    retailEur: number,
    retailSek: number,
    costSek: number
): void {
    bucket.qty += 1;
    bucket.retailEur += retailEur;
    bucket.retailSek += retailSek;
    bucket.costSek += costSek;
}

export function isMissingBahamaTextile(textile: string): boolean {
    const normalized = textile.trim().toLocaleLowerCase('sv-SE');
    return normalized === ''
        || normalized === 'ingen'
        || normalized === 'saknas'
        || normalized === 'ingen duk'
        || normalized === 'utan duk'
        || normalized === 'none'
        || normalized === '-';
}

function resolveHeatingAdjustment(
    table: BahamaModelPricingTable,
    heatValue: string
): { eur: number; label: string | null } {
    const normalized = heatValue.trim().toLocaleLowerCase('sv-SE');
    if (!normalized || normalized === 'ingen' || normalized === 'none' || normalized === '-') {
        return { eur: 0, label: null };
    }
    if (normalized.includes('premod')) {
        return table.premodEur > 0
            ? { eur: table.premodEur, label: 'Premod' }
            : { eur: 0, label: null };
    }
    if (
        normalized === 'heaters'
        || normalized.includes('heater')
        || normalized.includes('värme')
        || normalized.includes('varme')
        || normalized.includes('radiator')
        || normalized.includes('kvarts')
    ) {
        return table.heatersEur > 0
            ? { eur: table.heatersEur, label: 'Värme' }
            : { eur: 0, label: null };
    }
    return { eur: 0, label: null };
}

function resolveLightingAdjustment(
    table: BahamaModelPricingTable,
    lightingValue: string
): { eur: number; label: string | null } {
    const normalized = lightingValue.trim().toLocaleLowerCase('sv-SE');
    if (!normalized || normalized === 'ingen' || normalized === 'none' || normalized === '-') {
        return { eur: 0, label: null };
    }
    if (normalized.includes('magic')) {
        return table.magicLightEur > 0
            ? { eur: table.magicLightEur, label: 'Magic' }
            : { eur: 0, label: null };
    }
    if (normalized.includes('classic')) {
        return table.classicLightEur > 0
            ? { eur: table.classicLightEur, label: 'Classic' }
            : { eur: 0, label: null };
    }
    return { eur: 0, label: null };
}

function resolveFrameAdjustment(
    table: BahamaModelPricingTable,
    frameValue: string
): { eur: number; label: string | null } {
    const normalized = frameValue.trim().toLocaleLowerCase('sv-SE');
    if (
        normalized === 'oak'
        || normalized === 'rust'
        || normalized === 'concrete'
        || normalized.includes('fancy')
    ) {
        return table.fancyFrameEur > 0
            ? { eur: table.fancyFrameEur, label: frameValue.trim() }
            : { eur: 0, label: null };
    }
    return { eur: 0, label: null };
}

export function sanitizeExchangeRate(value: unknown, fallback = DEFAULT_BAHAMA_EXCHANGE_RATE): number {
    const parsed = typeof value === 'string'
        ? Number.parseFloat(value.replace(',', '.'))
        : Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function valuateBahamaItem(
    item: BahamaInventoryV2Item,
    marginPct: number,
    exchangeRate: number
): BahamaParasolValuationRow {
    const modelKey = resolveBahamaCatalogModel(item.type);
    const sizeKey = normalizeBahamaSizeKey(item.size);
    const missingTextile = isMissingBahamaTextile(item.properties.textil);
    const costMultiplier = 1 - (marginPct / 100);

    if (typeof item.manualValueSek === 'number' && Number.isFinite(item.manualValueSek) && item.manualValueSek >= 0) {
        const manualCostSek = Math.round(item.manualValueSek);
        const derivedRetailSek = costMultiplier > 0 ? manualCostSek / costMultiplier : manualCostSek;
        return {
            qrId: item.qrId,
            id: item.id,
            type: item.type,
            modelKey,
            size: item.size,
            status: item.status,
            priced: true,
            isManualValue: true,
            manualValueSek: manualCostSek,
            baseEur: 0,
            textileDeductionEur: 0,
            heatingEur: 0,
            lightingEur: 0,
            frameEur: 0,
            totalRetailEur: 0,
            retailSek: derivedRetailSek,
            costSek: manualCostSek,
            missingTextile,
            heatingLabel: null,
            lightingLabel: null,
            frameLabel: null,
            unpricedReason: null
        };
    }

    if (!modelKey) {
        return {
            qrId: item.qrId,
            id: item.id,
            type: item.type,
            modelKey: null,
            size: item.size,
            status: item.status,
            priced: false,
            isManualValue: false,
            manualValueSek: null,
            baseEur: 0,
            textileDeductionEur: 0,
            heatingEur: 0,
            lightingEur: 0,
            frameEur: 0,
            totalRetailEur: 0,
            retailSek: 0,
            costSek: 0,
            missingTextile,
            heatingLabel: null,
            lightingLabel: null,
            frameLabel: null,
            unpricedReason: item.type.trim() ? `Okänd modell (${item.type.trim()})` : 'Saknar modell'
        };
    }

    const table = CATALOG_PRICING[modelKey];
    const baseEur = sizeKey ? table.sizePrices.get(sizeKey) ?? null : null;

    if (baseEur == null) {
        return {
            qrId: item.qrId,
            id: item.id,
            type: item.type,
            modelKey,
            size: item.size,
            status: item.status,
            priced: false,
            isManualValue: false,
            manualValueSek: null,
            baseEur: 0,
            textileDeductionEur: 0,
            heatingEur: 0,
            lightingEur: 0,
            frameEur: 0,
            totalRetailEur: 0,
            retailSek: 0,
            costSek: 0,
            missingTextile,
            heatingLabel: null,
            lightingLabel: null,
            frameLabel: null,
            unpricedReason: item.size.trim()
                ? `Okänd storlek (${item.size.trim()}) för ${modelKey}`
                : `Saknar storlek för ${modelKey}`
        };
    }

    const textileDeductionEur = missingTextile && sizeKey
        ? table.textilePrices.get(sizeKey) ?? 0
        : 0;
    const heating = resolveHeatingAdjustment(table, item.properties.varme);
    const lighting = resolveLightingAdjustment(table, item.properties.belysning);
    const frame = resolveFrameAdjustment(table, item.properties.stativ);

    const totalRetailEur = Math.max(
        0,
        baseEur - textileDeductionEur + heating.eur + lighting.eur + frame.eur
    );
    const retailSek = totalRetailEur * exchangeRate;
    const costSek = retailSek * costMultiplier;

    return {
        qrId: item.qrId,
        id: item.id,
        type: item.type,
        modelKey,
        size: item.size,
        status: item.status,
        priced: true,
        isManualValue: false,
        manualValueSek: null,
        baseEur,
        textileDeductionEur,
        heatingEur: heating.eur,
        lightingEur: lighting.eur,
        frameEur: frame.eur,
        totalRetailEur,
        retailSek,
        costSek,
        missingTextile,
        heatingLabel: heating.label,
        lightingLabel: lighting.label,
        frameLabel: frame.label,
        unpricedReason: null
    };
}

export function calculateBahamaInventoryValue(
    items: readonly BahamaInventoryV2Item[] | undefined,
    options: {
        marginPct?: number;
        exchangeRate?: number;
    } = {}
): BahamaInventoryValuation {
    const resolvedMarginPct = clampMarginPct(options.marginPct, DEFAULT_QUOTE_MARGINS_BY_LINE.BaHaMa);
    const resolvedExchangeRate = sanitizeExchangeRate(options.exchangeRate, DEFAULT_BAHAMA_EXCHANGE_RATE);
    const costMultiplier = 1 - (resolvedMarginPct / 100);

    const activeTotal = createEmptyBucket();
    const byModel: Record<BahamaCatalogModelKey, BahamaValueBucket> = {
        Jumbrella: createEmptyBucket(),
        Pure: createEmptyBucket(),
        'Jumbrella XL': createEmptyBucket(),
        One: createEmptyBucket()
    };
    const activeRows: BahamaParasolValuationRow[] = [];
    const activeUnpriced: BahamaParasolValuationRow[] = [];
    let activeMissingTextileCount = 0;
    let activeMissingTextileDeductionEur = 0;
    let activeAddonsEur = 0;
    let activeManualValueCount = 0;

    const usedTotal = createEmptyBucket();
    const usedRows: BahamaParasolValuationRow[] = [];
    let usedMissingTextileCount = 0;
    let usedManualValueCount = 0;
    let usedUnpricedCount = 0;
    let soldCount = 0;

    for (const item of items || []) {
        if (item.status === 'sold') {
            soldCount += 1;
            continue;
        }

        const row = valuateBahamaItem(item, resolvedMarginPct, resolvedExchangeRate);

        if (item.status === 'used') {
            usedRows.push(row);
            if (!row.priced) {
                usedUnpricedCount += 1;
                continue;
            }
            addToBucket(usedTotal, row.totalRetailEur, row.retailSek, row.costSek);
            if (row.isManualValue) {
                usedManualValueCount += 1;
            } else if (row.missingTextile && row.textileDeductionEur > 0) {
                usedMissingTextileCount += 1;
            }
            continue;
        }

        activeRows.push(row);
        if (!row.priced) {
            activeUnpriced.push(row);
            continue;
        }

        addToBucket(activeTotal, row.totalRetailEur, row.retailSek, row.costSek);
        if (row.modelKey) {
            addToBucket(byModel[row.modelKey], row.totalRetailEur, row.retailSek, row.costSek);
        }
        if (row.isManualValue) {
            activeManualValueCount += 1;
        } else {
            if (row.missingTextile && row.textileDeductionEur > 0) {
                activeMissingTextileCount += 1;
                activeMissingTextileDeductionEur += row.textileDeductionEur;
            }
            activeAddonsEur += row.heatingEur + row.lightingEur + row.frameEur;
        }
    }

    return {
        marginPct: resolvedMarginPct,
        exchangeRate: resolvedExchangeRate,
        active: {
            total: activeTotal,
            byModel,
            missingTextileCount: activeMissingTextileCount,
            missingTextileDeductionEur: activeMissingTextileDeductionEur,
            missingTextileDeductionCostSek: activeMissingTextileDeductionEur * resolvedExchangeRate * costMultiplier,
            addonsEur: activeAddonsEur,
            addonsCostSek: activeAddonsEur * resolvedExchangeRate * costMultiplier,
            manualValueCount: activeManualValueCount,
            unpricedItems: activeUnpriced,
            rows: activeRows
        },
        used: {
            total: usedTotal,
            missingTextileCount: usedMissingTextileCount,
            manualValueCount: usedManualValueCount,
            unpricedCount: usedUnpricedCount,
            rows: usedRows
        },
        soldCount
    };
}
