import React from 'react';
import { formatContractingHeading, formatContractingUnit, getExportLabels } from '../../services/exportLocalization';
import type { PreparedQuoteContractingWork } from '../../services/quotePreparation';
import type { QuoteExportLanguage } from '../../types/contracts';

interface ContractingWorkSummaryTableProps {
    className?: string;
    contractingWork: PreparedQuoteContractingWork;
    exportLanguage: QuoteExportLanguage;
}

function formatSek(value: number): string {
    return Math.round(value).toLocaleString('sv-SE');
}

export function ContractingWorkSummaryTable({
    className = '',
    contractingWork,
    exportLanguage
}: ContractingWorkSummaryTableProps) {
    if (contractingWork.rows.length === 0) {
        return null;
    }

    const labels = getExportLabels(exportLanguage);
    const title = formatContractingHeading(exportLanguage, contractingWork.projectName, contractingWork.providerName);

    return (
        <section className={`min-w-0 max-w-full wrap-anywhere rounded-lg border border-panel-border bg-panel-bg shadow-inner ${className}`.trim()}>
            <h4 className="m-0 rounded-t-lg border-b border-panel-border bg-surface px-4 py-4 text-base font-bold text-text-primary">
                {title}
            </h4>
            <div className="@container">
                <table className="w-full border-collapse text-left @max-[40rem]:quote-cards">
                    <thead>
                        <tr className="bg-surface text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                            <th className="border-b border-panel-border p-4">{labels.contractingWorkPackage}</th>
                            <th className="border-b border-panel-border p-4">{labels.contractingScope}</th>
                            <th className="border-b border-panel-border p-4 text-center">{labels.contractingUnit}</th>
                            <th className="border-b border-panel-border bg-success-bg p-4 text-right text-success-text">
                                {labels.contractingPriceExVat.split('\n').map((line, index) => (
                                    <React.Fragment key={line}>
                                        {index > 0 ? <br /> : null}
                                        {line}
                                    </React.Fragment>
                                ))}
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-panel-border/50">
                        {contractingWork.rows.map((row) => (
                            <tr key={row.id} className="align-top">
                                <td className="p-4 text-sm font-bold text-text-primary">{row.workPackage}</td>
                                <td data-label={labels.contractingScope} className="col-span-full whitespace-pre-wrap p-4 text-sm leading-6 text-text-secondary">{row.scope}</td>
                                <td data-label={labels.contractingUnit} className="whitespace-pre-wrap p-4 text-center text-sm text-text-secondary">
                                    {formatContractingUnit(row, exportLanguage)}
                                </td>
                                <td data-label={labels.contractingPriceExVat} className="whitespace-nowrap p-4 text-right text-sm font-bold text-text-primary">
                                    {formatSek(row.priceExVatSek)} SEK
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="border-t-2 border-panel-border bg-action-soft text-action-soft-text">
                            <td colSpan={3} className="p-4 text-sm font-bold">{labels.contractingBaseValue}</td>
                            <td className="p-4 text-right text-base font-black">{formatSek(contractingWork.baseTotalSek)} SEK</td>
                        </tr>
                        {contractingWork.ataEnabled ? (
                            <>
                                <tr className="bg-black/10 text-text-secondary">
                                    <td colSpan={3} className="px-4 py-3 text-right text-sm">
                                        {labels.contractingAtaAllowance} (±{contractingWork.ataPercent}%)
                                    </td>
                                    <td className="px-4 py-3 text-right text-sm font-semibold">{formatSek(contractingWork.allowanceSek)} SEK</td>
                                </tr>
                                <tr className="bg-black/10 text-text-secondary">
                                    <td colSpan={3} className="px-4 py-3 text-right text-sm">
                                        {labels.contractingLowerIndicative} (-{contractingWork.ataPercent}%)
                                    </td>
                                    <td className="px-4 py-3 text-right text-sm font-semibold">{formatSek(contractingWork.lowerIndicativeSek)} SEK</td>
                                </tr>
                                <tr className="bg-white/10 text-text-primary">
                                    <td colSpan={3} className="p-4 text-right text-sm font-bold">
                                        {labels.contractingUpperIndicative} (+{contractingWork.ataPercent}%)
                                    </td>
                                    <td className="p-4 text-right text-base font-black">{formatSek(contractingWork.upperIndicativeSek)} SEK</td>
                                </tr>
                            </>
                        ) : null}
                    </tfoot>
                </table>
            </div>
        </section>
    );
}
