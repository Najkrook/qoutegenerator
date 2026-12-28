import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../store/AuthContext';
import { calculateClickitupInventoryValue } from '../../services/clickitupInventoryValue';
import { marginSettingsService, normalizeQuoteMarginSettings } from '../../services/marginSettingsService';
import type { InventoryData, QuoteMarginSettings } from '../../types/contracts';

interface ClickitupInventoryValueDashboardProps {
    inventoryData: InventoryData;
    cloudInventoryData: InventoryData;
}

function formatSek(value: number): string {
    return `${Math.round(value).toLocaleString('sv-SE')} kr`;
}

function formatMarginPct(value: number): string {
    return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1).replace('.', ',')}%`;
}

function formatDeltaSek(value: number): string {
    const rounded = Math.round(value);
    const sign = rounded > 0 ? '+' : '−';
    return `${sign}${Math.abs(rounded).toLocaleString('sv-SE')} kr`;
}

function formatSizeHeading(size: string): string {
    return /^\d+$/.test(size) ? `${size} mm` : size;
}

export function ClickitupInventoryValueDashboard({
    inventoryData,
    cloudInventoryData
}: ClickitupInventoryValueDashboardProps) {
    const { canViewEverything } = useAuth();
    const [marginSettings, setMarginSettings] = useState<QuoteMarginSettings>(() => normalizeQuoteMarginSettings(null));
    const [showBySize, setShowBySize] = useState(false);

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
                console.error('Failed to load ClickitUp margin settings:', error);
                if (!cancelled) {
                    setMarginSettings(normalizeQuoteMarginSettings(null));
                }
            });

        return () => {
            cancelled = true;
        };
    }, [canViewEverything]);

    const clickitupMarginPct = marginSettings.marginsByLine.ClickitUp;

    const currentValuation = useMemo(
        () => calculateClickitupInventoryValue(inventoryData.clickitup, inventoryData.clickitupAccessories, clickitupMarginPct),
        [clickitupMarginPct, inventoryData.clickitup, inventoryData.clickitupAccessories]
    );

    const savedValuation = useMemo(
        () => calculateClickitupInventoryValue(cloudInventoryData.clickitup, cloudInventoryData.clickitupAccessories, clickitupMarginPct),
        [clickitupMarginPct, cloudInventoryData.clickitup, cloudInventoryData.clickitupAccessories]
    );

    if (!canViewEverything) {
        return null;
    }

    const glassCostDelta = Math.round(currentValuation.glass.total.costSek - savedValuation.glass.total.costSek);
    const accessoryCostDelta = Math.round(currentValuation.accessories.priced.costSek - savedValuation.accessories.priced.costSek);
    const marginLabel = formatMarginPct(currentValuation.marginPct);

    const glassBreakdown = [
        { key: 'sektion', label: 'Sektioner', accentClass: 'bg-emerald-400', bucket: currentValuation.glass.sektion },
        { key: 'dorr', label: 'Dörrar', accentClass: 'bg-rose-300', bucket: currentValuation.glass.dorr },
        { key: 'hane', label: 'Hanar', accentClass: 'bg-sky-400', bucket: currentValuation.glass.hane }
    ];

    return (
        <section
            aria-label="ClickitUp lagervärde"
            className="grid gap-3 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,1fr)]"
        >
            <div className="rounded-xl border border-[#e8e1d4]/20 bg-[#10161b] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e8e1d4]">
                        ClickitUp lagervärde · Sektioner, dörrar &amp; hanar
                    </p>
                    <span className="inline-flex items-center rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                        Inköpsvärde (−{marginLabel} marginal)
                    </span>
                </div>

                <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="m-0 text-3xl font-bold tracking-tight tabular-nums text-slate-50 sm:text-4xl">
                        {formatSek(currentValuation.glass.total.costSek)}
                    </p>
                    {glassCostDelta !== 0 ? (
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${glassCostDelta > 0 ? 'bg-emerald-400/15 text-emerald-300' : 'bg-rose-400/15 text-rose-300'}`}>
                            Osparat {formatDeltaSek(glassCostDelta)}
                        </span>
                    ) : null}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                    <span>
                        Rek. ut till kund:{' '}
                        <strong className="font-semibold tabular-nums text-slate-300">
                            {formatSek(currentValuation.glass.total.retailSek)}
                        </strong>
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="tabular-nums">{currentValuation.glass.total.qty} st glasdelar</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span>
                        Inkl. svartanodiserade profiler ({currentValuation.svartanodiseradePriceSek} kr) &amp; stoppknapp ({currentValuation.stoppknappPriceSek} kr)/st
                    </span>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                    {glassBreakdown.map((item) => (
                        <div key={item.key} className="rounded-lg border border-white/[0.07] bg-[#172027] px-3 py-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                                    <span aria-hidden="true" className={`h-2 w-2 rounded-full ${item.accentClass}`} />
                                    {item.label}
                                </span>
                                <span className="text-xs font-semibold tabular-nums text-slate-400">{item.bucket.qty} st</span>
                            </div>
                            <p className="m-0 mt-1.5 text-base font-bold tabular-nums text-slate-50">
                                {formatSek(item.bucket.costSek)}
                            </p>
                            <p className="m-0 mt-0.5 text-[11px] tabular-nums text-slate-500">
                                Rek. ut {formatSek(item.bucket.retailSek)}
                            </p>
                        </div>
                    ))}
                </div>

                {currentValuation.glass.unpricedQty > 0 ? (
                    <p className="m-0 mt-3 text-xs text-amber-200">
                        {currentValuation.glass.unpricedQty} st glasdelar saknar katalogpris och ingår inte i summan.
                    </p>
                ) : null}

                {currentValuation.glass.bySize.length > 0 ? (
                    <div className="mt-3 border-t border-white/[0.08] pt-3">
                        <button
                            type="button"
                            onClick={() => setShowBySize((open) => !open)}
                            aria-expanded={showBySize}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 transition-colors hover:text-[#e8e1d4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4]"
                        >
                            <span>{showBySize ? '▾' : '▸'}</span>
                            {showBySize ? 'Dölj värde per storlek' : `Visa värde per storlek (${currentValuation.glass.bySize.length})`}
                        </button>

                        {showBySize ? (
                            <div className="mt-2.5 overflow-x-auto rounded-lg border border-white/[0.07] bg-[#141c22]">
                                <table className="w-full border-collapse text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-white/10 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                            <th className="px-3 py-2">Storlek</th>
                                            <th className="px-3 py-2 text-right">Sektion</th>
                                            <th className="px-3 py-2 text-right">Dörr</th>
                                            <th className="px-3 py-2 text-right">Hane</th>
                                            <th className="px-3 py-2 text-right">Inköpsvärde</th>
                                            <th className="px-3 py-2 text-right">Rek. ut</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {currentValuation.glass.bySize.map((row) => (
                                            <tr key={row.size} className="border-b border-white/[0.06] last:border-b-0">
                                                <td className="px-3 py-1.5 font-semibold text-slate-100">{formatSizeHeading(row.size)}</td>
                                                <td className="px-3 py-1.5 text-right tabular-nums text-slate-300">{row.sektionQty}</td>
                                                <td className="px-3 py-1.5 text-right tabular-nums text-slate-300">{row.dorrQty}</td>
                                                <td className="px-3 py-1.5 text-right tabular-nums text-slate-300">{row.haneQty}</td>
                                                <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-slate-100">{formatSek(row.costSek)}</td>
                                                <td className="px-3 py-1.5 text-right tabular-nums text-slate-400">{formatSek(row.retailSek)}</td>
                                            </tr>
                                        ))}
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
                            Tillbehör · Stickfötter
                        </p>
                        <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                            Separat
                        </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <p className="m-0 text-2xl font-bold tracking-tight tabular-nums text-slate-100 sm:text-3xl">
                            {formatSek(currentValuation.accessories.priced.costSek)}
                        </p>
                        {accessoryCostDelta !== 0 ? (
                            <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${accessoryCostDelta > 0 ? 'bg-emerald-400/15 text-emerald-300' : 'bg-rose-400/15 text-rose-300'}`}>
                                Osparat {formatDeltaSek(accessoryCostDelta)}
                            </span>
                        ) : null}
                    </div>

                    <p className="m-0 mt-1.5 text-xs text-slate-400">
                        Rek. ut till kund:{' '}
                        <strong className="font-semibold tabular-nums text-slate-300">
                            {formatSek(currentValuation.accessories.priced.retailSek)}
                        </strong>
                    </p>
                </div>

                <div className="mt-4 rounded-lg border border-white/[0.07] bg-[#172027] p-3">
                    <p className="m-0 text-xs font-medium text-slate-200 tabular-nums">
                        {currentValuation.accessories.priced.qty} st stickfötter med katalogpris
                    </p>
                    <p className="m-0 mt-1 text-[11px] text-slate-400">
                        Beräknas efter {marginLabel} marginal och redovisas separat från sektioner, dörrar och hanar.
                    </p>
                    {currentValuation.accessories.unpricedQty > 0 ? (
                        <p className="m-0 mt-1.5 text-[11px] text-slate-500">
                            {currentValuation.accessories.unpricedQty} st övriga tillbehör ({currentValuation.accessories.unpricedVariantCount} varianter, t.ex. gångjärn/stolpe) saknar katalogpris och ingår inte.
                        </p>
                    ) : null}
                </div>
            </div>
        </section>
    );
}
