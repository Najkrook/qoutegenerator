import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { quoteRepository } from '../../services/quoteRepositoryClient';
import { compareProducts, priceChange, savedAmounts, type ProductChange } from '../../services/quoteRevisionComparison';
import type { HistoryQuoteRow, QuoteRevision } from '../../types/contracts';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

const number = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const money = (value: number | null) => value === null ? '–' : number.format(value) + ' kr';

function Values({ label, left, right }: { label: string; left: string; right: string }) {
    return <div className="grid grid-cols-3 gap-2 py-1 tabular-nums [overflow-wrap:anywhere]">
        <span className="text-text-muted">{label}</span>
        <span className="text-right">{left}</span>
        <span className="text-right font-medium">{right}</span>
    </div>;
}

function ProductRow({ before, after }: ProductChange) {
    const row = after ?? before!;
    const status = !before ? 'Tillagd' : !after ? 'Borttagen' : 'Ändrad';
    const tone = !before ? 'bg-success-bg text-success-text' : !after ? 'bg-danger-bg text-danger-text' : 'bg-info-bg text-info-text';
    const price = (product: typeof before, field: 'net' | 'unitPrice') =>
        !product ? '–' : product.priceUponRequest ? 'På förfrågan' : money(product[field]);
    return <li className="border-t border-border py-3">
        <div className="mb-1 flex items-start justify-between gap-2">
            <span className="font-semibold [overflow-wrap:anywhere]">{[row.line, row.model, row.size].filter(Boolean).join(' · ')}</span>
            <span className={'rounded px-2 py-1 text-xs font-medium ' + tone}>{status}</span>
        </div>
        <Values label="Antal" left={before ? number.format(before.qty) : '–'} right={after ? number.format(after.qty) : '–'} />
        <Values label="À-pris" left={price(before, 'unitPrice')} right={price(after, 'unitPrice')} />
        <Values label="Rabatt" left={before ? number.format(before.discountPct) + ' %' : '–'} right={after ? number.format(after.discountPct) + ' %' : '–'} />
        <Values label="Radbelopp" left={price(before, 'net')} right={price(after, 'net')} />
    </li>;
}

function Comparison({ revisions }: { revisions: QuoteRevision[] }) {
    const [from, setFrom] = useState(revisions[1]);
    const [to, setTo] = useState(revisions[0]);
    const left = savedAmounts(from);
    const right = savedAmounts(to);
    const change = priceChange(left.total, right.total);
    const a = from.commercialSnapshot;
    const b = to.commercialSnapshot;
    const products = a && b ? compareProducts(a.productRows, b.productRows) : null;

    function selector(label: string, selected: QuoteRevision, other: QuoteRevision, update: (r: QuoteRevision) => void, swap: (r: QuoteRevision) => void) {
        return <label className="min-w-0 font-medium">{label}
            <select className="mt-1 block w-full rounded-control border border-border bg-input p-2" value={selected.revisionId}
                onChange={event => {
                    const next = revisions[event.target.selectedIndex];
                    if (next === other) swap(selected);
                    update(next);
                }}>
                {revisions.map(r => <option key={r.revisionId} value={r.revisionId}>
                    v{r.version} · {new Date(r.savedAtMs).toLocaleDateString('sv-SE')}
                </option>)}
            </select>
        </label>;
    }

    return <>
        <div className="grid grid-cols-2 gap-3">
            {selector('Från version', from, to, setFrom, setTo)}
            {selector('Till version', to, from, setTo, setFrom)}
        </div>
        <div className="my-4 rounded-control border border-border bg-surface p-3" aria-live="polite">
            <p className="m-0 text-xs text-text-muted">Prisskillnad exkl. moms · v{from.version} → v{to.version}</p>
            <p className="mb-3 mt-1 text-xl font-semibold tabular-nums">{change
                ? signed.format(change.difference) + ' kr' + (change.percent === null ? '' : ' (' + signed.format(change.percent) + ' %)')
                : 'Belopp saknas'}</p>
            <Values label="Version" left={'v' + from.version} right={'v' + to.version} />
            <Values label="Total rabatt" left={money(left.discount)} right={money(right.discount)} />
            {a && b && a.productTotals.globalDiscountPct !== b.productTotals.globalDiscountPct &&
                <Values label="Offertrabatt" left={number.format(a.productTotals.globalDiscountPct) + ' %'} right={number.format(b.productTotals.globalDiscountPct) + ' %'} />}
            <Values label="Totalt exkl. moms" left={money(left.total)} right={money(right.total)} />
        </div>
        <h3 className="mb-2 text-base font-semibold">Ändrade offertrader</h3>
        {!products ? <p className="text-text-muted">Minst en version saknar sparade produktrader. Endast sparade belopp kan jämföras.</p>
            : !products.length ? <p className="text-text-muted">Inga ändringar i produktraderna.</p>
                : <>
                    <Values label="Version" left={'v' + from.version} right={'v' + to.version} />
                    <ul className="m-0 list-none p-0">{products.map((product, index) => <ProductRow key={index} {...product} />)}</ul>
                </>}
    </>;
}

export function QuoteRevisionComparison({ quote, recent, onClose }: {
    quote: HistoryQuoteRow; recent: QuoteRevision[]; onClose: () => void;
}) {
    const [revisions, setRevisions] = useState(recent.length >= quote.latestVersion ? recent : null);
    const [failed, setFailed] = useState(false);
    const { ownerUid, quoteId } = quote;
    useEffect(() => {
        if (revisions || failed || !ownerUid) return;
        let active = true;
        void quoteRepository.getQuoteRevisions({ userId: ownerUid, quoteId, limit: 0 })
            .then(rows => { if (active) setRevisions(rows); })
            .catch(() => { if (active) setFailed(true); });
        return () => { active = false; };
    }, [revisions, failed, ownerUid, quoteId]);

    return createPortal(<Modal title="Jämför versioner" onClose={onClose}
        description={[quote.quoteNumber, quote.reference || quote.company].filter(Boolean).join(' · ')}>
        <div className="p-4 text-sm text-text sm:p-6">
            {failed || !ownerUid ? <div role="alert">Kunde inte läsa versionerna. <Button onClick={() => setFailed(false)}>Försök igen</Button></div>
                : !revisions ? <p role="status">Läser versioner…</p>
                    : revisions.length < 2 ? <p>Det behövs två sparade versioner för att jämföra.</p>
                        : <Comparison revisions={revisions} />}
        </div>
    </Modal>, document.body);
}
