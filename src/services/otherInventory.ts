import type { InventoryData, OtherInventoryCategory, OtherInventoryItem } from '../types/contracts';
import { normalizeStockQuantity } from './clickitupInventory';

export const OTHER_INVENTORY_CATEGORIES = [
    { id: 'varmare', label: 'Värmare' },
    { id: 'foderror-markplattor', label: 'Foderrör & markplattor' },
    { id: 'ovrigt', label: 'Övrigt' }
] as const;

const VALID_CATEGORY_IDS = new Set<string>(OTHER_INVENTORY_CATEGORIES.map((category) => category.id));

export function normalizeOtherInventoryCategory(value: unknown): OtherInventoryCategory {
    const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return VALID_CATEGORY_IDS.has(normalized) ? (normalized as OtherInventoryCategory) : 'ovrigt';
}

export function getOtherInventoryCategoryLabel(category: OtherInventoryCategory): string {
    return OTHER_INVENTORY_CATEGORIES.find((candidate) => candidate.id === category)?.label || 'Övrigt';
}

export function createOtherInventoryItemId(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
        return `other_${globalThis.crypto.randomUUID()}`;
    }
    return `other_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeOtherInventoryItem(value: unknown): OtherInventoryItem | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const raw = value as Record<string, unknown>;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!id || !name) return null;
    return {
        id,
        name,
        category: normalizeOtherInventoryCategory(raw.category),
        quantity: normalizeStockQuantity(raw.quantity),
        note: typeof raw.note === 'string' ? raw.note.trim() : '',
        counted: raw.counted === true
    };
}

export function normalizeOtherInventoryItems(value: unknown): OtherInventoryItem[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const items: OtherInventoryItem[] = [];
    for (const entry of value) {
        const normalized = normalizeOtherInventoryItem(entry);
        if (!normalized || seen.has(normalized.id)) continue;
        seen.add(normalized.id);
        items.push(normalized);
    }
    return items;
}

export function getOtherInventoryCountProgress(items: readonly OtherInventoryItem[] | undefined): { done: number; total: number } {
    const list = items || [];
    return {
        done: list.filter((item) => item.counted === true).length,
        total: list.length
    };
}

export interface OtherInventoryItemInput {
    name: string;
    category: OtherInventoryCategory;
    quantity?: number;
    note?: string;
}

export function addOtherInventoryItem(inventory: InventoryData, input: OtherInventoryItemInput): InventoryData {
    const name = input.name.trim();
    if (!name) return inventory;
    const nextItem: OtherInventoryItem = {
        id: createOtherInventoryItemId(),
        name,
        category: normalizeOtherInventoryCategory(input.category),
        quantity: normalizeStockQuantity(input.quantity ?? 0),
        note: typeof input.note === 'string' ? input.note.trim() : '',
        counted: false
    };
    return {
        ...inventory,
        otherItems: [...(inventory.otherItems || []), nextItem]
    };
}

export function updateOtherInventoryItem(
    inventory: InventoryData,
    id: string,
    updates: { name: string; category: OtherInventoryCategory; note: string }
): InventoryData {
    const name = updates.name.trim();
    if (!name) return inventory;
    const currentItems = inventory.otherItems || [];
    let changed = false;
    const nextItems = currentItems.map((item) => {
        if (item.id !== id) return item;
        const category = normalizeOtherInventoryCategory(updates.category);
        const note = updates.note.trim();
        if (item.name === name && item.category === category && item.note === note) return item;
        changed = true;
        return { ...item, name, category, note };
    });
    return changed ? { ...inventory, otherItems: nextItems } : inventory;
}

export function setOtherInventoryItemQuantity(inventory: InventoryData, id: string, value: number): InventoryData {
    const quantity = normalizeStockQuantity(value);
    const currentItems = inventory.otherItems || [];
    let changed = false;
    const nextItems = currentItems.map((item) => {
        if (item.id !== id) return item;
        if (item.quantity === quantity) return item;
        changed = true;
        return { ...item, quantity, counted: false };
    });
    return changed ? { ...inventory, otherItems: nextItems } : inventory;
}

export function toggleOtherInventoryItemCounted(inventory: InventoryData, id: string): InventoryData {
    const currentItems = inventory.otherItems || [];
    let changed = false;
    const nextItems = currentItems.map((item) => {
        if (item.id !== id) return item;
        changed = true;
        return { ...item, counted: !item.counted };
    });
    return changed ? { ...inventory, otherItems: nextItems } : inventory;
}

export function removeOtherInventoryItem(inventory: InventoryData, id: string): InventoryData {
    const currentItems = inventory.otherItems || [];
    const nextItems = currentItems.filter((item) => item.id !== id);
    return nextItems.length === currentItems.length ? inventory : { ...inventory, otherItems: nextItems };
}

export function resetOtherInventoryCounted(inventory: InventoryData): InventoryData {
    const currentItems = inventory.otherItems || [];
    if (!currentItems.some((item) => item.counted)) return inventory;
    return {
        ...inventory,
        otherItems: currentItems.map((item) => (item.counted ? { ...item, counted: false } : item))
    };
}
