import type {
    BahamaAccessoryItem,
    BahamaInventoryV2Item,
    ClickitupFieldKey,
    ClickitupStockMap,
    InventoryData,
    OtherInventoryItem
} from '../types/contracts';
import {
    CLICKITUP_ACCESSORIES,
    CLICKITUP_FIELDS as CLICKITUP_FIELD_DEFINITIONS,
    CLICKITUP_SIZES,
    formatClickitupCountKeyLabel,
    getAccessoryLabel,
    getClickitupCountKey,
    getClickitupFieldCountKey
} from './clickitupInventory';
import {
    formatBahamaAccessorySpecs,
    getBahamaAccessoryCategoryLabel
} from './bahamaAccessoryInventory';
import { getOtherInventoryCategoryLabel } from './otherInventory';

export interface InventoryChange {
    key: string;
    title: string;
    desc: string;
    icon: string;
    color: string;
    log?: InventoryChangeLog;
}

export interface InventoryChangeLog {
    action: string;
    system: string;
    category: string;
    targetType: string;
    targetId: string;
    element: string;
    details: string;
    delta: number | null;
}

const CLICKITUP_FIELDS: ClickitupFieldKey[] = ['sektion', 'dorr_h', 'dorr_v', 'hane_h', 'hane_v'];

function formatBahamaDetails(item: BahamaInventoryV2Item): string {
    const properties = [
        item.properties.stativ,
        item.properties.textil,
        item.properties.fot,
        item.properties.belysning,
        item.properties.varme
    ].filter(Boolean).join(' / ');

    return [
        item.type,
        item.size,
        properties
    ].filter(Boolean).join(' - ') || item.id;
}

function bahamaLog(item: BahamaInventoryV2Item, action: string): InventoryChangeLog {
    return { action, system: 'BaHaMa', category: 'bahama', targetType: 'item', targetId: item.id,
        element: item.id, details: formatBahamaDetails(item), delta: null };
}

function buildBahamaMap(items: BahamaInventoryV2Item[]): Record<string, BahamaInventoryV2Item> {
    return items.reduce<Record<string, BahamaInventoryV2Item>>((acc, item) => {
        if (item.id) {
            acc[item.id] = item;
        }
        return acc;
    }, {});
}

function formatBahamaDescription(item: BahamaInventoryV2Item): string {
    return [item.id, item.type, item.size].filter(Boolean).join(' - ');
}

function formatClickitupField(field: ClickitupFieldKey): string {
    return field
        .replace('_h', ' Höger')
        .replace('_v', ' Vänster')
        .replace('dorr', 'Dörr')
        .replace('hane', 'Hane')
        .replace('sektion', 'Sektion');
}

