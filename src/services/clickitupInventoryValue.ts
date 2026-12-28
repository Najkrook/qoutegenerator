import { getGridCatalogLine } from '../data/catalogLookup';
import type { ClickitupFieldKey, ClickitupStockMap } from '../types/contracts';
import { CLICKITUP_ACCESSORIES, CLICKITUP_SIZES, normalizeStockQuantity } from './clickitupInventory';
import { clampMarginPct, DEFAULT_QUOTE_MARGINS_BY_LINE } from './marginSettingsService';

export interface ClickitupValueBucket {
    qty: number;
    retailSek: number;
    costSek: number;
}

export interface ClickitupSizeValuation {
    size: string;
    qty: number;
    sektionQty: number;
    dorrQty: number;
    haneQty: number;
    retailSek: number;
    costSek: number;
}

export interface ClickitupInventoryValuation {
    marginPct: number;
    svartanodiseradePriceSek: number;
    stoppknappPriceSek: number;
    glassUnitAddonSek: number;
    glass: {
        total: ClickitupValueBucket;
        sektion: ClickitupValueBucket;
        dorr: ClickitupValueBucket;
        hane: ClickitupValueBucket;
        bySize: ClickitupSizeValuation[];
        unpricedQty: number;
    };
    accessories: {
        priced: ClickitupValueBucket;
        unpricedQty: number;
        unpricedVariantCount: number;
    };
}

interface ClickitupCatalogPricing {
    sektionPrices: Map<string, number>;
    dorrPrices: Map<string, number>;
    hanePrices: Map<string, number>;
    addonPrices: Map<string, number>;
    svartanodiseradePriceSek: number;
    stoppknappPriceSek: number;
    glassUnitAddonSek: number;
    defaultDoorPremiumSek: number | null;
    defaultHanePremiumSek: number | null;
}

function buildClickitupCatalogPricing(): ClickitupCatalogPricing {
    const lineData = getGridCatalogLine('ClickitUp');
    const sektionPrices = new Map<string, number>();
    const dorrPrices = new Map<string, number>();
    const hanePrices = new Map<string, number>();
    const addonPrices = new Map<string, number>();

    for (const item of lineData?.gridItems || []) {
        const target = item.model === 'ClickitUp Sektion'
            ? sektionPrices
            : item.model === 'ClickitUp Dörr'
                ? dorrPrices
                : item.model === 'ClickitUp Hane'
                    ? hanePrices
                    : null;
        if (!target) continue;
        for (const sizeEntry of item.sizes || []) {
            if (Number.isFinite(sizeEntry.price)) {
                target.set(String(sizeEntry.size), Number(sizeEntry.price));
            }
        }
    }

    for (const category of lineData?.addonCategories || []) {
        for (const addon of category.items || []) {
            if (Number.isFinite(addon.price)) {
                addonPrices.set(addon.id, Number(addon.price));
            }
        }
    }

    const svartanodiseradePriceSek = addonPrices.get('svartanodiserade') ?? 0;
    const stoppknappPriceSek = addonPrices.get('stoppknapp') ?? 0;
    const glassUnitAddonSek = svartanodiseradePriceSek + stoppknappPriceSek;
    const baseSektion1000 = sektionPrices.get('1000');
    const baseDorr1000 = dorrPrices.get('1000');
    const baseHane1000 = hanePrices.get('1000');

    return {
        sektionPrices,
        dorrPrices,
        hanePrices,
        addonPrices,
        svartanodiseradePriceSek,
        stoppknappPriceSek,
        glassUnitAddonSek,
        defaultDoorPremiumSek: baseSektion1000 != null && baseDorr1000 != null ? baseDorr1000 - baseSektion1000 : null,
        defaultHanePremiumSek: baseSektion1000 != null && baseHane1000 != null ? baseHane1000 - baseSektion1000 : null
    };
}

const CATALOG_PRICING = buildClickitupCatalogPricing();

function createEmptyBucket(): ClickitupValueBucket {
    return { qty: 0, retailSek: 0, costSek: 0 };
}

function addToBucket(bucket: ClickitupValueBucket, qty: number, retailSek: number, costSek: number): void {
    bucket.qty += qty;
    bucket.retailSek += retailSek;
    bucket.costSek += costSek;
}

export function getClickitupGlassUnitRetailSek(size: string, field: ClickitupFieldKey): number | null {
    const lookupSize = size === '980 special' ? '1000' : size;
    let basePrice: number | null = null;

    if (field === 'sektion') {
        basePrice = CATALOG_PRICING.sektionPrices.get(lookupSize) ?? null;
    } else if (field === 'dorr_h' || field === 'dorr_v') {
        const exact = CATALOG_PRICING.dorrPrices.get(lookupSize);
        if (exact != null) {
            basePrice = exact;
        } else {
            const sectionPrice = CATALOG_PRICING.sektionPrices.get(lookupSize);
            if (sectionPrice != null && CATALOG_PRICING.defaultDoorPremiumSek != null) {
                basePrice = sectionPrice + CATALOG_PRICING.defaultDoorPremiumSek;
            }
        }
    } else if (field === 'hane_h' || field === 'hane_v') {
        const exact = CATALOG_PRICING.hanePrices.get(lookupSize);
        if (exact != null) {
            basePrice = exact;
        } else {
            const sectionPrice = CATALOG_PRICING.sektionPrices.get(lookupSize);
            if (sectionPrice != null && CATALOG_PRICING.defaultHanePremiumSek != null) {
                basePrice = sectionPrice + CATALOG_PRICING.defaultHanePremiumSek;
            }
        }
    }

    return basePrice != null ? basePrice + CATALOG_PRICING.glassUnitAddonSek : null;
}

