import type {
    BahamaAccessoryCategory,
    BahamaAccessoryCondition,
    BahamaAccessoryItem,
    InventoryData
} from '../types/contracts';
import { normalizeStockQuantity } from './clickitupInventory';

export const BAHAMA_ACCESSORY_CATEGORIES = [
    { id: 'hylsor-fotter', label: 'Hylsor & fötter' },
    { id: 'textildukar', label: 'Textildukar' },
    { id: 'profilror', label: 'Profilrör' },
    { id: 'ovrigt', label: 'Övrigt' }
] as const;

export const BAHAMA_ACCESSORY_CONDITION_LABELS: Record<BahamaAccessoryCondition, string> = {
    new: 'Ny',
    used: 'Begagnad'
};

export const BAHAMA_ACCESSORY_QUICK_NAMES: Record<BahamaAccessoryCategory, readonly string[]> = {
    'hylsor-fotter': ['Gjuthylsa', 'In-Ground Tipping Base', 'Fot 0451', 'Markrör', 'Connecting Components'],
    textildukar: ['Textilduk', 'Reservduk'],
    profilror: ['Profilrör', 'Maströr', 'Stativrör'],
    ovrigt: ['Hängränna', 'Sidovägg', 'Skyddsfodral', 'Belysning']
};

const VALID_CATEGORY_IDS = new Set<string>(BAHAMA_ACCESSORY_CATEGORIES.map((category) => category.id));

export function normalizeBahamaAccessoryCategory(value: unknown): BahamaAccessoryCategory {
    const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return VALID_CATEGORY_IDS.has(normalized) ? (normalized as BahamaAccessoryCategory) : 'ovrigt';
}

export function normalizeBahamaAccessoryCondition(value: unknown): BahamaAccessoryCondition {
    return typeof value === 'string' && value.trim().toLowerCase() === 'used' ? 'used' : 'new';
}

export function getBahamaAccessoryCategoryLabel(category: BahamaAccessoryCategory): string {
    return BAHAMA_ACCESSORY_CATEGORIES.find((candidate) => candidate.id === category)?.label || 'Övrigt';
}

