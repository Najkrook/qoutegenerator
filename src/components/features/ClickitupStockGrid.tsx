import React, { useState } from 'react';
import type { ClickitupFieldKey, ClickitupStockGridProps } from '../../types/contracts';
import {
    CLICKITUP_FIELDS,
    CLICKITUP_SIZES,
    getClickitupDoorHaneMeasurementMm,
    getClickitupFieldCountKey,
    getClickitupFieldLabel,
    hasSpecialDoorHaneData,
    hasStandardDoorHaneFields
} from '../../services/clickitupInventory';
import { StockQuantityControl } from './StockQuantityControl';

const fieldColor: Record<ClickitupFieldKey, string> = {
    sektion: 'bg-emerald-400/[0.07]',
    dorr_h: 'bg-rose-300/[0.10]',
    dorr_v: 'bg-rose-300/[0.10]',
    hane_h: 'bg-sky-300/[0.10]',
    hane_v: 'bg-sky-300/[0.10]'
};

const tableColumnColor: Record<ClickitupFieldKey, string> = {
    sektion: '',
    dorr_h: 'bg-rose-300/[0.10]',
    dorr_v: 'bg-rose-300/[0.10]',
    hane_h: 'bg-sky-300/[0.10]',
    hane_v: 'bg-sky-300/[0.10]'
};

const fieldAccent: Record<ClickitupFieldKey, string> = {
    sektion: 'bg-emerald-400',
    dorr_h: 'bg-rose-300',
    dorr_v: 'bg-rose-300',
    hane_h: 'bg-sky-400',
    hane_v: 'bg-sky-400'
};

const SECTION_ONLY_FIELD_LIST = [CLICKITUP_FIELDS[0]] as const;

