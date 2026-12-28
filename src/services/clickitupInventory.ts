import type { ClickitupFieldKey, ClickitupStockEntry, ClickitupStockMap, InventoryData } from '../types/contracts';

export const CLICKITUP_SIZES = ['700', '1000', '1100', '1200', '1300', '1400', '1500', '1600', '1700', '1800', '1900', '2000', '980 special'] as const;

export const CLICKITUP_FIELDS = [
    { key: 'sektion', label: 'Sektion' },
    { key: 'dorr_h', label: 'Dörr H' },
    { key: 'dorr_v', label: 'Dörr V' },
    { key: 'hane_h', label: 'Hane H' },
    { key: 'hane_v', label: 'Hane V' }
] as const;

export const CLICKITUP_DOOR_HANE_FIELDS: readonly ClickitupFieldKey[] = ['dorr_h', 'dorr_v', 'hane_h', 'hane_v'];
export const CLICKITUP_DOOR_FIELDS: readonly ClickitupFieldKey[] = ['dorr_h', 'dorr_v'];
export const CLICKITUP_HANE_FIELDS: readonly ClickitupFieldKey[] = ['hane_h', 'hane_v'];
export const CLICKITUP_STANDARD_DOOR_HANE_SIZES = ['1000', '1100'] as const;

const STANDARD_DOOR_HANE_SIZES = new Set<string>(CLICKITUP_STANDARD_DOOR_HANE_SIZES);
const ALL_FIELD_KEYS: readonly ClickitupFieldKey[] = CLICKITUP_FIELDS.map((field) => field.key);
const SECTION_ONLY_FIELDS: readonly ClickitupFieldKey[] = ['sektion'];

const DOOR_MEASUREMENT_MM: Readonly<Record<string, number>> = {
    '1000': 980,
    '1100': 1080
};

export const CLICKITUP_ACCESSORIES = [
    { id: 'stickfot_std_singel', group: 'Standard', label: 'Singel', openingBalance: 206 },
    { id: 'stickfot_std_dubbel', group: 'Standard', label: 'Dubbel', openingBalance: 178 },
    { id: 'stickfot_std_kapad', group: 'Standard', label: 'Kapad', openingBalance: 26 },
    { id: 'stickfot_std_rostfri', group: 'Standard', label: 'Rostfri', openingBalance: 0 },
    { id: 'stickfot_plus30_singel', group: '+30', label: 'Singel', openingBalance: 196 },
    { id: 'stickfot_plus30_dubbel', group: '+30', label: 'Dubbel', openingBalance: 53 },
    { id: 'stickfot_plus30_kapad', group: '+30', label: 'Kapad', openingBalance: 0 },
    { id: 'stickfot_plus30_rostfri', group: '+30', label: 'Rostfri', openingBalance: 0 },
    { id: 'stickfot_plus60_singel', group: '+60', label: 'Singel', openingBalance: 40 },
    { id: 'stickfot_plus60_dubbel', group: '+60', label: 'Dubbel', openingBalance: 31 },
    { id: 'stickfot_plus60_kapad', group: '+60', label: 'Kapad', openingBalance: 0 },
    { id: 'stickfot_plus60_rostfri', group: '+60', label: 'Rostfri', openingBalance: 0 },
    { id: 'gangjarn_hane_v', group: 'Gångjärn', label: 'Hane vänster', openingBalance: 23 },
    { id: 'gangjarn_hane_h', group: 'Gångjärn', label: 'Hane höger', openingBalance: 23 },
    { id: 'gangjarn_dorr_v', group: 'Gångjärn', label: 'Dörr vänster', openingBalance: 20 },
    { id: 'gangjarn_dorr_h', group: 'Gångjärn', label: 'Dörr höger', openingBalance: 19 },
    { id: 'stolpe', group: 'Stolpe och smådelar', label: 'Stolpe', openingBalance: 26 },
    { id: 'stolpe_hane_h', group: 'Stolpe och smådelar', label: 'Stolpe hane höger', openingBalance: 1 },
    { id: 'stolpe_svart_klister', group: 'Stolpe och smådelar', label: 'Stolpe svart klister', openingBalance: 1 }
] as const;

