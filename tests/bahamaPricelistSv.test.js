import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    buildSwedishPriceListHtml,
    convertEurToSek,
    DEFAULT_EXCHANGE_RATE,
    formatCellValue,
    formatSekNumber,
    normalizeSwedishSize
} from '../scripts/bahamaPricelistSvBuilder.mjs';

const priceList2027 = JSON.parse(
    fs.readFileSync(path.resolve('docs/price-lists/bahama-2027.json'), 'utf8')
);

describe('BaHaMa 2027 Swedish price list builder', () => {
    it('converts EUR to nearest whole SEK with 12.2 default rate', () => {
        expect(DEFAULT_EXCHANGE_RATE).toBe(12.2);
        expect(convertEurToSek(1360)).toBe(16592);
        expect(convertEurToSek(32)).toBe(390);
        expect(convertEurToSek(22)).toBe(268);
        expect(convertEurToSek(5277.31)).toBe(64383);
        expect(convertEurToSek(5714.29)).toBe(69714);
        expect(convertEurToSek(6176.47)).toBe(75353);
        expect(convertEurToSek(-200)).toBe(-2440);
        expect(convertEurToSek(187800)).toBe(2291160);
    });

    it('formats cells cleanly for Swedish prices, surcharges, included, on request, and unavailable', () => {
        expect(formatCellValue(1360, 12.2)).toBe('16\u00A0592');
        expect(formatCellValue(0, 12.2, { isSurcharge: true })).toBe('+0');
        expect(formatCellValue(210, 12.2, { isSurcharge: true })).toBe('+2\u00A0562');
        expect(formatCellValue(-200, 12.2)).toBe('−2\u00A0440');
        expect(formatCellValue('included', 12.2)).toBe('Ingår');
        expect(formatCellValue('on request', 12.2)).toBe('På förfrågan');
        expect(formatCellValue(null, 12.2)).toBe('–');
        expect(formatSekNumber(2440)).toBe('2\u00A0440');
        expect(normalizeSwedishSize('4.0 × 3.5')).toBe('4,0 × 3,5');
    });

    it('includes all 7 models, Swedish copy, BRIXX sender info, and hides EUR/exchange rate completely', () => {
        const html = buildSwedishPriceListHtml(priceList2027, {
            rate: 12.2,
            brixxLogoDataUri: ''
        });

        for (const modelName of [
            'Pure',
            'One',
            'Jumbrella',
            'Jumbrella XL',
            'Jumbrella outSide',
            'Magnum',
            'Largo'
        ]) {
            expect(html).toContain(`data-model="${modelName}"`);
        }

        expect(html).toContain('Prislista 2027');
        expect(html).toContain('SEK exkl. moms');
        expect(html).toContain('BRIXX EUROPE');
        expect(html).toContain('team@brixx.se');
        expect(html).toContain('www.brixx.se');
        expect(html).toContain('Gäller fr.o.m. 01/2027 · Alla priser anges i SEK exkl. moms · Med reservation för pris- och produktändringar');
        expect(html).toContain('2\u00A0440 kr per duk');
        expect(html).toContain('16\u00A0592');
        expect(html).toContain('64\u00A0383');
        expect(html).toContain('2\u00A0291\u00A0160');

        const visibleText = html
            .replace(/<style[\s\S]*?<\/style>/g, '')
            .replace(/<script[\s\S]*?<\/script>/g, '')
            .replace(/<[^>]+>/g, ' ');

        expect(visibleText).not.toMatch(/€/);
        expect(visibleText).not.toMatch(/\bEUR\b/i);
        expect(visibleText).not.toMatch(/\beuro\b/i);
        expect(visibleText).not.toMatch(/12[,.]2/);
        expect(visibleText).not.toMatch(/Bahama GmbH/i);
        expect(visibleText).not.toMatch(/Reichshof/i);
        expect(visibleText).not.toMatch(/bahama\.de/i);
        expect(visibleText).not.toMatch(/Sonderfarben/i);
        expect(visibleText).not.toMatch(/Mindestbestellmenge/i);
    });

    it('supports custom exchange rate without leaking the rate into visible text', () => {
        const html = buildSwedishPriceListHtml(priceList2027, {
            rate: 11.5,
            brixxLogoDataUri: ''
        });
        expect(html).toContain('15\u00A0640');
        expect(html).toContain('2\u00A0300 kr per duk');

        const visibleText = html
            .replace(/<style[\s\S]*?<\/style>/g, '')
            .replace(/<script[\s\S]*?<\/script>/g, '')
            .replace(/<[^>]+>/g, ' ');
        expect(visibleText).not.toMatch(/11[,.]5/);
    });
});
