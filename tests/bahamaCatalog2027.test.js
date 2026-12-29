import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogData } from '../src/data/catalog';
import { computeQuoteTotals } from '../src/services/calculationEngine';

const priceList2026 = JSON.parse(
    fs.readFileSync(path.resolve('docs/price-lists/bahama-2026.json'), 'utf8')
);
const priceList2027 = JSON.parse(
    fs.readFileSync(path.resolve('docs/price-lists/bahama-2027.json'), 'utf8')
);

function getModel(modelName) {
    return catalogData.BaHaMa.models[modelName];
}

function getAddonItems(modelName) {
    return getModel(modelName).addonCategories.flatMap((category) => (
        category.items.map((item) => ({
            ...item,
            categoryId: category.id,
            categoryName: category.name
        }))
    ));
}

function getAddonMap(modelName) {
    return new Map(getAddonItems(modelName).map((item) => [item.id, item]));
}

function expectAddonPrices(modelName, expectedPrices) {
    const addons = getAddonMap(modelName);

    Object.entries(expectedPrices).forEach(([id, price]) => {
        expect(addons.get(id), `${modelName} missing addon ${id}`).toBeTruthy();
        expect(addons.get(id).price).toBe(price);
    });
}

function expectCategoryPrices(modelName, categoryId, expectedPrices) {
    const category = getModel(modelName).addonCategories.find((candidate) => candidate.id === categoryId);
    expect(category, `${modelName} missing category ${categoryId}`).toBeTruthy();

    const pricesById = Object.fromEntries(category.items.map((item) => [item.id, item.price]));
    expect(pricesById).toEqual(expectedPrices);
}

