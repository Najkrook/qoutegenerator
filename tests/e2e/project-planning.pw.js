import { readFile } from 'node:fs/promises';
import { expect, test } from 'playwright/test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const host = process.env.FIRESTORE_EMULATOR_HOST;
const user = 'playwright-quote-user';
const auth = await readFile(new URL('./fixtures/authService.js', import.meta.url), 'utf8');

async function routeToEmulator(context, page, port, baseURL) {
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === 'http://127.0.0.1:' + port) return route.continue();
        if (url.origin !== new URL(baseURL).origin) return route.abort();
        if (url.pathname === '/src/services/authService.ts') return route.fulfill({ contentType: 'application/javascript', body: auth });
        if (url.pathname === '/src/services/firebase.ts') return route.fulfill({
            contentType: 'application/javascript',
            body: `export * from '/tests/e2e/fixtures/plannerFirebase.js?port=${port}';`
        });
        return route.continue();
    });
    page.on('pageerror', error => console.error(error.message));
    page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text().slice(0, 250)); });
}

test('accepts a saved version, schedules once, corrects the PDF and reviews a lost booking', async ({ context, page, baseURL }, testInfo) => {
    test.skip(!host, 'Requires the local Firestore emulator');
    const port = Number(host.split(':').pop());
    const env = await initializeTestEnvironment({
        projectId: 'demo-quote-planning',
        firestore: { host: '127.0.0.1', port, rules: await readFile('firestore.rules', 'utf8') }
    });
    try {
        await env.clearFirestore();
        await env.withSecurityRulesDisabled(async ctx => {
            const db = ctx.firestore();
            await setDoc(doc(db, 'user_roles', user), { role: 'admin' });
            await setDoc(doc(db, 'crm_members', user), { name: 'Test', email: 'quote-test@example.invalid' });
            await setDoc(doc(db, 'crm_deals', 'won'), {
                id: 'won', title: 'Hamnen', stage: 'quote', quoteId: 'q1', quoteOwnerUid: user, quoteNumber: 'BRIXX-101',
                quoteVersion: 2, quoteRevisionId: 'r2', valueSek: 2000, companyId: null, primaryContactId: null,
                ownerId: user, ownerName: 'Test', expectedCloseAtMs: null, lostReason: '', lastActivityAtMs: null,
                nextActivityAtMs: null, tags: [], searchText: '', searchPrefixes: [], schemaVersion: 1,
                createdAtMs: 1, updatedAtMs: 1, createdByUid: user, updatedByUid: user, createdByName: 'Test',
                updatedByName: 'Test', archived: false, archivedAtMs: null, archivedByUid: ''
            });
            const ref = doc(db, 'users', user, 'quotes', 'q1');
            await setDoc(ref, {
                ownerUid: user, status: 'sent', quoteNumber: 'BRIXX-101', reference: 'Hamnen',
                company: 'Testkund', originType: 'internal', latestVersion: 2, latestRevisionId: 'r2', updatedAtMs: 1,
                totalSek: 2000, crmDealId: 'won'
            });
            for (const version of [1, 2]) {
                await setDoc(doc(ref, 'revisions', 'r' + version), {
                    version, quoteId: 'q1', savedAtMs: Date.now(),
                    state: { customerInfo: { name: 'Anna', company: 'Kund ' + version, reference: 'Hamnen' } },
                    summary: { finalTotalSek: version * 1000 }
                });
            }
        });
        await routeToEmulator(context, page, port, baseURL);
        const button = name => page.getByRole('button', { name, exact: true });
        const dialog = page.getByRole('dialog');
        await page.goto('/quotes');
        await page.getByLabel('Status för Hamnen').selectOption('won');
        await expect(page.getByLabel('Godkänd offertversion')).toHaveValue('r2');
        await page.getByLabel('Godkänd offertversion').selectOption('r1');
        await button('Bekräfta version').click();
        await expect(page.getByText('Godkänd v1')).toBeVisible();
        await button('Öppna i planeringen').click();
        await expect(page.getByLabel('Projektnamn')).toHaveValue('Kund 1 – Hamnen');
        await expect(page.getByLabel('Kontaktperson')).toBeHidden();
        await expect(button('Öppna i planeringen')).toBeHidden();
        await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('create.png') });
        await page.getByText('Kontaktuppgifter och anteckningar').click();
        await expect(page.getByLabel('Kontaktperson')).toHaveValue('Anna');
        await button('Avbryt').click();
        await page.getByRole('button', { name: /Vunna offerter.*1/ }).click();
        await button('Ingen planering krävs').click();
        await button('Ta bort från listan').click();
        await expect(page.getByText('Inga vunna offerter väntar på planering.')).toBeVisible();
        await page.goto('/quotes');
        await expect(page.getByLabel('Status för Hamnen')).toHaveValue('won');
        await page.getByRole('link', { name: 'Visa i planeringen' }).click();
        await expect(page.getByLabel('Projektnamn')).toHaveValue('Kund 1 – Hamnen');
        await dialog.getByRole('combobox', { name: 'Ansvarig' }).selectOption('erik@brixx.se');
        await dialog.getByRole('button', { name: 'Skapa projekt' }).click();
        await expect(dialog).toHaveCount(0);
        await page.getByRole('article').getByRole('button', { name: /Kund 1 – Hamnen/ }).click();
        await page.getByLabel('Planerad vecka').fill('2027-W03');
        await button('Spara').click();
        await expect(page.locator('[data-column="2027-W03"] article')).toContainText('Kund 1 – Hamnen');
        await expect(page.getByText('0 av 1 klara denna vecka')).toBeVisible();
        const dealRef = doc(env.authenticatedContext(user).firestore(), 'crm_deals', 'won');
        expect((await getDoc(dealRef)).data()).toMatchObject({ stage: 'won', quoteVersion: 1, quoteRevisionId: 'r1', valueSek: 1000 });
        await page.goto('/crm/deals/won');
        await expect(page.getByRole('link', { name: 'Öppna offert' })).toHaveAttribute('href', /version=1/);
        await page.getByRole('link', { name: 'Visa i planeringen' }).click();
        await expect(page.getByLabel('Planerad vecka')).toHaveValue('2027-W03');
        await button('Avbryt').click();
        await page.goto('/quotes');
        await button('Fler åtgärder').click();
        await page.getByRole('menuitem', { name: 'Ändra godkänd version' }).click();
        await page.getByLabel('Godkänd offertversion').selectOption('r2');
        await button('Bekräfta ändring').click();
        await expect(page.getByText('Godkänd v2')).toBeVisible();
        expect((await getDoc(dealRef)).data()).toMatchObject({ quoteVersion: 2, quoteRevisionId: 'r2', valueSek: 2000 });
        await page.getByRole('link', { name: 'Visa i planeringen' }).click();
        await expect(page.getByLabel('Planerad vecka')).toHaveValue('2027-W03');
        await expect(page.getByTestId('planner-assignee-option-erik@brixx.se')).toHaveAttribute('aria-pressed', 'true');
        await expect(button('v1 · PDF')).toBeVisible();
        await button('Visa offert (PDF)').click();
        await expect(page.locator('iframe')).toBeVisible();
        await page.keyboard.press('Escape');
        await button('Avbryt').click();
        await expect(page.getByRole('article')).toHaveCount(1);
        await page.goto('/quotes');
        await page.getByLabel('Status för Hamnen').selectOption('lost');
        await expect(page.getByLabel('Status för Hamnen')).toHaveValue('lost');
        await page.goto('/planner');
        await page.getByLabel('Gå till vecka').selectOption('2027-W03');
        await page.getByRole('article').dragTo(page.locator('[data-column="2027-W04"]'));
        await expect(page.locator('[data-column="2027-W04"] article')).toContainText('Granska bokningen');
        await button('Ångra').click();
        await expect(page.locator('[data-column="2027-W03"] article')).toContainText('Granska bokningen');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole('button', { name: /Kräver granskning/ }).click();
        await button('Granska').click();
        await expect(page.getByLabel('Planerad vecka')).toHaveValue('2027-W03');
        await page.screenshot({ path: testInfo.outputPath('mobile.png') });
        await button('Behåll bokning').click();
        await button('Spara').click();
        await expect(page.getByText('Inga bokningar behöver granskas.')).toBeVisible();
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.getByLabel('Gå till vecka').selectOption('2027-W03');
        await page.getByRole('article').getByRole('button', { name: /Kund 1 – Hamnen/ }).click();
        await page.screenshot({ path: testInfo.outputPath('project.png') });
        await page.getByLabel('Projektstatus').selectOption('invoice');
        await page.getByLabel('Ny uppgift').fill('Kontrollera infästningar');
        await button('Spara').click();
        await expect(page.getByText(/• Kontrollera infästningar/)).toBeVisible();
        await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('warning.png') });
        await button('Gå tillbaka').click();
        await expect(page.getByLabel('Ny uppgift')).toHaveValue('Kontrollera infästningar');
        await button('Spara').click();
        await button('Fortsätt ändå').click();
        await expect(page.getByText('1 av 1 klara denna vecka')).toBeVisible();
        await expect(page.getByRole('article')).toContainText('Klart för fakturering');
        await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('week.png') });
        await env.withSecurityRulesDisabled(async ctx => {
            const db = ctx.firestore();
            const legacy = doc(db, 'users', user, 'quotes', 'legacy');
            await setDoc(legacy, {
                ownerUid: user, status: 'won', quoteNumber: 'BRIXX-102', reference: 'Tidigare',
                originType: 'internal', latestVersion: 1, latestRevisionId: 'old', updatedAtMs: 2
            });
            await setDoc(doc(legacy, 'revisions', 'old'), {
                version: 1, quoteId: 'legacy', savedAtMs: Date.now(), state: { customerInfo: { company: 'Tidigare kund' } }
            });
            await setDoc(doc(db, 'users', user, 'quotes', 'retail'), {
                ownerUid: user, status: 'won', originType: 'retailer', acceptedRevision: { version: 1, revisionId: 'r' }
            });
        });
        await page.goto('/quotes');
        await page.getByRole('link', { name: 'Visa i planeringen' }).click();
        await page.getByLabel('Godkänd offertversion').selectOption('old');
        await button('Bekräfta version').click();
        await expect(page.getByLabel('Projektnamn')).toHaveValue('Tidigare kund');
        await button('Avbryt').click();
        await page.getByRole('button', { name: /Vunna offerter.*0/ }).click();
        await expect(page.getByText('Inga vunna offerter väntar på planering.')).toBeVisible();
    } finally {
        await env.cleanup();
    }
});