export function createBahamaAccessoryId(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
        return `bahama_acc_${globalThis.crypto.randomUUID()}`;
    }
    return `bahama_acc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface BahamaAccessoryDraftInput {
    category: BahamaAccessoryCategory;
    name?: string;
    model?: string;
    size?: string;
    textile?: string;
    frameColor?: string;
    withValance?: boolean;
    condition?: BahamaAccessoryCondition;
    quantity?: number;
    note?: string;
}

export function buildBahamaAccessoryDisplayName(draft: BahamaAccessoryDraftInput): string {
    const explicitName = typeof draft.name === 'string' ? draft.name.trim() : '';
    if (explicitName) return explicitName;

    const model = typeof draft.model === 'string' ? draft.model.trim() : '';
    const size = typeof draft.size === 'string' ? draft.size.trim() : '';
    const textile = typeof draft.textile === 'string' ? draft.textile.trim() : '';
    const frameColor = typeof draft.frameColor === 'string' ? draft.frameColor.trim() : '';

    if (draft.category === 'textildukar') {
        const prefix = ['Textilduk', model, size].filter(Boolean).join(' ');
        const withTextile = textile ? `${prefix} – ${textile}` : prefix;
        return draft.withValance ? `${withTextile} (med kappa)` : withTextile;
    }

    if (draft.category === 'profilror') {
        const parts = ['Profilrör', model, frameColor ? `RAL ${frameColor.replace(/^RAL\s*/i, '')}` : ''].filter(Boolean);
        return parts.join(' ');
    }

    if (draft.category === 'hylsor-fotter') {
        return ['Hylsa / fot', model].filter(Boolean).join(' ');
    }

    return '';
}

export function formatBahamaAccessorySpecs(item: Pick<BahamaAccessoryItem, 'category' | 'model' | 'size' | 'textile' | 'frameColor' | 'withValance' | 'condition'>): string[] {
    const specs: string[] = [];
    if (item.model) specs.push(item.model);
    if (item.size) specs.push(item.size);
    if (item.textile) specs.push(item.textile);
    if (item.frameColor) specs.push(/^RAL\b/i.test(item.frameColor) ? item.frameColor : `RAL ${item.frameColor}`);
    if (item.category === 'textildukar' && item.withValance) specs.push('Med kappa');
    if (item.condition === 'used') specs.push(BAHAMA_ACCESSORY_CONDITION_LABELS.used);
    return specs;
}

export function normalizeBahamaAccessoryItem(value: unknown): BahamaAccessoryItem | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const raw = value as Record<string, unknown>;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!id) return null;

    const category = normalizeBahamaAccessoryCategory(raw.category);
    const model = typeof raw.model === 'string' ? raw.model.trim() : '';
    const size = typeof raw.size === 'string' ? raw.size.trim() : '';
    const textile = typeof raw.textile === 'string' ? raw.textile.trim() : '';
    const frameColor = typeof raw.frameColor === 'string' ? raw.frameColor.trim() : '';
    const withValance = category === 'textildukar' && raw.withValance === true;
    const name = buildBahamaAccessoryDisplayName({
        category,
        name: typeof raw.name === 'string' ? raw.name : '',
        model,
        size,
        textile,
        frameColor,
        withValance
    });
    if (!name) return null;

    return {
        id,
        category,
        name,
        model,
        size,
        textile,
        frameColor,
        withValance,
        condition: normalizeBahamaAccessoryCondition(raw.condition),
        quantity: normalizeStockQuantity(raw.quantity),
        note: typeof raw.note === 'string' ? raw.note.trim() : '',
        counted: raw.counted === true
    };
}

export function normalizeBahamaAccessoryItems(value: unknown): BahamaAccessoryItem[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const items: BahamaAccessoryItem[] = [];
    for (const entry of value) {
        const normalized = normalizeBahamaAccessoryItem(entry);
        if (!normalized || seen.has(normalized.id)) continue;
        seen.add(normalized.id);
        items.push(normalized);
    }
    return items;
}

export function getBahamaAccessoryCountProgress(items: readonly BahamaAccessoryItem[] | undefined): { done: number; total: number } {
    const list = items || [];
    return {
        done: list.filter((item) => item.counted === true).length,
        total: list.length
    };
}

function normalizeDraftFields(input: BahamaAccessoryDraftInput): Omit<BahamaAccessoryItem, 'id' | 'quantity' | 'counted'> | null {
    const category = normalizeBahamaAccessoryCategory(input.category);
    const model = typeof input.model === 'string' ? input.model.trim() : '';
    const size = typeof input.size === 'string' ? input.size.trim() : '';
    const textile = category === 'textildukar' && typeof input.textile === 'string' ? input.textile.trim() : '';
    const frameColor = category === 'profilror' && typeof input.frameColor === 'string' ? input.frameColor.trim() : '';
    const withValance = category === 'textildukar' && input.withValance === true;
    const name = buildBahamaAccessoryDisplayName({
        category,
        name: input.name,
        model,
        size,
        textile,
        frameColor,
        withValance
    });
    if (!name) return null;

    return {
        category,
        name,
        model,
        size: category === 'textildukar' || category === 'ovrigt' ? size : '',
        textile,
        frameColor,
        withValance,
        condition: normalizeBahamaAccessoryCondition(input.condition),
        note: typeof input.note === 'string' ? input.note.trim() : ''
    };
}

export function addBahamaAccessoryItem(inventory: InventoryData, input: BahamaAccessoryDraftInput): InventoryData {
    const fields = normalizeDraftFields(input);
    if (!fields) return inventory;
    const nextItem: BahamaAccessoryItem = {
        id: createBahamaAccessoryId(),
        ...fields,
        quantity: normalizeStockQuantity(input.quantity ?? 0),
        counted: false
    };
    return {
        ...inventory,
        bahamaAccessories: [...(inventory.bahamaAccessories || []), nextItem]
    };
}

export function updateBahamaAccessoryItem(
    inventory: InventoryData,
    id: string,
    updates: BahamaAccessoryDraftInput
): InventoryData {
    const fields = normalizeDraftFields(updates);
    if (!fields) return inventory;
    const currentItems = inventory.bahamaAccessories || [];
    let changed = false;
    const nextItems = currentItems.map((item) => {
        if (item.id !== id) return item;
        const identical = item.category === fields.category
            && item.name === fields.name
            && item.model === fields.model
            && item.size === fields.size
            && item.textile === fields.textile
            && item.frameColor === fields.frameColor
            && item.withValance === fields.withValance
            && item.condition === fields.condition
            && item.note === fields.note;
        if (identical) return item;
        changed = true;
        return { ...item, ...fields };
    });
    return changed ? { ...inventory, bahamaAccessories: nextItems } : inventory;
}

export function setBahamaAccessoryQuantity(inventory: InventoryData, id: string, value: number): InventoryData {
    const quantity = normalizeStockQuantity(value);
    const currentItems = inventory.bahamaAccessories || [];
    let changed = false;
    const nextItems = currentItems.map((item) => {
        if (item.id !== id) return item;
        if (item.quantity === quantity) return item;
        changed = true;
        return { ...item, quantity, counted: false };
    });
    return changed ? { ...inventory, bahamaAccessories: nextItems } : inventory;
}

export function toggleBahamaAccessoryCounted(inventory: InventoryData, id: string): InventoryData {
    const currentItems = inventory.bahamaAccessories || [];
    let changed = false;
    const nextItems = currentItems.map((item) => {
        if (item.id !== id) return item;
        changed = true;
        return { ...item, counted: !item.counted };
    });
    return changed ? { ...inventory, bahamaAccessories: nextItems } : inventory;
}

export function removeBahamaAccessoryItem(inventory: InventoryData, id: string): InventoryData {
    const currentItems = inventory.bahamaAccessories || [];
    const nextItems = currentItems.filter((item) => item.id !== id);
    return nextItems.length === currentItems.length ? inventory : { ...inventory, bahamaAccessories: nextItems };
}

export function resetBahamaAccessoryCounted(inventory: InventoryData): InventoryData {
    const currentItems = inventory.bahamaAccessories || [];
    if (!currentItems.some((item) => item.counted)) return inventory;
    return {
        ...inventory,
        bahamaAccessories: currentItems.map((item) => (item.counted ? { ...item, counted: false } : item))
    };
}
