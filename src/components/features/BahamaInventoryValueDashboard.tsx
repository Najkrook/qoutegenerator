import React, { useEffect, useMemo, useState } from 'react';
import { IconPencil, IconRotateClockwise } from '@tabler/icons-react';
import { useAuth } from '../../store/AuthContext';
import {
    calculateBahamaInventoryValue,
    DEFAULT_BAHAMA_EXCHANGE_RATE,
    sanitizeExchangeRate,
    type BahamaCatalogModelKey,
    type BahamaParasolValuationRow
} from '../../services/bahamaInventoryValue';
import { normalizeManualValueSek } from '../../views/inventoryData';
import { marginSettingsService, normalizeQuoteMarginSettings } from '../../services/marginSettingsService';
import type { BahamaInventoryStatus, InventoryData, QuoteMarginSettings } from '../../types/contracts';

interface BahamaInventoryValueDashboardProps {
    inventoryData: InventoryData;
    cloudInventoryData: InventoryData;
    defaultExchangeRate?: number;
    selectedItemQrId?: string | null;
    onSelectItem?: (qrId: string) => void;
    onUpdateManualValue?: (qrId: string, manualValueSek: number | null) => void;
}

const STATUS_LABELS: Record<BahamaInventoryStatus, string> = {
    available: 'Tillgänglig',
    reserved: 'Reserverad',
    'needs-review': 'Kontroll',
    used: 'Begagnad',
    sold: 'Såld'
};

function formatSek(value: number): string {
    return `${Math.round(value).toLocaleString('sv-SE')} kr`;
}

function formatEur(value: number): string {
    return `${Math.round(value).toLocaleString('sv-SE')} €`;
}

