import { describe, expect, it } from 'vitest';
import {
    BAHAMA_FRAME_OPTIONS,
    BAHAMA_HEAT_OPTIONS,
    BAHAMA_LOCATION_OPTION_GROUPS,
    BAHAMA_LOCATION_OPTIONS,
    BAHAMA_TEXTILE_OPTION_GROUPS,
    BAHAMA_TEXTILE_OPTIONS,
    BAHAMA_TYPE_OPTIONS,
    formatBahamaLocationOptionLabel,
    getBahamaGroupedSizeOptions,
    getBahamaSizeOptions
} from '../src/components/features/inventoryOptions';

describe('inventoryOptions', () => {
    it('reads BaHaMa size options from the catalog models including One', () => {
        expect(BAHAMA_TYPE_OPTIONS).toEqual(['Pure', 'Jumbrella', 'XL', 'One']);
        expect(getBahamaSizeOptions('Pure')).toContain('2x2');
        expect(getBahamaSizeOptions('Jumbrella')).toContain('4x4 Kvadrat');
        expect(getBahamaSizeOptions('XL')).toContain('7x7 Kvadrat');
        expect(getBahamaSizeOptions('One')).toContain('4x4 Kvadrat');
        expect(getBahamaSizeOptions('ONE')).toContain('5* Runda');
        expect(getBahamaSizeOptions('Specialmodell')).toEqual([]);
    });

    it('groups BaHaMa size options like the configurator', () => {
        expect(getBahamaGroupedSizeOptions('Jumbrella')).toEqual([
            expect.objectContaining({ label: 'Kvadrat', options: expect.arrayContaining(['3x3 Kvadrat', '4x4 Kvadrat']) }),
            expect.objectContaining({ label: 'Runda', options: expect.arrayContaining(['3* Runda', '7* Runda']) }),
            expect.objectContaining({ label: 'Rektangel', options: expect.arrayContaining(['3x1,5 Rektangel', '6x4,5 Rektangel']) })
        ]);
    });

    it('offers BaHaMa storage locations as canonical rack, floor and depth combinations', () => {
        expect(BAHAMA_LOCATION_OPTIONS).toHaveLength(40);
        expect(BAHAMA_LOCATION_OPTIONS).toContain('Grenställ 1 våning 1 främre plats');
        expect(BAHAMA_LOCATION_OPTIONS).toContain('Grenställ 3 våning 5 bakre plats');
        expect(BAHAMA_LOCATION_OPTIONS).toContain('Grenställ 4 våning 1 bakre plats');
        expect(BAHAMA_LOCATION_OPTIONS).not.toContain('Grenställ 5 våning 1 främre plats');
        expect(BAHAMA_LOCATION_OPTIONS).not.toContain('Grenställ 1 våning 6 främre plats');
    });

    it('groups BaHaMa storage locations by rack', () => {
        expect(BAHAMA_LOCATION_OPTION_GROUPS).toHaveLength(4);
        expect(BAHAMA_LOCATION_OPTION_GROUPS[2]).toEqual({
            label: 'Grenställ 3',
            options: [
                'Grenställ 3 våning 5 främre plats',
                'Grenställ 3 våning 5 bakre plats',
                'Grenställ 3 våning 4 främre plats',
                'Grenställ 3 våning 4 bakre plats',
                'Grenställ 3 våning 3 främre plats',
                'Grenställ 3 våning 3 bakre plats',
                'Grenställ 3 våning 2 främre plats',
                'Grenställ 3 våning 2 bakre plats',
                'Grenställ 3 våning 1 främre plats',
                'Grenställ 3 våning 1 bakre plats'
            ]
        });
        expect(formatBahamaLocationOptionLabel('Grenställ 3 våning 5 främre plats')).toBe('Våning 5 · Främre');
    });

    it('includes textile options extracted from Betex 05 and Akryl color charts', () => {
        expect(BAHAMA_TEXTILE_OPTIONS).toContain('9947 - mushroom');
        expect(BAHAMA_TEXTILE_OPTIONS).toContain('2821 - Silver');
    });

    it('includes Oak, Rust and Concrete alongside 7016 and 9016 for BaHaMa frame options', () => {
        expect(BAHAMA_FRAME_OPTIONS).toEqual(['7016', '9016', 'Oak', 'Rust', 'Concrete']);
    });

    it('includes Premod alongside Heaters and Ingen for BaHaMa heating options', () => {
        expect(BAHAMA_HEAT_OPTIONS).toEqual(['Heaters', 'Premod', 'Ingen']);
    });

    it('groups textile options by color chart', () => {
        expect(BAHAMA_TEXTILE_OPTION_GROUPS).toEqual([
            expect.objectContaining({
                label: 'Betex 05',
                options: expect.arrayContaining(['9947 - mushroom', '9956 - birch'])
            }),
            expect.objectContaining({
                label: 'Akryl',
                options: expect.arrayContaining(['2821 - Silver', '2170 - Black'])
            })
        ]);
    });
});
