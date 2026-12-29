import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import {
    buildSwedishPriceListHtml,
    DEFAULT_EXCHANGE_RATE
} from './bahamaPricelistSvBuilder.mjs';

function parseCliArgs(argv) {
    const args = {
        rate: DEFAULT_EXCHANGE_RATE,
        input: 'docs/price-lists/bahama-2027.json',
        out: 'docs/price-lists/BaHaMa-Prislista-2027-SE.pdf'
    };

    for (const raw of argv) {
        if (raw.startsWith('--rate=')) {
            const parsed = Number.parseFloat(raw.slice('--rate='.length).replace(',', '.'));
            if (!Number.isFinite(parsed) || parsed <= 0) {
                throw new Error(`Ogiltig växelkurs: ${raw}`);
            }
            args.rate = parsed;
        } else if (raw.startsWith('--input=')) {
            args.input = raw.slice('--input='.length);
        } else if (raw.startsWith('--out=')) {
            args.out = raw.slice('--out='.length);
        }
    }

    return args;
}

async function launchBrowser() {
    const candidates = [
        { channel: 'chrome' },
        { channel: 'msedge' },
        {}
    ];
    let lastError = null;
    for (const launchOpts of candidates) {
        try {
            return await chromium.launch(launchOpts);
        } catch (error) {
            lastError = error;
        }
    }
    throw lastError || new Error('Kunde inte starta webbläsare för PDF-generering.');
}

async function main() {
    const args = parseCliArgs(process.argv.slice(2));
    const rootDir = process.cwd();
    const inputPath = path.resolve(rootDir, args.input);
    const outPath = path.resolve(rootDir, args.out);

    const priceListData = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
    const html = buildSwedishPriceListHtml(priceListData, {
        rate: args.rate,
        rootDir
    });

    fs.mkdirSync(path.dirname(outPath), { recursive: true });

    const browser = await launchBrowser();
    try {
        const page = await browser.newPage({
            viewport: { width: 1200, height: 1697 }
        });
        await page.setContent(html, { waitUntil: 'load' });
        await page.emulateMedia({ media: 'print' });

        const layoutResult = await page.evaluate(() => window.__paginatePriceList());
        if (layoutResult.overflows.length > 0) {
            throw new Error(
                `Layout-overflow upptäckt på sidor: ${JSON.stringify(layoutResult.overflows)}`
            );
        }

        await page.pdf({
            path: outPath,
            format: 'A4',
            printBackground: true,
            preferCSSPageSize: true,
            margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }
        });

        console.log(JSON.stringify({
            output: outPath,
            totalPages: layoutResult.totalPages,
            tocPageMap: layoutResult.tocPageMap
        }, null, 2));
    } finally {
        await browser.close();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
