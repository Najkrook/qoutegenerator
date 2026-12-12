import { readFile } from 'node:fs/promises';
import { expect, test } from 'playwright/test';

const product = { line: 'BaHaMa', model: 'Jumbrella', size: '3x3', qty: 1, unitPrice: 100, discountPct: 0, discountSek: 0, net: 100 };
const versions = [
    [product, { ...product, model: 'Skydd' }],
    [{ ...product, qty: 2, unitPrice: 150, discountPct: 10, discountSek: 30, net: 270 }, { ...product, model: 'Fot' }]
].map((productRows, index) => ({
    revisionId: 'r' + index, version: index + 1, savedAtMs: Date.UTC(2026, 11, index + 1),
    commercialSnapshot: {
        productRows,
        productTotals: { finalTotalSek: index ? 370 : 200, totalDiscountSek: index ? 30 : 0, globalDiscountPct: 0 }
    }
})).reverse();

const fixtures = {
    '/src/services/authService.ts': await readFile(new URL('./fixtures/authService.js', import.meta.url), 'utf8'),
    '/src/services/firebase.ts': await readFile(new URL('./fixtures/firebase.js', import.meta.url), 'utf8'),
    '/src/services/quoteRepositoryClient.ts': `
        export const quoteRepository = {
            getUserQuotes: async () => [{ quoteId: 'q1', latestVersion: 2, reference: 'Hamnen', status: 'draft', totalSek: 370 }],
            getQuoteRevisions: async () => ${JSON.stringify(versions)}
        };
        export const subscribeQuoteCrmLink = () => () => {};
    `
};

test('compares saved product rows from History on desktop and mobile', async ({ context, page, baseURL }, testInfo) => {
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== new URL(baseURL).origin) return route.abort();
        const body = fixtures[url.pathname];
        return body ? route.fulfill({ contentType: 'application/javascript', body }) : route.continue();
    });
    await page.goto('/quotes');
    await page.getByRole('button', { name: 'Visa revisioner' }).click();
    await page.getByRole('button', { name: 'Jämför versioner' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('+170 kr (+85 %)');
    const changed = dialog.getByRole('listitem').filter({ hasText: 'Jumbrella' });
    for (const text of ['Ändrad', 'Antal12', 'À-pris100 kr150 kr', 'Rabatt0 %10 %', 'Radbelopp100 kr270 kr']) {
        await expect(changed).toContainText(text);
    }
    await expect(dialog.getByRole('listitem').filter({ hasText: 'Skydd' })).toContainText('Borttagen');
    await expect(dialog.getByRole('listitem').filter({ hasText: 'Fot' })).toContainText('Tillagd');
    for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 860 });
        await expect(dialog.getByText('Prisskillnad', { exact: false })).toBeVisible();
        expect(await dialog.getByRole('list').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await page.screenshot({ path: testInfo.outputPath(width + '.png') });
    }
    await page.getByLabel('Från version').selectOption('r1');
    await expect(dialog).toContainText('−170 kr (−45,95 %)');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Jämför versioner' })).toBeFocused();
});