describe('BaHaMa 2027 catalog data', () => {
    it('archives 2026 prices and keeps all 7 models in the parsed 2027 reference file while exposing 6 models in the portal', () => {
        expect(priceList2026.meta.year).toBe(2026);
        expect(priceList2026.catalog.models.Jumbrella.sizes['3x3 Kvadrat'].price).toBe(2390);
        expect(Object.keys(priceList2027.models)).toEqual([
            'Pure',
            'One',
            'Jumbrella',
            'Jumbrella XL',
            'Jumbrella outSide',
            'Magnum',
            'Largo'
        ]);
        expect(Object.keys(catalogData.BaHaMa.models)).toEqual([
            'Jumbrella',
            'Jumbrella XL',
            'Pure',
            'One',
            'Jumbrella outSide',
            'Magnum'
        ]);
        expect(catalogData.BaHaMa.models.Largo).toBeUndefined();
    });

    it('matches the Pure 2027 base prices, add-ons, replacement canopies and new additions', () => {
        const pure27 = priceList2027.models.Pure;
        const sizes = getModel('Pure').sizes;

        expect(sizes['2x2'].price).toBe(pure27.parasols.square['2 × 2'].betex05);
        expect(sizes['3x3'].price).toBe(pure27.parasols.square['3 × 3'].betex05);
        expect(sizes['4x4'].price).toBe(pure27.parasols.square['4 × 4'].betex05);
        expect(sizes['Ø3,5'].price).toBe(pure27.parasols.round['ø 3,5'].betex05);
        expect(sizes['3,5x2'].price).toBe(pure27.parasols.rectangle['3,5 × 2,0'].betex05);

        expectAddonPrices('Pure', {
            pure_gjuthylsa: 370,
            pure_surface_mount: 530,
            pure_powder_coat_crossframe: 240,
            pure_powder_coat_4: 550,
            pure_flagstone: 7,
            pure_flagstones_8: 256,
            pure_valance_35x3: 200,
            pure_valance_4x25: 200,
            pure_liro_mobile_stand: 2720,
            pure_delschen_mobile_stand: 1200,
            pure_fischer_bolts: 200,
            pure_krinner_plate: 270,
            pure_multi_use_flange_plate: 240,
            pure_spacer_tipping: 320,
            pure_pole_extension: 190,
            pure_pole_reduction: 190,
            pure_soft_foam: 360,
            pure_cover_basic: 150,
            pure_cover_comfort: 410,
            pure_cover_comfort_rod: 503,
            pure_base_cover: 2940,
            pure_combined_mounting: 840,
            pure_print_on_membrane: 1100,
            custom_edge_binding: 250
        });

        expectCategoryPrices('Pure', 'pure_textil_valance_round', {
            pure_textil_valance_o2: 820,
            pure_textil_valance_o25: 820,
            pure_textil_valance_o3: 910,
            pure_textil_valance_o35: 1010,
            pure_textil_valance_o4: 1140
        });
        expectCategoryPrices('Pure', 'pure_textil_valance_square', {
            pure_textil_valance_2x2: 890,
            pure_textil_valance_25x25: 920,
            pure_textil_valance_3x3: 1030,
            pure_textil_valance_35x35: 1150,
            pure_textil_valance_4x4: 1270
        });
        expectCategoryPrices('Pure', 'pure_textil_valance_rect', {
            pure_textil_valance_25x2: 820,
            pure_textil_valance_3x2: 820,
            pure_textil_valance_3x25: 940,
            pure_textil_valance_35x2: 940,
            pure_textil_valance_35x25: 1020,
            pure_textil_valance_35x3: 1080,
            pure_textil_valance_4x2: 1020,
            pure_textil_valance_4x25: 1080,
            pure_textil_valance_4x3: 1180,
            pure_textil_valance_4x35: 1260
        });
    });

    it('includes the new One model with exact PDF decimals and computes quote totals accurately', () => {
        const one27 = priceList2027.models.One;
        const oneModel = getModel('One');

        expect(oneModel.sizes).toEqual({
            '4x4 Kvadrat': { price: one27.parasols.square['4 × 4'].elegance },
            '4,5x4,5 Kvadrat': { price: one27.parasols.square['4.5 × 4.5'].elegance },
            '5x5 Kvadrat': { price: one27.parasols.square['5 × 5'].elegance },
            '4* Runda': { price: one27.parasols.round['ø 4'].elegance },
            '4,5* Runda': { price: one27.parasols.round['ø 4,5'].elegance },
            '5* Runda': { price: one27.parasols.round['ø 5'].elegance }
        });

        expectAddonPrices('One', {
            one_steel_base_8_490: 3109.24,
            one_steel_base_4_740: 3193.28,
            one_tilting_ground_fixing: 0,
            one_tiltable_ground_electrical: 0,
            one_oct_surface_mount: 613.45,
            one_fischer_bolts: 352.94,
            one_krinner_plate: 260.5,
            one_multi_flange_plate: 260,
            one_led_strips_8_comfort: 1760,
            one_led_strips_8_pro: 1860,
            one_led_spotlight: 260,
            one_cover_comfort: 440,
            one_telescopic_pole: 93,
            one_frame_custom: 610,
            one_v4a_maritime: 340,
            one_pole_extension: 260,
            one_pole_shortening: 260
        });

        const summary = computeQuoteTotals({
            catalogData,
            state: {
                exchangeRate: 10,
                builderItems: [
                    {
                        id: 'one_1',
                        line: 'BaHaMa',
                        model: 'One',
                        size: '4x4 Kvadrat',
                        qty: 1,
                        discountPct: 0,
                        addons: [
                            { id: 'one_oct_surface_mount', qty: 1, discountPct: 0 },
                            { id: 'one_led_strips_8_pro', qty: 1, discountPct: 0 }
                        ]
                    }
                ],
                gridSelections: {},
                customCosts: []
            }
        });

        expect(summary.finalTotalSek).toBeCloseTo((5277.31 + 613.45 + 1860) * 10, 6);
    });

    it('matches the Jumbrella 2027 prices, telescopic pole fix, new add-ons and excludes normal tipping base', () => {
        const sizes = getModel('Jumbrella').sizes;
        expect(sizes['3x3 Kvadrat'].price).toBe(2450);
        expect(sizes['4x4 Kvadrat'].price).toBe(3120);
        expect(sizes['6x6 Kvadrat'].price).toBe(5490);
        expect(sizes['3x1,5 Rektangel'].price).toBe(2090);
        expect(sizes['6x4 Rektangel'].price).toBe(4150);

        expectAddonPrices('Jumbrella', {
            gjuthylsa_jumbrella: 580,
            jumb_in_ground_tipping_base_electrical: 580,
            jumb_v4a_maritime: 290,
            jumb_valance_o4: 260,
            jumb_valance_o63: 380,
            jumb_liro_mobile_stand: 2720,
            jumb_delschen_mobile_stand: 1200,
            jumb_spacer_steel_plate_base: 400,
            jumb_spacer_electrics: 440,
            jumb_powder_coat_steel_4_490: 540,
            jumb_powder_coat_steel_4_740: 650,
            powder_coat: 280,
            jumb_fischer_bolts: 350,
            jumb_multi_use_flange_plate: 260,
            jumb_cover_basic: 150,
            cover_comfort: 410,
            telescopic_rod: 93,
            jumb_soft_foam: 360,
            classic_light: 660,
            magic_light: 1440,
            jumb_magic_light_pro: 1540,
            jumb_concrete_base: 1820,
            jumb_base_cover: 2940,
            jumb_base_cover_large: 3090,
            jumb_combined_mounting_tilt: 1000,
            jumb_combined_mounting_fixed: 1270,
            jumb_krinner_plate: 270,
            jumb_wifi_prep: 1580,
            jumb_print_on_membrane: 1100,
            cementsten: 5,
            heater_unit_with_mount: 540,
            heater_unit_without_mount: 450,
            jumb_tophatt: 358,
            jumb_topboll: 186,
            jumb_textil_roll_1m: 50
        });

        const jumbrellaAddons = getAddonMap('Jumbrella');
        expect(jumbrellaAddons.has('gjuthylsa_jumbrella')).toBe(true);
        expect(jumbrellaAddons.has('in_ground_sleeve')).toBe(false);
        expect(jumbrellaAddons.has('jumb_in_ground_tipping_base')).toBe(false);

        expectCategoryPrices('Jumbrella', 'jumb_textil_valance_round', {
            jumb_textil_valance_o3: 930,
            jumb_textil_valance_o35: 1050,
            jumb_textil_valance_o4: 1260,
            jumb_textil_valance_o45: 1500,
            jumb_textil_valance_o5: 1660,
            jumb_textil_valance_o56: 2000,
            jumb_textil_valance_o63: 2390,
            jumb_textil_valance_o7: 2500
        });
        expectCategoryPrices('Jumbrella', 'jumb_textil_valance_square', {
            jumb_textil_valance_3x3: 1110,
            jumb_textil_valance_35x35: 1460,
            jumb_textil_valance_4x4: 1590,
            jumb_textil_valance_45x45: 1810,
            jumb_textil_valance_5x5: 2290,
            jumb_textil_valance_6x6: 2490
        });
        expectCategoryPrices('Jumbrella', 'jumb_textil_valance_rect', {
            jumb_textil_valance_3x15: 860,
            jumb_textil_valance_3x35: 1370,
            jumb_textil_valance_4x2: 1090,
            jumb_textil_valance_4x3: 1440,
            jumb_textil_valance_4x35: 1500,
            jumb_textil_valance_45x3: 1500,
            jumb_textil_valance_45x35: 1550,
            jumb_textil_valance_45x4: 1640,
            jumb_textil_valance_5x25: 1440,
            jumb_textil_valance_5x3: 1510,
            jumb_textil_valance_5x375: 1840,
            jumb_textil_valance_5x4: 1840,
            jumb_textil_valance_6x3: 1840,
            jumb_textil_valance_6x4: 2170,
            jumb_textil_valance_6x45: 2500
        });
    });

    it.each([
        ['5x5 Kvadrat', '5x5', 8740, 9280],
        ['5,5x5,5 Kvadrat', '55x55', 9250, 9850],
        ['6x6 Kvadrat', '6x6', 10200, 10860],
        ['7x7 Kvadrat', '7x7', 12640, 13570],
        ['6x5,14 Rektangel', '6x514', 10200, 10860],
        ['7x5 Rektangel', '7x5', 11730, 12520],
        ['7x6 Rektangel', '7x6', 12800, 13730]
    ])('matches complete Precontraint 302 list prices for XL %s in 2027', (size, suffix, plain, withValance) => {
        const upgrade = 'xl_upgrade_precontraint_' + suffix;
        for (const [ids, expected] of [
            [[upgrade], plain],
            [[upgrade + '_valance', 'xl_valance_' + suffix], withValance]
        ]) {
            const item = {
                line: 'BaHaMa', model: 'Jumbrella XL', size, qty: 1,
                addons: ids.map(id => ({ id, qty: 1 }))
            };
            const totals = computeQuoteTotals({ catalogData, state: { exchangeRate: 10, builderItems: [item] } });
            expect(totals.finalTotalSek).toBe(expected * 10);
        }
    });

    it('matches Jumbrella XL 2027 valances, rectified rectangular gutters and new add-ons', () => {
        expectAddonPrices('Jumbrella XL', {
            xl_gjuthylsa: 760,
            xl_conn_tipping: 480,
            xl_flagstones_16: 512,
            xl_powder_coat_steel_base: 680,
            xl_magic_light: 1730,
            xl_magic_light_pro: 1830,
            xl_cover_comfort: 520,
            xl_telescopic_rod: 93,
            xl_hang_lng_6x514: 1380,
            xl_hang_lng_7x5: 1600,
            xl_hang_lng_7x6: 1600,
            xl_hang_krt_6x514: 1220,
            xl_hang_krt_7x5: 1220,
            xl_hang_krt_7x6: 1380,
            xl_tv_mod_1: 660,
            xl_tv_mod_2: 1300,
            xl_wifi_mod: 1580,
            xl_gutter_frame_mod: 220,
            xl_base_cover: 3090,
            xl_fischer_bolts: 700,
            xl_forklift_packaging: 180,
            xl_print_on_membrane: 1100
        });
        expectCategoryPrices('Jumbrella XL', 'valance_kvadrat', {
            xl_valance_5x5: 470,
            xl_valance_55x55: 520,
            xl_valance_6x6: 580,
            xl_valance_7x7: 800
        });
        expectCategoryPrices('Jumbrella XL', 'valance_rektangel', {
            xl_valance_6x514: 580,
            xl_valance_7x5: 690,
            xl_valance_7x6: 800
        });
    });

    it('sets Magnum TV preparation to price upon request and includes Professional LED strip add-ons', () => {
        const magnumAddons = getAddonMap('Magnum');
        expect(magnumAddons.get('magnum_tv')).toMatchObject({
            price: 0,
            priceUponRequest: true
        });
        expectAddonPrices('Magnum', {
            magnum_lighting_rgbw_8_10_pro: 3360,
            magnum_lighting_rgbw_10_12x12_pro: 3880,
            magnum_lighting_rgbw_16_20_pro: 6400,
            magnum_lighting_rgbw_20_12x12_pro: 7650
        });
    });

    it('includes representative 2027 Pure and Jumbrella add-ons in quote totals', () => {
        const summary = computeQuoteTotals({
            catalogData,
            state: {
                exchangeRate: 10,
                builderItems: [
                    {
                        id: 'pure_1',
                        line: 'BaHaMa',
                        model: 'Pure',
                        size: '2x2',
                        qty: 1,
                        discountPct: 0,
                        addons: [
                            { id: 'pure_soft_foam', qty: 2, discountPct: 0 },
                            { id: 'pure_textil_valance_4x4', qty: 1, discountPct: 0 }
                        ]
                    },
                    {
                        id: 'jumbrella_1',
                        line: 'BaHaMa',
                        model: 'Jumbrella',
                        size: '3x3 Kvadrat',
                        qty: 1,
                        discountPct: 0,
                        addons: [
                            { id: 'jumb_spacer_electrics', qty: 1, discountPct: 0 },
                            { id: 'jumb_textil_valance_6x45', qty: 1, discountPct: 0 }
                        ]
                    }
                ],
                gridSelections: {},
                customCosts: []
            }
        });

        const addonRows = Object.fromEntries(
            summary.totals
                .filter((row) => row.source.type === 'builder-addon')
                .map((row) => [row.source.addonId, row])
        );

        expect(addonRows.pure_soft_foam.gross).toBe(7200);
        expect(addonRows.pure_textil_valance_4x4.unitPrice).toBe(12700);
        expect(addonRows.jumb_spacer_electrics.unitPrice).toBe(4400);
        expect(addonRows.jumb_textil_valance_6x45.unitPrice).toBe(25000);
        expect(summary.grossTotalSek).toBe((1500 + 720 + 1270 + 2450 + 440 + 2500) * 10);
    });
});