export type ClickitupAccessoryId = typeof CLICKITUP_ACCESSORIES[number]['id'];
export type ClickitupCountKey = `field:${string}:${ClickitupFieldKey}` | `accessory:${ClickitupAccessoryId}`;

const validSizes = new Set<string>(CLICKITUP_SIZES);
const validFields = new Set<string>(ALL_FIELD_KEYS);
const accessoryIds = new Set<string>(CLICKITUP_ACCESSORIES.map((item) => item.id));
const validAccessoryCountKeys = new Set<string>(CLICKITUP_ACCESSORIES.map((item) => `accessory:${item.id}`));
const validFieldCountKeys = new Set<string>(
    CLICKITUP_SIZES.flatMap((size) => ALL_FIELD_KEYS.map((field) => `field:${size}:${field}`))
);

export function hasStandardDoorHaneFields(size: string): boolean {
    return STANDARD_DOOR_HANE_SIZES.has(size);
}

export function getStandardClickitupFieldsForSize(size: string): readonly ClickitupFieldKey[] {
    return hasStandardDoorHaneFields(size) ? ALL_FIELD_KEYS : SECTION_ONLY_FIELDS;
}

export function getClickitupDoorMeasurementMm(size: string): number | null {
    return DOOR_MEASUREMENT_MM[size] ?? null;
}

export function getClickitupFieldLabel(size: string, fieldKey: ClickitupFieldKey): string {
    const field = CLICKITUP_FIELDS.find((candidate) => candidate.key === fieldKey);
    const baseLabel = field?.label ?? fieldKey;
    if (fieldKey !== 'dorr_h' && fieldKey !== 'dorr_v') return baseLabel;
    const measurementMm = getClickitupDoorMeasurementMm(size);
    return measurementMm ? `${baseLabel} (${measurementMm} mm)` : baseLabel;
}

export function getClickitupFieldCountKey(size: string, field: ClickitupFieldKey): string {
    return `field:${size}:${field}`;
}

export function hasSpecialDoorHaneData(
    size: string,
    stock: ClickitupStockMap,
    savedStock?: ClickitupStockMap,
    counted?: Record<string, true>
): boolean {
    return CLICKITUP_DOOR_HANE_FIELDS.some((field) =>
        (stock[size]?.[field] || 0) > 0
        || (savedStock?.[size]?.[field] || 0) > 0
        || counted?.[getClickitupFieldCountKey(size, field)] === true
    );
}

export function normalizeStockQuantity(value: unknown): number {
    const number = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

export function normalizeClickitupAccessories(value: unknown): Record<string, number> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([id]) => accessoryIds.has(id)).map(([id, quantity]) => [id, normalizeStockQuantity(quantity)]));
}

export function normalizeClickitupCounted(value: unknown): Record<string, true> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const normalized: Record<string, true> = {};
    for (const [key, counted] of Object.entries(value)) {
        if (counted !== true) continue;
        if (validFieldCountKeys.has(key) || validAccessoryCountKeys.has(key)) {
            normalized[key] = true;
            continue;
        }
        if (key.startsWith('size:')) {
            const size = key.slice('size:'.length);
            if (!validSizes.has(size)) continue;
            for (const field of getStandardClickitupFieldsForSize(size)) {
                normalized[getClickitupFieldCountKey(size, field)] = true;
            }
        }
    }
    return normalized;
}

export function getOpeningAccessoryBalances(): Record<string, number> {
    return Object.fromEntries(CLICKITUP_ACCESSORIES.map(({ id, openingBalance }) => [id, openingBalance]));
}