function formatMarginPct(value: number): string {
    return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1).replace('.', ',')}%`;
}

function formatDeltaSek(value: number): string {
    const rounded = Math.round(value);
    const sign = rounded > 0 ? '+' : '−';
    return `${sign}${Math.abs(rounded).toLocaleString('sv-SE')} kr`;
}

function formatInitialRateInput(rate: number): string {
    return String(rate).replace('.', ',');
}

function getRowAdjustmentTags(row: BahamaParasolValuationRow): string[] {
    const tags: string[] = [];
    if (row.missingTextile && row.textileDeductionEur > 0) {
        tags.push(`−Duk (${formatEur(row.textileDeductionEur)})`);
    }
    if (row.heatingLabel && row.heatingEur > 0) {
        tags.push(`+${row.heatingLabel}`);
    }
    if (row.lightingLabel && row.lightingEur > 0) {
        tags.push(`+${row.lightingLabel}`);
    }
    if (row.frameLabel && row.frameEur > 0) {
        tags.push(`+${row.frameLabel}`);
    }
    return tags;
}

export function BahamaInventoryValueDashboard({
    inventoryData,
    cloudInventoryData,
    defaultExchangeRate = DEFAULT_BAHAMA_EXCHANGE_RATE,
    selectedItemQrId = null,
    onSelectItem,
    onUpdateManualValue
}: BahamaInventoryValueDashboardProps) {
    const { canViewEverything } = useAuth();
    const initialRate = sanitizeExchangeRate(defaultExchangeRate, DEFAULT_BAHAMA_EXCHANGE_RATE);
    const [marginSettings, setMarginSettings] = useState<QuoteMarginSettings>(() => normalizeQuoteMarginSettings(null));
    const [rateInput, setRateInput] = useState<string>(() => formatInitialRateInput(initialRate));
    const [showDetails, setShowDetails] = useState(false);
    const [editingValueQrId, setEditingValueQrId] = useState<string | null>(null);
    const [editingValueText, setEditingValueText] = useState('');

    useEffect(() => {
        if (!canViewEverything) {
            return undefined;
        }

        let cancelled = false;

        void marginSettingsService.getQuoteMarginSettings()
            .then((nextSettings) => {
                if (!cancelled) {
                    setMarginSettings(nextSettings);
                }
            })
            .catch((error) => {
                console.error('Failed to load BaHaMa margin settings:', error);
                if (!cancelled) {
                    setMarginSettings(normalizeQuoteMarginSettings(null));
                }
            });

        return () => {
            cancelled = true;
        };
    }, [canViewEverything]);

    const bahamaMarginPct = marginSettings.marginsByLine.BaHaMa;
    const activeExchangeRate = sanitizeExchangeRate(rateInput, initialRate);

    const currentValuation = useMemo(
        () => calculateBahamaInventoryValue(inventoryData.bahamaV2, {
            marginPct: bahamaMarginPct,
            exchangeRate: activeExchangeRate
        }),
        [activeExchangeRate, bahamaMarginPct, inventoryData.bahamaV2]
    );

    const savedValuation = useMemo(
        () => calculateBahamaInventoryValue(cloudInventoryData.bahamaV2, {
            marginPct: bahamaMarginPct,
            exchangeRate: activeExchangeRate
        }),
        [activeExchangeRate, bahamaMarginPct, cloudInventoryData.bahamaV2]
    );

    if (!canViewEverything) {
        return null;
    }

    const activeCostDelta = Math.round(currentValuation.active.total.costSek - savedValuation.active.total.costSek);
    const usedCostDelta = Math.round(currentValuation.used.total.costSek - savedValuation.used.total.costSek);
    const marginLabel = formatMarginPct(currentValuation.marginPct);
    const detailRows = [...currentValuation.active.rows, ...currentValuation.used.rows];
    const totalManualValueCount = currentValuation.active.manualValueCount + currentValuation.used.manualValueCount;

    const startEditingRowValue = (row: BahamaParasolValuationRow) => {
        setEditingValueQrId(row.qrId);
        setEditingValueText(
            row.manualValueSek !== null
                ? String(row.manualValueSek)
                : row.priced
                    ? String(Math.round(row.costSek))
                    : ''
        );
    };

    const commitEditingRowValue = (qrId: string) => {
        if (!onUpdateManualValue) {
            setEditingValueQrId(null);
            return;
        }
        const trimmed = editingValueText.trim();
        if (!trimmed) {
            onUpdateManualValue(qrId, null);
        } else {
            const parsed = normalizeManualValueSek(trimmed);
            if (parsed !== undefined) {
                onUpdateManualValue(qrId, parsed);
            }
        }
        setEditingValueQrId(null);
    };

    const modelBreakdown: Array<{ key: BahamaCatalogModelKey; label: string; accentClass: string }> = [
        { key: 'Jumbrella', label: 'Jumbrella', accentClass: 'bg-amber-300' },
        { key: 'Pure', label: 'Pure', accentClass: 'bg-emerald-400' },
        { key: 'Jumbrella XL', label: 'Jumbrella XL', accentClass: 'bg-sky-400' },
        { key: 'One', label: 'One', accentClass: 'bg-violet-400' }
    ];

    return (
        <section
            aria-label="BaHaMa lagervärde"
            className="mb-5 grid gap-3 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,1fr)]"
        >
            <div className="rounded-xl border border-[#e8e1d4]/20 bg-[#10161b] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e8e1d4]">
                        BaHaMa lagervärde · Parasoller
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#172027] px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                            <span>EUR-kurs</span>
                            <input
                                type="text"
                                inputMode="decimal"
                                aria-label="EUR-kurs i SEK"
                                value={rateInput}
                                onChange={(event) => setRateInput(event.target.value)}
                                className="w-12 rounded border border-white/15 bg-[#0f161b] px-1.5 py-0.5 text-right text-[11px] font-semibold tabular-nums text-slate-100 outline-none focus:border-[#e8e1d4]"
                            />
                            <span className="text-slate-400">kr</span>
                        </label>
                        <span className="inline-flex items-center rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                            Inköpsvärde (−{marginLabel} marginal)
                        </span>
                    </div>
                </div>

                <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="m-0 text-3xl font-bold tracking-tight tabular-nums text-slate-50 sm:text-4xl">
                        {formatSek(currentValuation.active.total.costSek)}
                    </p>
                    {activeCostDelta !== 0 ? (
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${activeCostDelta > 0 ? 'bg-emerald-400/15 text-emerald-300' : 'bg-rose-400/15 text-rose-300'}`}>
                            Osparat {formatDeltaSek(activeCostDelta)}
                        </span>
                    ) : null}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                    <span>
                        Rek. ut till kund:{' '}
                        <strong className="font-semibold tabular-nums text-slate-300">
                            {formatSek(currentValuation.active.total.retailSek)}
                        </strong>
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="tabular-nums">{currentValuation.active.total.qty} st parasoller</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="tabular-nums">{formatEur(currentValuation.active.total.retailEur)} listpris</span>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {modelBreakdown.map(({ key, label, accentClass }) => {
                        const bucket = currentValuation.active.byModel[key];
                        return (
                            <div key={key} className="rounded-lg border border-white/[0.07] bg-[#172027] px-3 py-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                                        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${accentClass}`} />
                                        {label}
                                    </span>
                                    <span className="text-xs font-semibold tabular-nums text-slate-400">{bucket.qty} st</span>
                                </div>
                                <p className="m-0 mt-1.5 text-base font-bold tabular-nums text-slate-50">
                                    {formatSek(bucket.costSek)}
                                </p>
                                <p className="m-0 mt-0.5 text-[11px] tabular-nums text-slate-500">
                                    Rek. ut {formatSek(bucket.retailSek)}
                                </p>
                            </div>
                        );
                    })}
                </div>

                {currentValuation.active.unpricedItems.length > 0 ? (
                    <p className="m-0 mt-3 text-xs text-amber-200">
                        {currentValuation.active.unpricedItems.length} st parasoller saknar katalogpris (
                        {currentValuation.active.unpricedItems.slice(0, 3).map((item) => item.id).join(', ')}
                        {currentValuation.active.unpricedItems.length > 3 ? ' m.fl.' : ''}) och ingår inte i summan.
                    </p>
                ) : null}

                {detailRows.length > 0 ? (
                    <div className="mt-3 border-t border-white/[0.08] pt-3">
                        <button
                            type="button"
                            onClick={() => setShowDetails((open) => !open)}
                            aria-expanded={showDetails}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 transition-colors hover:text-[#e8e1d4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4]"
                        >
                            <span>{showDetails ? '▾' : '▸'}</span>
                            {showDetails ? 'Dölj värdering per parasoll' : `Visa värdering per parasoll (${detailRows.length})`}
                        </button>

                        {showDetails ? (
                            <div className="mt-2.5 overflow-x-auto rounded-lg border border-white/[0.07] bg-[#141c22]">
                                <table className="w-full border-collapse text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-white/10 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                            <th className="px-3 py-2">Lager-ID</th>
                                            <th className="px-3 py-2">Modell &amp; storlek</th>
                                            <th className="px-3 py-2">Status</th>
                                            <th className="px-3 py-2">Justeringar</th>
                                            <th className="px-3 py-2 text-right">Inköpsvärde</th>
                                            <th className="px-3 py-2 text-right">Rek. ut</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {detailRows.map((row) => {
                                            const tags = getRowAdjustmentTags(row);
                                            const isSelected = Boolean(selectedItemQrId && row.qrId === selectedItemQrId);
                                            const isClickable = Boolean(onSelectItem && row.qrId);
                                            const isEditingValue = Boolean(onUpdateManualValue && editingValueQrId === row.qrId);
                                            return (
                                                <tr
                                                    key={row.qrId || row.id}
                                                    onClick={isClickable ? () => onSelectItem?.(row.qrId) : undefined}
                                                    className={`border-b border-white/[0.06] last:border-b-0 transition-colors ${
                                                        isClickable ? 'cursor-pointer hover:bg-white/[0.06]' : ''
                                                    } ${isSelected ? 'bg-[#26313a]' : ''}`}
                                                >
                                                    <td className="px-3 py-1.5 font-semibold text-slate-100">
                                                        {isClickable ? (
                                                            <button
                                                                type="button"
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    onSelectItem?.(row.qrId);
                                                                }}
                                                                aria-label={`Öppna och redigera ${row.id}`}
                                                                className="cursor-pointer bg-transparent p-0 text-left font-semibold text-[#e8e1d4] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4]"
                                                            >
                                                                {row.id}
                                                            </button>
                                                        ) : (
                                                            row.id
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-1.5 text-slate-200">
                                                        {[row.modelKey || row.type || 'Okänd', row.size].filter(Boolean).join(' · ')}
                                                    </td>
                                                    <td className="px-3 py-1.5 text-slate-400">{STATUS_LABELS[row.status]}</td>
                                                    <td className="px-3 py-1.5">
                                                        {row.isManualValue ? (
                                                            <span className="inline-flex items-center gap-1.5">
                                                                <span className="rounded bg-[#e8e1d4]/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#e8e1d4]">
                                                                    Manuellt
                                                                </span>
                                                                {onUpdateManualValue ? (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(event) => {
                                                                            event.stopPropagation();
                                                                            onUpdateManualValue(row.qrId, null);
                                                                        }}
                                                                        aria-label={`Återställ katalogvärde för ${row.id}`}
                                                                        title="Återställ till katalogvärde"
                                                                        className="inline-flex cursor-pointer items-center rounded p-0.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-slate-100"
                                                                    >
                                                                        <IconRotateClockwise size={13} aria-hidden="true" />
                                                                    </button>
                                                                ) : null}
                                                            </span>
                                                        ) : !row.priced ? (
                                                            <span className="text-amber-300">{row.unpricedReason}</span>
                                                        ) : tags.length > 0 ? (
                                                            <span className="text-slate-300">{tags.join(' · ')}</span>
                                                        ) : (
                                                            <span className="text-slate-500">Standard</span>
                                                        )}
                                                    </td>
                                                    <td
                                                        className="px-3 py-1.5 text-right font-semibold tabular-nums text-slate-100"
                                                        onClick={onUpdateManualValue ? (event) => event.stopPropagation() : undefined}
                                                    >
                                                        {isEditingValue ? (
                                                            <input
                                                                autoFocus
                                                                type="text"
                                                                inputMode="numeric"
                                                                aria-label={`Eget lagervärde i SEK för ${row.id}`}
                                                                value={editingValueText}
                                                                onChange={(event) => setEditingValueText(event.target.value)}
                                                                onBlur={() => commitEditingRowValue(row.qrId)}
                                                                onKeyDown={(event) => {
                                                                    if (event.key === 'Enter') {
                                                                        event.preventDefault();
                                                                        commitEditingRowValue(row.qrId);
                                                                    } else if (event.key === 'Escape') {
                                                                        event.preventDefault();
                                                                        setEditingValueQrId(null);
                                                                    }
                                                                }}
                                                                placeholder="kr"
                                                                className="w-24 rounded border border-[#e8e1d4] bg-[#0f161b] px-2 py-0.5 text-right text-xs font-semibold tabular-nums text-slate-100 outline-none"
                                                            />
                                                        ) : onUpdateManualValue ? (
                                                            <button
                                                                type="button"
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    startEditingRowValue(row);
                                                                }}
                                                                aria-label={`Justera värde för ${row.id}`}
                                                                className={`inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-right font-semibold tabular-nums transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#e8e1d4] ${
                                                                    row.priced ? 'text-slate-100' : 'text-amber-300'
                                                                }`}
                                                            >
                                                                <span>{row.priced ? formatSek(row.costSek) : 'Sätt värde'}</span>
                                                                <IconPencil size={12} className="opacity-60" aria-hidden="true" />
                                                            </button>
                                                        ) : (
                                                            row.priced ? formatSek(row.costSek) : '—'
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-400">
                                                        {row.priced ? formatSek(row.retailSek) : '—'}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#10161b] p-4 sm:p-5">
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                            Begagnat · Referensvärde
                        </p>
                        <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                            Separat
                        </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <p className="m-0 text-2xl font-bold tracking-tight tabular-nums text-slate-100 sm:text-3xl">
                            {formatSek(currentValuation.used.total.costSek)}
                        </p>
                        {usedCostDelta !== 0 ? (
                            <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${usedCostDelta > 0 ? 'bg-emerald-400/15 text-emerald-300' : 'bg-rose-400/15 text-rose-300'}`}>
                                Osparat {formatDeltaSek(usedCostDelta)}
                            </span>
                        ) : null}
                    </div>

                    <p className="m-0 mt-1.5 text-xs text-slate-400">
                        {currentValuation.used.total.qty > 0 ? (
                            <>
                                Rek. ut till kund:{' '}
                                <strong className="font-semibold tabular-nums text-slate-300">
                                    {formatSek(currentValuation.used.total.retailSek)}
                                </strong>
                                <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                                <span className="tabular-nums">{currentValuation.used.total.qty} st</span>
                            </>
                        ) : (
                            'Inga begagnade parasoller i lager.'
                        )}
                    </p>
                    {currentValuation.used.unpricedCount > 0 ? (
                        <p className="m-0 mt-1 text-[11px] text-amber-200">
                            {currentValuation.used.unpricedCount} st begagnade saknar katalogpris.
                        </p>
                    ) : null}
                </div>

                <div className="mt-4 space-y-1.5 rounded-lg border border-white/[0.07] bg-[#172027] p-3">
                    <p className="m-0 text-xs font-semibold text-slate-200">Justeringar i nyvärdet</p>
                    <p className="m-0 text-[11px] text-slate-400 tabular-nums">
                        {currentValuation.active.missingTextileCount > 0
                            ? `${currentValuation.active.missingTextileCount} st utan textilduk (−${formatSek(currentValuation.active.missingTextileDeductionCostSek)})`
                            : 'Alla prissatta aktiva parasoller har textilduk.'}
                    </p>
                    {currentValuation.active.addonsEur > 0 ? (
                        <p className="m-0 text-[11px] text-emerald-200/90 tabular-nums">
                            Tillägg (värme, belysning, Fancy Frame): +{formatSek(currentValuation.active.addonsCostSek)}
                        </p>
                    ) : (
                        <p className="m-0 text-[11px] text-slate-500">
                            Inga värme-, belysnings- eller Fancy Frame-tillägg på aktiva parasoller.
                        </p>
                    )}
                    {totalManualValueCount > 0 ? (
                        <p className="m-0 text-[11px] text-[#e8e1d4] tabular-nums">
                            {totalManualValueCount} st med manuellt justerat lagervärde.
                        </p>
                    ) : null}
                    {currentValuation.soldCount > 0 ? (
                        <p className="m-0 text-[11px] text-slate-500 tabular-nums">
                            {currentValuation.soldCount} st sålda parasoller ingår inte i lagervärdet.
                        </p>
                    ) : null}
                </div>
            </div>
        </section>
    );
}