export function getInventoryChanges(inventoryData: InventoryData, cloudInventoryData: InventoryData): InventoryChange[] {
    const changes: InventoryChange[] = [];

    const bahamaLocal = inventoryData.bahamaV2 || [];
    const bahamaCloud = cloudInventoryData.bahamaV2 || [];
    const cloudMap = buildBahamaMap(bahamaCloud);
    const localMap = buildBahamaMap(bahamaLocal);

    bahamaLocal.forEach((item) => {
        if (!cloudMap[item.id]) {
            changes.push({
                key: `add-${item.id}`,
                log: bahamaLog(item, 'Lades Till'),
                title: 'BaHaMa: Lades till',
                desc: formatBahamaDescription(item),
                icon: '+',
                color: 'var(--success)'
            });
        } else if (JSON.stringify(item) !== JSON.stringify(cloudMap[item.id])) {
            changes.push({
                key: `upd-${item.id}`,
                log: bahamaLog(item, 'Ändrades'),
                title: 'BaHaMa: Ändrades',
                desc: formatBahamaDescription(item),
                icon: 'upd',
                color: 'var(--primary)'
            });
        }
    });

    bahamaCloud.forEach((item) => {
        if (item.id && !localMap[item.id]) {
            changes.push({
                key: `del-${item.id}`,
                log: bahamaLog(item, 'Togs Bort'),
                title: 'BaHaMa: Togs bort',
                desc: formatBahamaDescription(item),
                icon: '-',
                color: 'var(--danger)'
            });
        }
    });

    const bahamaAccessoriesLocal = inventoryData.bahamaAccessories || [];
    const bahamaAccessoriesCloud = cloudInventoryData.bahamaAccessories || [];
    const bahamaAccessoryCloudMap = bahamaAccessoriesCloud.reduce<Record<string, BahamaAccessoryItem>>((acc, item) => {
        acc[item.id] = item;
        return acc;
    }, {});
    const bahamaAccessoryLocalMap = bahamaAccessoriesLocal.reduce<Record<string, BahamaAccessoryItem>>((acc, item) => {
        acc[item.id] = item;
        return acc;
    }, {});

    bahamaAccessoriesLocal.forEach((item) => {
        const savedItem = bahamaAccessoryCloudMap[item.id];
        const categoryLabel = getBahamaAccessoryCategoryLabel(item.category);
        const specs = formatBahamaAccessorySpecs(item).join(' · ');
        const detailsSuffix = [categoryLabel, specs, item.note].filter(Boolean).join(' · ');

        if (!savedItem) {
            changes.push({
                key: `bahama-acc-add-${item.id}`,
                title: 'BaHaMa tillbehör: Lades till',
                desc: `${item.name} (${item.quantity} st)`,
                icon: '+',
                color: 'var(--success)',
                log: {
                    action: 'Lades Till',
                    system: 'BaHaMa Tillbehör',
                    category: 'bahama',
                    targetType: 'bahama_accessory',
                    targetId: item.id,
                    element: item.name,
                    details: `${item.name}${detailsSuffix ? ` (${detailsSuffix})` : ''}`,
                    delta: item.quantity
                }
            });
            return;
        }

        const delta = item.quantity - savedItem.quantity;
        if (delta !== 0) {
            const sign = delta > 0 ? '+' : '';
            changes.push({
                key: `bahama-acc-qty-${item.id}`,
                title: `BaHaMa: ${item.name}`,
                desc: categoryLabel,
                icon: `${sign}${delta}`,
                color: delta > 0 ? 'var(--success)' : 'var(--danger)',
                log: {
                    action: 'Justering',
                    system: 'BaHaMa Tillbehör',
                    category: 'bahama',
                    targetType: 'bahama_accessory',
                    targetId: item.id,
                    element: item.name,
                    details: `${item.name} (${sign}${delta})`,
                    delta
                }
            });
        }

        const metaChanged = item.name !== savedItem.name
            || item.category !== savedItem.category
            || item.model !== savedItem.model
            || item.size !== savedItem.size
            || item.textile !== savedItem.textile
            || item.frameColor !== savedItem.frameColor
            || item.withValance !== savedItem.withValance
            || item.condition !== savedItem.condition
            || item.note !== savedItem.note;
        if (metaChanged) {
            changes.push({
                key: `bahama-acc-meta-${item.id}`,
                title: 'BaHaMa tillbehör: Ändrades',
                desc: `${item.name} (${categoryLabel})`,
                icon: 'upd',
                color: 'var(--primary)',
                log: {
                    action: 'Ändrades',
                    system: 'BaHaMa Tillbehör',
                    category: 'bahama',
                    targetType: 'bahama_accessory',
                    targetId: item.id,
                    element: item.name,
                    details: `${item.name}${detailsSuffix ? ` (${detailsSuffix})` : ''}`,
                    delta: null
                }
            });
        }

        if (item.counted !== savedItem.counted) {
            changes.push({
                key: `bahama-acc-counted-${item.id}`,
                title: 'BaHaMa tillbehör inventering',
                desc: item.name,
                icon: item.counted ? '✓' : '↺',
                color: 'var(--primary)'
            });
        }
    });

    bahamaAccessoriesCloud.forEach((savedItem) => {
        if (bahamaAccessoryLocalMap[savedItem.id]) return;
        const categoryLabel = getBahamaAccessoryCategoryLabel(savedItem.category);
        changes.push({
            key: `bahama-acc-del-${savedItem.id}`,
            title: 'BaHaMa tillbehör: Togs bort',
            desc: `${savedItem.name} (${categoryLabel})`,
            icon: '-',
            color: 'var(--danger)',
            log: {
                action: 'Togs Bort',
                system: 'BaHaMa Tillbehör',
                category: 'bahama',
                targetType: 'bahama_accessory',
                targetId: savedItem.id,
                element: savedItem.name,
                details: `${savedItem.name} (${categoryLabel})`,
                delta: savedItem.quantity > 0 ? -savedItem.quantity : null
            }
        });
    });

    const clickitupLocal: ClickitupStockMap = inventoryData.clickitup || {};
    const clickitupCloud: ClickitupStockMap = cloudInventoryData.clickitup || {};

    Array.from(new Set([...Object.keys(clickitupLocal), ...Object.keys(clickitupCloud)])).forEach((size) => {
        CLICKITUP_FIELDS.forEach((field) => {
            const localValue = clickitupLocal[size]?.[field] || 0;
            const cloudValue = clickitupCloud[size]?.[field] || 0;
            const delta = localValue - cloudValue;
            if (delta !== 0) {
                const sign = delta > 0 ? '+' : '';
                const color = delta > 0 ? 'var(--success)' : 'var(--danger)';
                changes.push({
                    key: `cu-${size}-${field}`,
                    log: { action: 'Justering', system: 'ClickitUp', category: 'clickitup', targetType: 'size', targetId: size, element: size, details: `${formatClickitupField(field)} (${sign}${delta})`, delta },
                    title: `ClickitUp ${size}`,
                    desc: formatClickitupField(field),
                    icon: `${sign}${delta}`,
                    color
                });
            }
        });
    });

    if (Object.keys(inventoryData.clickitupAccessories || {}).length > 0 && Object.keys(cloudInventoryData.clickitupAccessories || {}).length === 0) {
        changes.push({
            key: 'cu-accessories-initialized',
            title: 'ClickitUp tillbehör',
            desc: 'Excel-startsaldo förifyllt',
            icon: 'nytt',
            color: 'var(--primary)'
        });
    }

    CLICKITUP_ACCESSORIES.forEach(({ id }) => {
        const localValue = inventoryData.clickitupAccessories?.[id] || 0;
        const cloudValue = cloudInventoryData.clickitupAccessories?.[id] || 0;
        const delta = localValue - cloudValue;
        if (delta === 0) return;
        const sign = delta > 0 ? '+' : '';
        changes.push({
            key: `cu-accessory-${id}`,
            title: 'ClickitUp tillbehör',
            desc: getAccessoryLabel(id),
            icon: `${sign}${delta}`,
            color: delta > 0 ? 'var(--success)' : 'var(--danger)',
            log: {
                action: 'Justering', system: 'ClickitUp', category: 'clickitup', targetType: 'accessory',
                targetId: id, element: getAccessoryLabel(id), details: `${getAccessoryLabel(id)} (${sign}${delta})`, delta
            }
        });
    });

    const countRows = [
        ...CLICKITUP_SIZES.flatMap((size) => CLICKITUP_FIELD_DEFINITIONS.map((field) => {
            const key = getClickitupFieldCountKey(size, field.key);
            return { key, label: formatClickitupCountKeyLabel(key) };
        })),
        ...CLICKITUP_ACCESSORIES.map(({ id }) => ({ key: getClickitupCountKey('accessory', id), label: getAccessoryLabel(id) }))
    ];
    countRows.forEach(({ key, label }) => {
        const localCounted = inventoryData.clickitupCounted?.[key] === true;
        const cloudCounted = cloudInventoryData.clickitupCounted?.[key] === true;
        if (localCounted === cloudCounted) return;
        changes.push({
            key: `cu-counted-${key}`,
            title: 'ClickitUp inventering',
            desc: label,
            icon: localCounted ? '✓' : '↺',
            color: 'var(--primary)'
        });
    });

    const otherLocal = inventoryData.otherItems || [];
    const otherCloud = cloudInventoryData.otherItems || [];
    const otherCloudMap = otherCloud.reduce<Record<string, OtherInventoryItem>>((acc, item) => {
        acc[item.id] = item;
        return acc;
    }, {});
    const otherLocalMap = otherLocal.reduce<Record<string, OtherInventoryItem>>((acc, item) => {
        acc[item.id] = item;
        return acc;
    }, {});

    otherLocal.forEach((item) => {
        const savedItem = otherCloudMap[item.id];
        const categoryLabel = getOtherInventoryCategoryLabel(item.category);
        if (!savedItem) {
            changes.push({
                key: `other-add-${item.id}`,
                title: 'Värmare & övrigt: Lades till',
                desc: `${item.name} (${categoryLabel}, ${item.quantity} st)`,
                icon: '+',
                color: 'var(--success)',
                log: {
                    action: 'Lades Till',
                    system: 'Värmare & övrigt',
                    category: 'other',
                    targetType: 'other_item',
                    targetId: item.id,
                    element: item.name,
                    details: `${item.name} (${categoryLabel}${item.note ? ` · ${item.note}` : ''})`,
                    delta: item.quantity
                }
            });
            return;
        }

        const delta = item.quantity - savedItem.quantity;
        if (delta !== 0) {
            const sign = delta > 0 ? '+' : '';
            changes.push({
                key: `other-qty-${item.id}`,
                title: item.name,
                desc: categoryLabel,
                icon: `${sign}${delta}`,
                color: delta > 0 ? 'var(--success)' : 'var(--danger)',
                log: {
                    action: 'Justering',
                    system: 'Värmare & övrigt',
                    category: 'other',
                    targetType: 'other_item',
                    targetId: item.id,
                    element: item.name,
                    details: `${item.name} (${sign}${delta})`,
                    delta
                }
            });
        }

        const metaChanged = item.name !== savedItem.name
            || item.category !== savedItem.category
            || item.note !== savedItem.note;
        if (metaChanged) {
            changes.push({
                key: `other-meta-${item.id}`,
                title: 'Värmare & övrigt: Ändrades',
                desc: `${item.name} (${categoryLabel})`,
                icon: 'upd',
                color: 'var(--primary)',
                log: {
                    action: 'Ändrades',
                    system: 'Värmare & övrigt',
                    category: 'other',
                    targetType: 'other_item',
                    targetId: item.id,
                    element: item.name,
                    details: `${item.name} (${categoryLabel}${item.note ? ` · ${item.note}` : ''})`,
                    delta: null
                }
            });
        }

        if (item.counted !== savedItem.counted) {
            changes.push({
                key: `other-counted-${item.id}`,
                title: 'Värmare & övrigt inventering',
                desc: item.name,
                icon: item.counted ? '✓' : '↺',
                color: 'var(--primary)'
            });
        }
    });

    otherCloud.forEach((savedItem) => {
        if (otherLocalMap[savedItem.id]) return;
        const categoryLabel = getOtherInventoryCategoryLabel(savedItem.category);
        changes.push({
            key: `other-del-${savedItem.id}`,
            title: 'Värmare & övrigt: Togs bort',
            desc: `${savedItem.name} (${categoryLabel})`,
            icon: '-',
            color: 'var(--danger)',
            log: {
                action: 'Togs Bort',
                system: 'Värmare & övrigt',
                category: 'other',
                targetType: 'other_item',
                targetId: savedItem.id,
                element: savedItem.name,
                details: `${savedItem.name} (${categoryLabel})`,
                delta: savedItem.quantity > 0 ? -savedItem.quantity : null
            }
        });
    });

    if (inventoryData.notes !== cloudInventoryData.notes) {
        changes.push({
            key: 'inventory-notes',
            title: 'Huvudnoteringar',
            desc: 'Noteringar har ändrats',
            icon: 'txt',
            color: 'var(--primary)'
        });
    }

    return changes;
}