function CountedButton({
    counted,
    onClick,
    label,
    variant = 'card'
}: {
    counted: boolean;
    onClick: () => void;
    label: string;
    variant?: 'card' | 'field' | 'compact' | 'cell';
}) {
    if (variant === 'cell') {
        return (
            <button
                type="button"
                onClick={onClick}
                aria-pressed={counted}
                aria-label={`${label}: ${counted ? 'räknad' : 'ej räknad'}`}
                title={counted ? 'Räknad' : 'Markera räknad'}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4] ${counted
                    ? 'border-emerald-400/50 bg-emerald-400/20 text-emerald-200'
                    : 'border-white/10 bg-white/[0.04] text-slate-400 hover:border-white/25 hover:bg-white/10 hover:text-slate-100'}`}
            >
                ✓
            </button>
        );
    }

    if (variant === 'field') {
        return (
            <button
                type="button"
                onClick={onClick}
                aria-pressed={counted}
                aria-label={`${label}: ${counted ? 'räknad' : 'ej räknad'}`}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4] ${counted
                    ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200'
                    : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30 hover:bg-white/10'}`}
            >
                <span
                    aria-hidden="true"
                    className={`flex h-4 w-4 items-center justify-center rounded border text-[11px] ${counted
                        ? 'border-emerald-300 bg-emerald-400 text-[#0d1715]'
                        : 'border-slate-500'}`}
                >
                    {counted ? '✓' : ''}
                </span>
                Räknad
            </button>
        );
    }

    const compact = variant === 'compact';
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={counted}
            aria-label={`${label}: ${counted ? 'räknad' : 'ej räknad'}`}
            className={`${compact
                ? 'inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-md px-2.5 text-xs'
                : 'min-h-11 rounded-lg px-3 py-2 text-sm'} border font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4] ${counted
                ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
                : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30 hover:bg-white/10'}`}
        >
            {compact ? (
                <>
                    <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded border text-[11px] ${counted ? 'border-emerald-300 bg-emerald-400 text-[#0d1715]' : 'border-slate-500'}`}>{counted ? '✓' : ''}</span>
                    {counted ? 'Räknad' : 'Markera'}
                </>
            ) : counted ? '✓ Alla räknade' : 'Markera alla räknade'}
        </button>
    );
}

export function ClickitupStockGrid({
    inventoryData,
    cloudInventoryData,
    onSetStock,
    onToggleFieldCounted,
    onToggleSizeCounted
}: ClickitupStockGridProps) {
    const stock = inventoryData.clickitup || {};
    const saved = cloudInventoryData.clickitup || {};
    const countedMap = inventoryData.clickitupCounted || {};
    const [expandedSpecialSizes, setExpandedSpecialSizes] = useState<Record<string, boolean>>({});

    const toggleSpecialSize = (size: string) => {
        setExpandedSpecialSizes((current) => ({ ...current, [size]: !current[size] }));
    };

    const fieldControl = (size: string, field: typeof CLICKITUP_FIELDS[number], compact = false) => {
        const fieldLabel = getClickitupFieldLabel(size, field.key);
        const value = stock[size]?.[field.key] || 0;
        const delta = value - (saved[size]?.[field.key] || 0);
        const fieldCounted = countedMap[getClickitupFieldCountKey(size, field.key)] === true;
        return (
            <div className="flex min-w-0 flex-col items-start gap-1">
                <div className="flex items-center gap-1.5">
                    <StockQuantityControl
                        label={`${fieldLabel} ${size}`}
                        value={value}
                        onSet={(next) => onSetStock(size, field.key, next)}
                        showSix={compact}
                        compact={compact}
                        pendingDelta={compact ? delta : 0}
                    />
                    {compact ? (
                        <CountedButton
                            variant="cell"
                            counted={fieldCounted}
                            label={`${fieldLabel} ${size}`}
                            onClick={() => onToggleFieldCounted(size, field.key)}
                        />
                    ) : null}
                </div>
                {delta !== 0 && !compact ? <span className={`text-xs font-semibold ${delta > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>Osparat {delta > 0 ? `+${delta}` : delta}</span> : null}
            </div>
        );
    };

    return (
        <div>
            <div className="mb-4">
                <h3 className="m-0 text-lg font-semibold text-slate-50">Sektioner och dörrar</h3>
                <p className="m-0 mt-1 text-sm text-slate-400">Räkna varje del och markera den som räknad, eller markera hela storleken. För 1200 mm och uppåt kan specialdörrar och hanar fällas ut vid behov.</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 min-[1700px]:hidden">
                {CLICKITUP_SIZES.map((size) => {
                    const isStandardDoorSize = hasStandardDoorHaneFields(size);
                    const hasSpecialData = !isStandardDoorSize && hasSpecialDoorHaneData(size, stock, saved, countedMap);
                    const showDoorHaneFields = isStandardDoorSize || hasSpecialData || expandedSpecialSizes[size] === true;
                    const visibleFields = showDoorHaneFields ? CLICKITUP_FIELDS : SECTION_ONLY_FIELD_LIST;
                    const visibleFieldKeys = visibleFields.map((field) => field.key);
                    const countedCount = visibleFields.filter((field) => countedMap[getClickitupFieldCountKey(size, field.key)] === true).length;
                    const allCounted = countedCount === visibleFields.length;
                    const canCollapseSpecial = !isStandardDoorSize && expandedSpecialSizes[size] === true && !hasSpecialData;

                    return (
                        <section key={size} aria-label={`Storlek ${size}`} className="flex flex-col rounded-xl border border-white/10 bg-[#172027] p-3">
                            <div className="mb-3 flex items-center justify-between gap-3">
                                <h4 className="m-0 text-lg font-bold text-slate-50">
                                    {size} {/^\d+$/.test(size) ? <span className="text-sm font-normal text-slate-400">mm</span> : null}
                                </h4>
                                {allCounted ? (
                                    <span className="text-xs font-semibold text-emerald-300">Räknad</span>
                                ) : countedCount > 0 ? (
                                    <span className="text-xs font-semibold text-amber-200">{countedCount}/{visibleFields.length} räknade</span>
                                ) : (
                                    <span className="text-xs text-slate-400">Återstår</span>
                                )}
                            </div>
                            <div className="space-y-3">
                                {visibleFields.map((field) => {
                                    const fieldLabel = getClickitupFieldLabel(size, field.key);
                                    const fieldCounted = countedMap[getClickitupFieldCountKey(size, field.key)] === true;
                                    return (
                                        <div key={field.key} className={`rounded-lg p-2.5 ${fieldColor[field.key]}`}>
                                            <p className="m-0 mb-2 text-sm font-medium text-slate-200">{fieldLabel}</p>
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                {fieldControl(size, field)}
                                                <CountedButton
                                                    variant="field"
                                                    counted={fieldCounted}
                                                    label={`${fieldLabel} ${size}`}
                                                    onClick={() => onToggleFieldCounted(size, field.key)}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                {!isStandardDoorSize && !showDoorHaneFields ? (
                                    <button
                                        type="button"
                                        onClick={() => toggleSpecialSize(size)}
                                        className="min-h-10 rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-white/35 hover:bg-white/10 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4]"
                                    >
                                        + Special (dörr/hane)
                                    </button>
                                ) : canCollapseSpecial ? (
                                    <button
                                        type="button"
                                        onClick={() => toggleSpecialSize(size)}
                                        className="min-h-10 rounded-lg border border-white/15 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4]"
                                    >
                                        Dölj special
                                    </button>
                                ) : <span />}
                                {visibleFields.length > 1 ? (
                                    <CountedButton
                                        counted={allCounted}
                                        label={`Storlek ${size}`}
                                        onClick={() => onToggleSizeCounted(size, visibleFieldKeys)}
                                    />
                                ) : null}
                            </div>
                        </section>
                    );
                })}
            </div>

            <div className="hidden min-[1700px]:block">
                <table className="w-full table-fixed border-collapse text-left">
                    <colgroup>
                        <col className="w-[132px]" />
                        {CLICKITUP_FIELDS.map((field) => <col key={field.key} />)}
                        <col className="w-[116px]" />
                    </colgroup>
                    <thead>
                        <tr className="border-b border-white/15 bg-white/[0.025] text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            <th className="px-3 py-3">Storlek</th>
                            {CLICKITUP_FIELDS.map((field) => <th key={field.key} className={`border-l border-white/[0.04] px-2 py-3 ${tableColumnColor[field.key]}`}><span className="inline-flex items-center gap-2"><span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${fieldAccent[field.key]}`} />{field.label}</span></th>)}
                            <th className="px-2 py-3">Räknad</th>
                        </tr>
                    </thead>
                    <tbody>
                        {CLICKITUP_SIZES.map((size) => {
                            const isStandardDoorSize = hasStandardDoorHaneFields(size);
                            const hasSpecialData = !isStandardDoorSize && hasSpecialDoorHaneData(size, stock, saved, countedMap);
                            const showDoorHaneFields = isStandardDoorSize || hasSpecialData || expandedSpecialSizes[size] === true;
                            const visibleFields = showDoorHaneFields ? CLICKITUP_FIELDS : SECTION_ONLY_FIELD_LIST;
                            const visibleFieldKeys = visibleFields.map((field) => field.key);
                            const countedCount = visibleFields.filter((field) => countedMap[getClickitupFieldCountKey(size, field.key)] === true).length;
                            const allCounted = countedCount === visibleFields.length;
                            const doorHaneMeasurementMm = getClickitupDoorHaneMeasurementMm(size);
                            const canCollapseSpecial = !isStandardDoorSize && expandedSpecialSizes[size] === true && !hasSpecialData;

                            return (
                                <tr key={size} className="border-b border-white/[0.08] transition-colors hover:bg-white/[0.035]">
                                    <th scope="row" className={`border-l-2 px-3 py-2 text-sm font-semibold tabular-nums text-slate-100 ${allCounted ? 'border-emerald-400' : countedCount > 0 ? 'border-amber-300/70' : 'border-transparent'}`}>
                                        <div>{size}</div>
                                        {doorHaneMeasurementMm ? (
                                            <span className="block text-[11px] font-normal text-slate-400">Dörr/hane {doorHaneMeasurementMm} mm</span>
                                        ) : null}
                                        {canCollapseSpecial ? (
                                            <button
                                                type="button"
                                                onClick={() => toggleSpecialSize(size)}
                                                className="mt-1 text-[11px] font-medium text-slate-400 underline hover:text-slate-200"
                                            >
                                                Dölj special
                                            </button>
                                        ) : null}
                                    </th>
                                    <td className={`border-l border-white/[0.04] px-2 py-2 ${tableColumnColor.sektion}`}>
                                        {fieldControl(size, CLICKITUP_FIELDS[0], true)}
                                    </td>
                                    {showDoorHaneFields ? (
                                        CLICKITUP_FIELDS.slice(1).map((field) => (
                                            <td key={field.key} className={`border-l border-white/[0.04] px-2 py-2 ${tableColumnColor[field.key]}`}>
                                                {fieldControl(size, field, true)}
                                            </td>
                                        ))
                                    ) : (
                                        <td colSpan={4} className="border-l border-white/[0.04] px-3 py-2">
                                            <button
                                                type="button"
                                                onClick={() => toggleSpecialSize(size)}
                                                className="inline-flex h-9 items-center rounded-md border border-dashed border-white/20 bg-white/[0.03] px-3 text-xs font-semibold text-slate-300 transition-colors hover:border-white/35 hover:bg-white/10 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4]"
                                            >
                                                + Special (dörr/hane)
                                            </button>
                                        </td>
                                    )}
                                    <td className="px-2 py-2">
                                        <CountedButton
                                            variant="compact"
                                            counted={allCounted}
                                            label={`Storlek ${size}`}
                                            onClick={() => onToggleSizeCounted(size, visibleFieldKeys)}
                                        />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