test('plans, reorders, assigns and undoes changes across board views', async ({ context, page, baseURL }, testInfo) => {
    test.skip(!host, 'Requires the local Firestore emulator');
    const port = Number(host.split(':').pop());
    const env = await initializeTestEnvironment({
        projectId: 'demo-quote-planning',
        firestore: { host: '127.0.0.1', port, rules: await readFile('firestore.rules', 'utf8') }
    });
    try {
        await env.clearFirestore();
        await env.withSecurityRulesDisabled(async ctx => {
            const db = ctx.firestore();
            await setDoc(doc(db, 'user_roles', user), { role: 'admin' });
            await setDoc(doc(db,'planner_projects','legacy'), {
                title: 'Grand Hotel', week: '2027-W03', done: false, contractor: 'Stabil',
                assignees: ['erik@brixx.se','johan@brixx.se'], createdAt: 10
            });
        });
        await routeToEmulator(context,page,port,baseURL);
        const button = name => page.getByRole('button', { name, exact: true });
        const group = page.getByLabel('Gruppera efter');
        const col = value => page.locator('[data-column="' + value + '"]');
        const hotel = page.locator('[data-card="legacy"]');
        const dialog = page.getByRole('dialog');
        await page.goto('/planner');
        await page.getByLabel('Gå till vecka').selectOption('2027-W03');
        await expect(hotel).toContainText('Erik +1');
        await hotel.getByText('Grand Hotel', { exact:true }).click();
        await dialog.getByLabel('Projekttyp').selectOption('Montage');
        await dialog.getByLabel('Datum (valfritt)').fill('2027-01-19');
        await dialog.getByLabel('Bokningsstatus').selectOption('confirmed');
        await dialog.getByLabel('Ort', { exact:true }).fill('Göteborg');
        await dialog.getByLabel('Produkt eller uppdrag').fill('ClickitUp · 12 sektioner');
        await dialog.getByRole('checkbox', {name:'Mått verifierade'}).check();
        await dialog.getByLabel('Ny uppgift').fill('Ring kunden');
        await button('Spara').click();
        await expect(hotel).toContainText('1/6');
        await hotel.getByRole('button', { name: 'Klar för fakturering' }).click();
        await button('Gå tillbaka').click();
        await expect(hotel).toContainText('Planerad');
        await hotel.getByText('Grand Hotel', { exact:true }).click();
        await dialog.getByLabel('Planerad vecka').fill('2027-W04');
        await expect(dialog.getByText(/Datumet 2027-01-19 togs bort/)).toBeVisible();
        await button('Avbryt').click();
        await page.reload();
        await page.getByLabel('Gå till vecka').selectOption('2027-W03');
        await hotel.dragTo(col('2027-W04'));
        await expect(col('2027-W04')).toContainText('Preliminär');
        await expect(hotel).not.toContainText('2027-01-19');
        await button('Ångra').click();
        await expect(col('2027-W03')).toContainText('Bekräftad');
        await expect(hotel).toContainText('2027-01-19');
        await group.selectOption('responsible');
        await hotel.dragTo(col('info@brixx.se'));
        await expect(col('info@brixx.se')).toContainText('Info +1');
        await expect(hotel).toContainText('Bekräftad');
        await group.selectOption('contractor');
        await hotel.dragTo(col('Tavi'));
        await expect(col('Tavi')).toContainText('Preliminär');
        await group.selectOption('status');
        await hotel.dragTo(col('waiting'));
        await expect(col('waiting')).toContainText('Grand Hotel');
        await hotel.dragTo(col('active'));
        await expect(col('active')).toContainText('Grand Hotel');
        await hotel.hover();
        await page.mouse.wheel((await col('waiting').boundingBox()).width * 3, 0);
        await expect(col('invoiced')).toBeInViewport({ratio:0.6});
        await expect(hotel).toBeInViewport();
        await hotel.dragTo(col('invoiced'));
        await button('Fortsätt ändå').click();
        await expect(col('invoiced')).toContainText('Grand Hotel');
        await hotel.dragTo(col('closed'));
        await expect(col('closed')).toContainText('Grand Hotel');
        await col('invoiced').getByRole('button', { name: 'Nytt projekt i Fakturerat' }).click();
        await dialog.getByLabel('Projektnamn').fill('Kontroll av status');
        await button('Skapa projekt').click();
        await expect(button('Fortsätt ändå')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog.getByLabel('Projektnamn')).toHaveValue('Kontroll av status');
        await button('Avbryt').click();
        await hotel.getByText('Grand Hotel', { exact:true }).click();
        await dialog.getByLabel('Projektstatus').selectOption('waiting');
        await button('Spara').click();
        await expect(col('waiting')).toContainText('Grand Hotel');
        await group.selectOption('projectType');
        await expect(col('Montage')).toContainText('Grand Hotel');
        await group.selectOption('week');
        await button('Nytt projekt').click();
        await dialog.getByLabel('Projektnamn').fill('Café Linné');
        await dialog.getByLabel('Projekttyp').selectOption('Leverans');
        await dialog.getByLabel('Planerad vecka').fill('2027-W03');
        await button('Skapa projekt').click();
        await expect(dialog).toHaveCount(0);
        const cafe = page.getByRole('article').filter({ hasText:'Café Linné' });
        await hotel.dragTo(cafe, {targetPosition:{x:50,y:15}});
        await expect(col('2027-W03').getByRole('article').first()).toContainText('Grand Hotel');
        await page.reload();
        await page.getByLabel('Gå till vecka').selectOption('2027-W03');
        await expect(col('2027-W03').getByRole('article').first()).toContainText('Grand Hotel');
        await expect(hotel).toContainText('Väntar på material');
        await page.screenshot({path:testInfo.outputPath('board.png')});
        await button('Filter').click();
        await page.getByLabel('Projekttyp').selectOption('Leverans');
        await expect(hotel).toHaveCount(0);
        await expect(cafe).toBeVisible();
        await button('Rensa').click();
        await button('Filter').click();
        await page.setViewportSize({width:390,height:844});
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
        await page.getByLabel('Sök projekt').fill('Grand Hotel');
        await expect(hotel).toBeInViewport({ratio:0.6});
        await expect(page.getByLabel('Sök projekt')).toBeFocused();
        await page.screenshot({animations:'disabled',path:testInfo.outputPath('search.png')});
        await button('Rensa').click();
        await button('Flytta ned Grand Hotel').click();
        await expect(col('2027-W03').getByRole('article').first()).toContainText('Café Linné');
        await hotel.getByText('Grand Hotel', { exact:true }).click();
        await expect(dialog.getByRole('combobox', {name:'Ansvarig'})).toHaveValue('info@brixx.se');
        await dialog.getByLabel('Planerad vecka').fill('');
        await button('Spara').click();
        await expect(col('')).toContainText('Ej bokad');
        await expect(col('')).toContainText('Grand Hotel');
    } finally {
        await env.cleanup();
    }
});
