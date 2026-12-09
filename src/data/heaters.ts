import type { BuilderAddon, BuilderItem } from '../types/contracts';

export const XDI_MODEL = 'XDI 16 G20-20';
export const XDI_FREIGHT = { id: 'xdi_freight', name: 'Nettofrakt XDI Frankrike–Sverige', price: 2250 };
export const XDI_BLACK = { id: 'xdi_black', name: 'Färgval XDI svart', price: 3822 };

export function isXdiFreight(addon: BuilderAddon): boolean {
    return addon.id === XDI_FREIGHT.id && !('isCustom' in addon && addon.isCustom);
}

function isXdiHeater(item: BuilderItem): boolean {
    return item.line === 'Fiesta' && item.model === XDI_MODEL && item.size === 'Standard';
}

export function reconcileXdiFreight(items: BuilderItem[], previous: BuilderItem[] = []): BuilderItem[] {
    const heaters = items.filter(isXdiHeater);
    if (!heaters.length) return items;

    const owner = heaters.find(item => item.addons.some(isXdiFreight)) || heaters[0];
    const freight = owner.addons.find(isXdiFreight)
        || previous.filter(isXdiHeater).flatMap(item => item.addons).find(isXdiFreight)
        || { id: XDI_FREIGHT.id, qty: 1, discountPct: 0 };

    return items.map(item => {
        if (!isXdiHeater(item)) return item;
        const existing = item.addons.filter(isXdiFreight);
        if (item === owner ? existing.length === 1 : existing.length === 0) return item;
        const addons = item.addons.filter(addon => !isXdiFreight(addon));
        if (item === owner) addons.push(freight);
        return { ...item, addons };
    });
}