export function getClickitupAccessoryUnitRetailSek(accessoryId: string): number | null {
    return CATALOG_PRICING.addonPrices.get(accessoryId) ?? null;
}

export function calculateClickitupInventoryValue(
    clickitupStock: ClickitupStockMap | undefined,
    clickitupAccessories: Record<string, number> | undefined,
    marginPct: number = DEFAULT_QUOTE_MARGINS_BY_LINE.ClickitUp
): ClickitupInventoryValuation {
    const resolvedMarginPct = clampMarginPct(marginPct, DEFAULT_QUOTE_MARGINS_BY_LINE.ClickitUp);
    const costMultiplier = 1 - (resolvedMarginPct / 100);
    const stock = clickitupStock || {};
    const accessories = clickitupAccessories || {};

    const sektion = createEmptyBucket();
    const dorr = createEmptyBucket();
    const hane = createEmptyBucket();
    const total = createEmptyBucket();
    const bySize: ClickitupSizeValuation[] = [];
    let unpricedGlassQty = 0;

    const knownSizeSet = new Set<string>(CLICKITUP_SIZES);
    const extraSizes = Object.keys(stock)
        .filter((size) => !knownSizeSet.has(size))
        .sort((a, b) => a.localeCompare(b, 'sv', { numeric: true }));
    const orderedSizes = [...CLICKITUP_SIZES, ...extraSizes];

    for (const size of orderedSizes) {
        const entry = stock[size];
        if (!entry) continue;

        const fieldEntries: Array<{ field: ClickitupFieldKey; bucket: ClickitupValueBucket; qty: number }> = [
            { field: 'sektion', bucket: sektion, qty: normalizeStockQuantity(entry.sektion) },
            { field: 'dorr_h', bucket: dorr, qty: normalizeStockQuantity(entry.dorr_h) },
            { field: 'dorr_v', bucket: dorr, qty: normalizeStockQuantity(entry.dorr_v) },
            { field: 'hane_h', bucket: hane, qty: normalizeStockQuantity(entry.hane_h) },
            { field: 'hane_v', bucket: hane, qty: normalizeStockQuantity(entry.hane_v) }
        ];

        let sizeQty = 0;
        let sizeSektionQty = 0;
        let sizeDorrQty = 0;
        let sizeHaneQty = 0;
        let sizeRetailSek = 0;
        let sizeCostSek = 0;

        for (const { field, bucket, qty } of fieldEntries) {
            if (qty === 0) continue;
            const unitRetailSek = getClickitupGlassUnitRetailSek(size, field);
            if (unitRetailSek == null) {
                unpricedGlassQty += qty;
                continue;
            }
            const lineRetailSek = unitRetailSek * qty;
            const lineCostSek = lineRetailSek * costMultiplier;
            addToBucket(bucket, qty, lineRetailSek, lineCostSek);
            addToBucket(total, qty, lineRetailSek, lineCostSek);
            sizeQty += qty;
            if (field === 'sektion') sizeSektionQty += qty;
            else if (field === 'dorr_h' || field === 'dorr_v') sizeDorrQty += qty;
            else sizeHaneQty += qty;
            sizeRetailSek += lineRetailSek;
            sizeCostSek += lineCostSek;
        }

        if (sizeQty > 0) {
            bySize.push({
                size,
                qty: sizeQty,
                sektionQty: sizeSektionQty,
                dorrQty: sizeDorrQty,
                haneQty: sizeHaneQty,
                retailSek: sizeRetailSek,
                costSek: sizeCostSek
            });
        }
    }

    const pricedAccessories = createEmptyBucket();
    let unpricedAccessoryQty = 0;
    let unpricedVariantCount = 0;

    const knownAccessoryIds = new Set<string>(CLICKITUP_ACCESSORIES.map((item) => item.id));
    const orderedAccessoryIds = [
        ...CLICKITUP_ACCESSORIES.map((item) => item.id),
        ...Object.keys(accessories).filter((id) => !knownAccessoryIds.has(id))
    ];

    for (const id of orderedAccessoryIds) {
        const qty = normalizeStockQuantity(accessories[id]);
        if (qty === 0) continue;
        const unitRetailSek = getClickitupAccessoryUnitRetailSek(id);
        if (unitRetailSek == null) {
            unpricedAccessoryQty += qty;
            unpricedVariantCount += 1;
            continue;
        }
        const lineRetailSek = unitRetailSek * qty;
        const lineCostSek = lineRetailSek * costMultiplier;
        addToBucket(pricedAccessories, qty, lineRetailSek, lineCostSek);
    }

    return {
        marginPct: resolvedMarginPct,
        svartanodiseradePriceSek: CATALOG_PRICING.svartanodiseradePriceSek,
        stoppknappPriceSek: CATALOG_PRICING.stoppknappPriceSek,
        glassUnitAddonSek: CATALOG_PRICING.glassUnitAddonSek,
        glass: {
            total,
            sektion,
            dorr,
            hane,
            bySize,
            unpricedQty: unpricedGlassQty
        },
        accessories: {
            priced: pricedAccessories,
            unpricedQty: unpricedAccessoryQty,
            unpricedVariantCount
        }
    };
}
