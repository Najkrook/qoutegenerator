import React, { type ChangeEvent } from 'react';
import { useQuote } from '../../store/QuoteContext';
import { applyVat } from '../../utils/vatHelper';
import {
    getExportLabels,
    translateQuoteTotalsRowModel
} from '../../services/exportLocalization';
import type { PreparedQuote } from '../../services/quotePreparation';

interface FinalSummaryTableProps {
    isMixedOffer?: boolean;
    preparedQuote: PreparedQuote;
}

export function FinalSummaryTable({ isMixedOffer = false, preparedQuote }: FinalSummaryTableProps) {
    const { state, dispatch } = useQuote();
    const totals = preparedQuote.commercial.productRows;
    const {
        grossTotalSek,
        totalDiscountSek,
        finalTotalSek,
        globalDiscountAmt,
        globalDiscountPct,
        includesVat,
        vatAmountSek,
        totalWithVatSek
    } = preparedQuote.commercial.productTotals;
    const exportLanguage = preparedQuote.presentation.exportLanguage;
    const labels = getExportLabels(exportLanguage);
    const summaryLabels = exportLanguage === 'en'
        ? labels
        : {
            ...labels,
            yourPrice: 'Ert pris',
            recommendedPrice: 'Rek utpris',
            discountPct: 'Rabatt %',
            globalDiscount: 'Övergripande offertrabatt',
            totalDiscount: 'Total rabatt',
            totalExVat: 'Totalt exkl. moms'
        };
    const totalsVatLabel = exportLanguage === 'en' ? summaryLabels.inclVat : 'inkl. moms';

    if (totals.length === 0) {
        return null;
    }

    const canHideDiscountReferences = preparedQuote.visibility.discountReferenceEligibility === 'eligible-zero';
    const hideZeroDiscount = preparedQuote.visibility.discountReferences === 'hidden-zero';
    const priceLabel = hideZeroDiscount ? summaryLabels.recommendedPrice : summaryLabels.yourPrice;
    const rowVat = includesVat ? ` (${summaryLabels.inclVat})` : '';
    const totalVat = includesVat ? ` (${totalsVatLabel})` : '';
    const lineTotalLabel = exportLanguage === 'en' ? 'Line total' : 'Radsumma';
    const discountSek = Math.round(applyVat(totalDiscountSek, includesVat));

    const formatSek = (value: number): string => Math.round(value).toLocaleString('sv-SE');

    return (
        <div className="space-y-6">
            {isMixedOffer ? (
                <h4 className="m-0 text-base font-bold text-text-primary">{summaryLabels.productsHeading}</h4>
            ) : null}
            <div className={`flex flex-wrap ${canHideDiscountReferences ? 'justify-between' : 'justify-end'} items-center gap-3`}>
                {canHideDiscountReferences && (
                    <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer">
                        <input
                            type="checkbox"
                            checked={state.hideZeroDiscountReferencesInPdf === true}
                            onChange={(event: ChangeEvent<HTMLInputElement>) => dispatch({
                                type: 'SET_HIDE_ZERO_DISCOUNT_REFERENCES_IN_PDF',
                                payload: event.target.checked
                            })}
                            className="w-4 h-4 accent-primary"
                        />
                        Dölj rabattreferenser i PDF när rabatten är 0%
                    </label>
                )}
                <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={includesVat}
                        onChange={(event: ChangeEvent<HTMLInputElement>) => dispatch({
                            type: 'SET_INCLUDES_VAT',
                            payload: event.target.checked
                        })}
                        className="w-5 h-5 accent-primary cursor-pointer border-panel-border bg-black/20 rounded"
                    />
                    <span className="text-sm font-medium text-text-primary">Visa priser inklusive 25% moms</span>
                </label>
            </div>

            <div className="@container bg-panel-bg border border-panel-border rounded-lg shadow-inner w-full">
                <table className="w-full text-left border-collapse tabular-nums @max-[37rem]:quote-cards">
                    <thead>
                        <tr className="border-b border-panel-border bg-surface text-[10px] uppercase font-bold text-text-secondary tracking-wider [&>th]:p-3">
                            <th>{summaryLabels.model}</th>
                            <th>{summaryLabels.size}</th>
                            <th className="text-right">{priceLabel}{rowVat}</th>
                            <th className="text-center">{summaryLabels.quantity}</th>
                            {!hideZeroDiscount && (
                                <>
                                    <th className="text-right">{summaryLabels.recommendedPrice}{rowVat}</th>
                                    <th className="text-right whitespace-nowrap">{summaryLabels.discountPct}</th>
                                </>
                            )}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-panel-border/50">
                        {totals.map((row, index) => {
                            const isReq = row.priceUponRequest === true;
                            return (
                                <tr
                                    key={`${row.model}-${index}`}
                                    className={`${row.isAddon ? 'text-text-secondary italic bg-black/5' : 'font-medium'} ${row.isCustom ? 'italic text-secondary/80' : ''}`}
                                >
                                    <td className={`p-3 text-sm wrap-anywhere ${row.isAddon ? 'pl-8' : ''}`}>{translateQuoteTotalsRowModel(row, exportLanguage)}</td>
                                    <td data-label={summaryLabels.size} className="p-3 text-sm text-text-secondary wrap-anywhere">{row.size || '–'}</td>
                                    <td data-label={lineTotalLabel + rowVat} className="order-last col-span-full p-3 text-sm text-right text-action-soft-text font-bold">
                                        {isReq ? summaryLabels.priceUponRequest : `${formatSek(applyVat(hideZeroDiscount ? row.gross : row.net, includesVat))} SEK`}
                                    </td>
                                    <td data-label={summaryLabels.quantity} className="p-3 text-sm text-center">{row.qty}</td>
                                    {!hideZeroDiscount && (
                                        <>
                                            <td data-label={summaryLabels.recommendedPrice + rowVat} className="p-3 text-sm text-right text-text-secondary">
                                                {isReq ? summaryLabels.priceUponRequest : `${formatSek(applyVat(row.gross, includesVat))} SEK`}
                                            </td>
                                            <td data-label={summaryLabels.discountPct} className={`p-3 text-sm text-right ${row.discountPct ? 'text-danger-text' : 'text-text-muted'}`}>
                                                {isReq ? '-' : `${-row.discountPct}%`}
                                            </td>
                                        </>
                                    )}
                                </tr>
                            );
                        })}

                        {globalDiscountAmt > 0 && (
                            <tr className="bg-black/10 italic text-text-secondary">
                                <td colSpan={2} className="p-3 text-sm">{summaryLabels.globalDiscount} ({globalDiscountPct}%)</td>
                                <td className="p-3 text-sm text-right text-danger font-bold whitespace-nowrap">-{formatSek(applyVat(globalDiscountAmt, includesVat))} SEK</td>
                                <td colSpan={hideZeroDiscount ? 1 : 3}></td>
                            </tr>
                        )}
                    </tbody>
                </table>
                <dl className="quote-totals">
                    {!hideZeroDiscount && (
                        <>
                            <div>
                                <dt>{summaryLabels.gross}{totalVat}:</dt>
                                <dd>{formatSek(applyVat(grossTotalSek, includesVat))} SEK</dd>
                            </div>
                            <div>
                                <dt>{summaryLabels.totalDiscount}{totalVat}:</dt>
                                <dd className={discountSek ? 'text-danger-text' : ''}>{formatSek(-discountSek || 0)} SEK</dd>
                            </div>
                        </>
                    )}
                    <div>
                        <dt>{isMixedOffer ? summaryLabels.productTotalExVat : summaryLabels.totalExVat}</dt>
                        <dd>{formatSek(finalTotalSek)} SEK</dd>
                    </div>
                    {includesVat && (
                        <>
                            <div><dt>{summaryLabels.vat25}</dt><dd>{formatSek(vatAmountSek)} SEK</dd></div>
                            <div><dt>{summaryLabels.totalAmountDue}{totalVat}</dt><dd>{formatSek(totalWithVatSek)} SEK</dd></div>
                        </>
                    )}
                </dl>
            </div>
            {totals.some((row) => row.priceUponRequest === true) && (
                <p className="text-xs text-text-secondary italic text-right px-1">
                    {summaryLabels.totalsExcludePriceUponRequest}
                </p>
            )}
        </div>
    );
}
