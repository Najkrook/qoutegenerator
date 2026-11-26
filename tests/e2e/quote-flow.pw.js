import { readFile } from 'node:fs/promises';
import { expect, test } from 'playwright/test';

const fixtures = {
    '/src/services/authService.ts': await readFile(new URL('./fixtures/authService.js', import.meta.url), 'utf8'),
    '/src/services/firebase.ts': await readFile(new URL('./fixtures/firebase.js', import.meta.url), 'utf8')
};

test('creates a quote draft and keeps it after a reload', async ({ page, context, baseURL }) => {
    const allowedOrigin = new URL(baseURL).origin;
    await context.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== allowedOrigin) return route.abort('blockedbyclient');
        if (fixtures[url.pathname]) {
            return route.fulfill({ contentType: 'application/javascript', body: fixtures[url.pathname] });
        }
        return route.continue();
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Skapa ny offert' }).click();
    await expect(page).toHaveURL(/\/quote\/new\/product-lines$/);

    const toConfiguration = page.getByRole('button', { name: 'Fortsätt till konfiguration' });
    await expect(toConfiguration).toBeDisabled();
    await page.getByRole('checkbox', { name: /BaHaMa/ }).check();
    await toConfiguration.click();
    await expect(page).toHaveURL(/\/quote\/new\/configuration$/);

    const toPricing = page.getByRole('button', { name: 'Fortsätt till prissättning' });
    await expect(toPricing).toBeDisabled();
    await page.getByRole('button', { name: /Lägg till produkt/ }).click();
    await expect(page.getByRole('heading', { name: /Produkt 1 \(BaHaMa\)/ })).toBeVisible();
    await page.getByText('Modell', { exact: true }).locator('..').getByRole('combobox').selectOption('Jumbrella');
    await page.getByText('Storlek', { exact: true }).locator('..').getByRole('combobox').selectOption('3x3 Kvadrat');
    await page.getByText('Antal', { exact: true }).locator('..').getByRole('spinbutton').fill('2');
    await toPricing.click();
    await expect(page).toHaveURL(/\/quote\/new\/pricing$/);

    await page.getByLabel('Övergripande offertrabatt i procent').fill('10');
    const pricingName = page.getByLabel('Redigera radnamn');
    await expect(pricingName).toHaveValue(/Jumbrella/);
    const pricingRow = pricingName.locator('xpath=ancestor::tr');
    await expect(pricingRow.getByRole('cell').nth(1)).toHaveText('3x3');
    await expect(pricingRow.getByRole('cell').nth(3)).toHaveText('2');
    await expect(pricingRow.getByRole('spinbutton')).toHaveValue('10');
    const grossPrice = await pricingRow.getByRole('cell').nth(4).innerText();
    const netPrice = await pricingRow.getByRole('cell').last().innerText();
    const amount = (text) => Number(text.replace(/\D/g, ''));
    expect(amount(grossPrice)).toBeGreaterThan(0);
    expect(Math.abs(amount(netPrice) - amount(grossPrice) * 0.9)).toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Granska offert' }).click();
    await expect(page).toHaveURL(/\/quote\/new\/summary$/);
    await expect(page.getByRole('heading', { name: 'Offertsammanställning' })).toBeVisible();
    const summaryRow = page.getByRole('row').filter({ hasText: 'Jumbrella' });
    await expect(summaryRow.getByRole('cell').nth(1)).toHaveText('3x3');
    await expect(summaryRow.getByRole('cell').nth(2)).toHaveText(`${netPrice} SEK`);
    await expect(summaryRow.getByRole('cell').nth(3)).toHaveText('2');
    await expect(summaryRow.getByRole('cell').last()).toHaveText('-10%');

    const company = page.getByLabel('Företag / organisation *');
    const email = page.getByLabel('E-post (för offert / signering)');
    await company.fill('Testkund AB');
    await email.fill('kund@example.invalid');
    await page.reload();
    await expect(company).toHaveValue('Testkund AB');
    await expect(email).toHaveValue('kund@example.invalid');
    await expect(summaryRow.getByRole('cell').nth(2)).toHaveText(`${netPrice} SEK`);
    await expect(summaryRow.getByRole('cell').nth(3)).toHaveText('2');
    await expect(summaryRow.getByRole('cell').last()).toHaveText('-10%');
});