export function seedMissingClickitupAccessories(inventory: InventoryData, raw: unknown): InventoryData {
    if (raw && typeof raw === 'object' && Object.prototype.hasOwnProperty.call(raw, 'clickitupAccessories')) return inventory;
    return { ...inventory, clickitupAccessories: getOpeningAccessoryBalances() };
}

export function getClickitupCountKey(type: 'size' | 'accessory', id: string): string {
    return `${type}:${id}`;
}

export interface ClickitupCountProgressBreakdown {
    sektioner: { done: number; total: number };
    dorrar: { done: number; total: number };
    hanar: { done: number; total: number };
    sections: { done: number; total: number };
    accessories: { done: number; total: number };
    total: { done: number; total: number };
}

export function getClickitupCountProgressBreakdown(
    counted: Record<string, true>,
    stock?: ClickitupStockMap
): ClickitupCountProgressBreakdown {
    const sektionKeys = new Set<string>(
        CLICKITUP_SIZES.map((size) => getClickitupFieldCountKey(size, 'sektion'))
    );
    const doorKeys = new Set<string>(
        CLICKITUP_STANDARD_DOOR_HANE_SIZES.flatMap((size) => CLICKITUP_DOOR_FIELDS.map((field) => getClickitupFieldCountKey(size, field)))
    );
    const haneKeys = new Set<string>(
        CLICKITUP_STANDARD_DOOR_HANE_SIZES.flatMap((size) => CLICKITUP_HANE_FIELDS.map((field) => getClickitupFieldCountKey(size, field)))
    );

    for (const size of CLICKITUP_SIZES) {
        if (hasStandardDoorHaneFields(size)) continue;
        for (const field of CLICKITUP_DOOR_FIELDS) {
            const key = getClickitupFieldCountKey(size, field);
            if ((stock?.[size]?.[field] || 0) > 0 || counted[key] === true) {
                doorKeys.add(key);
            }
        }
        for (const field of CLICKITUP_HANE_FIELDS) {
            const key = getClickitupFieldCountKey(size, field);
            if ((stock?.[size]?.[field] || 0) > 0 || counted[key] === true) {
                haneKeys.add(key);
            }
        }
    }

    const countDone = (keys: Set<string>): number => {
        let done = 0;
        for (const key of keys) {
            if (counted[key] === true) done += 1;
        }
        return done;
    };

    const sektioner = { done: countDone(sektionKeys), total: sektionKeys.size };
    const dorrar = { done: countDone(doorKeys), total: doorKeys.size };
    const hanar = { done: countDone(haneKeys), total: haneKeys.size };
    const sections = {
        done: sektioner.done + dorrar.done + hanar.done,
        total: sektioner.total + dorrar.total + hanar.total
    };
    const accessories = { done: countDone(validAccessoryCountKeys), total: validAccessoryCountKeys.size };
    return {
        sektioner,
        dorrar,
        hanar,
        sections,
        accessories,
        total: { done: sections.done + accessories.done, total: sections.total + accessories.total }
    };
}

export function getClickitupCountProgress(counted: Record<string, true>, stock?: ClickitupStockMap): { done: number; total: number } {
    return getClickitupCountProgressBreakdown(counted, stock).total;
}

export function setClickitupSizeQuantity(inventory: InventoryData, size: string, field: ClickitupFieldKey, value: number): InventoryData {
    const quantity = normalizeStockQuantity(value);
    if ((inventory.clickitup[size]?.[field] || 0) === quantity) return inventory;
    const clickitupCounted = { ...inventory.clickitupCounted };
    delete clickitupCounted[getClickitupFieldCountKey(size, field)];
    return {
        ...inventory,
        clickitup: {
            ...inventory.clickitup,
            [size]: { sektion: 0, dorr_h: 0, dorr_v: 0, hane_h: 0, hane_v: 0, ...inventory.clickitup[size], [field]: quantity }
        },
        clickitupCounted
    };
}

