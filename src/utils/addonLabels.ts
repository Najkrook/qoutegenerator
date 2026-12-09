import { XDI_FREIGHT } from '../data/heaters';

export const DEFAULT_ADDON_FALLBACK_NAME = 'Egen rad';
export const DEFAULT_UNKNOWN_ADDON_NAME = 'Okant tillval';

export function formatAddonLabel(name: string | null | undefined, fallback = DEFAULT_ADDON_FALLBACK_NAME): string {
    return `Tillval: ${String(name || '').trim() || fallback}`;
}

export function formatBuilderAddonLabel(id: string, name?: string): string {
    return id === XDI_FREIGHT.id ? XDI_FREIGHT.name : formatAddonLabel(name || id, DEFAULT_UNKNOWN_ADDON_NAME);
}

export function formatBuilderModelLabel(line = '', model = ''): string {
    return line === 'Fiesta' ? model : `${line} ${model}`.trim();
}