export function setClickitupAccessoryQuantity(inventory: InventoryData, id: string, value: number): InventoryData {
    const quantity = normalizeStockQuantity(value);
    if ((inventory.clickitupAccessories[id] || 0) === quantity) return inventory;
    const clickitupCounted = { ...inventory.clickitupCounted };
    delete clickitupCounted[getClickitupCountKey('accessory', id)];
    return {
        ...inventory,
        clickitupAccessories: { ...inventory.clickitupAccessories, [id]: quantity },
        clickitupCounted
    };
}

export function toggleClickitupFieldCounted(inventory: InventoryData, size: string, field: ClickitupFieldKey): InventoryData {
    const key = getClickitupFieldCountKey(size, field);
    if (!validFieldCountKeys.has(key)) return inventory;
    const clickitupCounted = { ...inventory.clickitupCounted };
    if (clickitupCounted[key]) delete clickitupCounted[key];
    else clickitupCounted[key] = true;
    return { ...inventory, clickitupCounted };
}

export function toggleClickitupSizeCounted(
    inventory: InventoryData,
    size: string,
    fields: readonly ClickitupFieldKey[] = getStandardClickitupFieldsForSize(size)
): InventoryData {
    const keys = fields
        .map((field) => getClickitupFieldCountKey(size, field))
        .filter((key) => validFieldCountKeys.has(key));
    if (keys.length === 0) return inventory;
    const clickitupCounted = { ...inventory.clickitupCounted };
    const allCounted = keys.every((key) => clickitupCounted[key] === true);
    for (const key of keys) {
        if (allCounted) delete clickitupCounted[key];
        else clickitupCounted[key] = true;
    }
    return { ...inventory, clickitupCounted };
}

export function toggleClickitupCounted(inventory: InventoryData, type: 'size' | 'accessory', id: string): InventoryData {
    if (type === 'size') {
        return toggleClickitupSizeCounted(inventory, id);
    }
    const key = getClickitupCountKey('accessory', id);
    if (!validAccessoryCountKeys.has(key)) return inventory;
    const clickitupCounted = { ...inventory.clickitupCounted };
    if (clickitupCounted[key]) delete clickitupCounted[key];
    else clickitupCounted[key] = true;
    return { ...inventory, clickitupCounted };
}

export function getAccessoryLabel(id: string): string {
    const item = CLICKITUP_ACCESSORIES.find((candidate) => candidate.id === id);
    return item ? `${item.group === 'Gångjärn' || item.group === 'Stolpe och smådelar' ? '' : `${item.group} `}${item.label}` : id;
}

export function formatClickitupCountKeyLabel(key: string): string {
    if (key.startsWith('accessory:')) {
        return getAccessoryLabel(key.slice('accessory:'.length));
    }
    if (key.startsWith('field:')) {
        const rest = key.slice('field:'.length);
        const separatorIndex = rest.lastIndexOf(':');
        if (separatorIndex > 0) {
            const size = rest.slice(0, separatorIndex);
            const field = rest.slice(separatorIndex + 1) as ClickitupFieldKey;
            if (validSizes.has(size) && validFields.has(field)) {
                const sizeLabel = /^\d+$/.test(size) ? `${size} mm` : size;
                return `${sizeLabel} – ${getClickitupFieldLabel(size, field)}`;
            }
        }
    }
    if (key.startsWith('size:')) {
        return `Storlek ${key.slice('size:'.length)}`;
    }
    return getAccessoryLabel(key);
}

export function normalizeClickitupStockMap(value: unknown): ClickitupStockMap {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).map(([size, raw]) => {
        const entry = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
        const normalized: ClickitupStockEntry = {
            sektion: normalizeStockQuantity(entry.sektion),
            dorr_h: normalizeStockQuantity(entry.dorr_h),
            dorr_v: normalizeStockQuantity(entry.dorr_v),
            hane_h: normalizeStockQuantity(entry.hane_h),
            hane_v: normalizeStockQuantity(entry.hane_v)
        };
        return [size, normalized];
    }));
}
