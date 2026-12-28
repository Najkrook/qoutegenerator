import React, { useState } from 'react';
import type { ClickitupFieldKey, ClickitupStockGridProps } from '../../types/contracts';
import {
    CLICKITUP_DOOR_FIELDS,
    CLICKITUP_DOOR_HANE_FIELDS,
    CLICKITUP_FIELDS,
    CLICKITUP_HANE_FIELDS,
    CLICKITUP_SIZES,
    CLICKITUP_STANDARD_DOOR_HANE_SIZES,
    getClickitupDoorMeasurementMm,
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

const SPECIAL_DOOR_HANE_SIZES = CLICKITUP_SIZES.filter((size) => !hasStandardDoorHaneFields(size));

function formatSizeHeading(size: string): string {
    return /^\d+$/.test(size) ? `${size} mm` : size;
}

function CountedToggle({
    counted,
    onClick,
    label
}: {
    counted: boolean;
    onClick: () => void;
    label: string;
}) {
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

export function ClickitupStockGrid({
    inventoryData,
    cloudInventoryData,
    onSetStock,
    onToggleFieldCounted
}: ClickitupStockGridProps) {
    const stock = inventoryData.clickitup || {};
    const saved = cloudInventoryData.clickitup || {};
    const countedMap = inventoryData.clickitupCounted || {};
    const [expandedSpecialSizes, setExpandedSpecialSizes] = useState<string[]>([]);
    const [showSpecialPicker, setShowSpecialPicker] = useState(false);

    const activeSpecialSizes = SPECIAL_DOOR_HANE_SIZES.filter(
        (size) => hasSpecialDoorHaneData(size, stock, saved, countedMap) || expandedSpecialSizes.includes(size)
    );
    const availableSpecialSizes = SPECIAL_DOOR_HANE_SIZES.filter((size) => !activeSpecialSizes.includes(size));

    const addSpecialSize = (size: string) => {
        setExpandedSpecialSizes((current) => (current.includes(size) ? current : [...current, size]));
        setShowSpecialPicker(false);
    };

    const collapseSpecialSize = (size: string) => {
        setExpandedSpecialSizes((current) => current.filter((candidate) => candidate !== size));
    };

    const renderFieldRow = (size: string, fieldKey: ClickitupFieldKey, showLabel = true) => {
        const fieldLabel = getClickitupFieldLabel(size, fieldKey);
        const value = stock[size]?.[fieldKey] || 0;
        const delta = value - (saved[size]?.[fieldKey] || 0);
        const counted = countedMap[getClickitupFieldCountKey(size, fieldKey)] === true;
        const accessibleLabel = `${fieldLabel} ${size}`;

        return (
            <div key={`${size}-${fieldKey}`} className={`rounded-lg p-2.5 ${fieldColor[fieldKey]}`}>
                {showLabel ? <p className="m-0 mb-2 text-sm font-medium text-slate-200">{fieldLabel}</p> : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-col items-start gap-1">
                        <StockQuantityControl
                            label={accessibleLabel}
                            value={value}
                            onSet={(next) => onSetStock(size, fieldKey, next)}
                            showSix
                        />
                        {delta !== 0 ? (
                            <span className={`text-xs font-semibold ${delta > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                                Osparat {delta > 0 ? `+${delta}` : delta}
                            </span>
                        ) : null}
                    </div>
                    <CountedToggle
                        counted={counted}
                        label={accessibleLabel}
                        onClick={() => onToggleFieldCounted(size, fieldKey)}
                    />
                </div>
            </div>
        );
    };

    const sektionDone = CLICKITUP_SIZES.filter(
        (size) => countedMap[getClickitupFieldCountKey(size, 'sektion')] === true
    ).length;
    const doorDone = CLICKITUP_STANDARD_DOOR_HANE_SIZES.flatMap((size) => CLICKITUP_DOOR_FIELDS.map((field) => `${size}:${field}`))
        .filter((pair) => {
            const [size, field] = pair.split(':') as [string, ClickitupFieldKey];
            return countedMap[getClickitupFieldCountKey(size, field)] === true;
        }).length;
    const haneDone = CLICKITUP_STANDARD_DOOR_HANE_SIZES.flatMap((size) => CLICKITUP_HANE_FIELDS.map((field) => `${size}:${field}`))
        .filter((pair) => {
            const [size, field] = pair.split(':') as [string, ClickitupFieldKey];
            return countedMap[getClickitupFieldCountKey(size, field)] === true;
        }).length;

    return (
        <div className="space-y-7">
            <section aria-label="Sektioner">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                        <h3 className="m-0 flex items-center gap-2 text-lg font-semibold text-slate-50">
                            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                            Sektioner
                        </h3>
                        <p className="m-0 mt-1 text-sm text-slate-400">Räkna varje sektionslängd och markera den som räknad.</p>
                    </div>
                    <span className={`text-xs font-semibold ${sektionDone === CLICKITUP_SIZES.length ? 'text-emerald-300' : 'text-slate-400'}`}>
                        {sektionDone}/{CLICKITUP_SIZES.length} räknade
                    </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {CLICKITUP_SIZES.map((size) => {
                        const counted = countedMap[getClickitupFieldCountKey(size, 'sektion')] === true;
                        return (
                            <section key={size} aria-label={`Sektion ${size}`} className="rounded-xl border border-white/10 bg-[#172027] p-3">
                                <div className="mb-2.5 flex items-center justify-between gap-3">
                                    <h4 className="m-0 text-lg font-bold text-slate-50">
                                        {size} {/^\d+$/.test(size) ? <span className="text-sm font-normal text-slate-400">mm</span> : null}
                                    </h4>
                                    <span className={`text-xs ${counted ? 'font-semibold text-emerald-300' : 'text-slate-400'}`}>
                                        {counted ? 'Räknad' : 'Återstår'}
                                    </span>
                                </div>
                                {renderFieldRow(size, 'sektion', false)}
                            </section>
                        );
                    })}
                </div>
            </section>

            <section aria-label="Dörrar" className="border-t border-white/10 pt-6">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                        <h3 className="m-0 flex items-center gap-2 text-lg font-semibold text-slate-50">
                            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                            Dörrar
                        </h3>
                        <p className="m-0 mt-1 text-sm text-slate-400">Dörrar är 20 mm kortare än motsvarande sektion (980 mm till 1000-öppning, 1080 mm till 1100-öppning).</p>
                    </div>
                    <span className={`text-xs font-semibold ${doorDone === 4 ? 'text-emerald-300' : 'text-slate-400'}`}>
                        {doorDone}/4 räknade
                    </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                    {CLICKITUP_STANDARD_DOOR_HANE_SIZES.map((size) => {
                        const doorMm = getClickitupDoorMeasurementMm(size);
                        const countedCount = CLICKITUP_DOOR_FIELDS.filter(
                            (field) => countedMap[getClickitupFieldCountKey(size, field)] === true
                        ).length;
                        const headingLabel = doorMm ? `${doorMm} mm` : formatSizeHeading(size);

                        return (
                            <section key={`door-${size}`} aria-label={`Dörrar ${headingLabel}`} className="rounded-xl border border-white/10 bg-[#172027] p-3">
                                <div className="mb-3 flex items-center justify-between gap-3">
                                    <div>
                                        <h4 className="m-0 text-lg font-bold text-slate-50">
                                            {doorMm ?? size} <span className="text-sm font-normal text-slate-400">mm</span>
                                        </h4>
                                        <p className="m-0 text-xs text-slate-400">{size}-öppning</p>
                                    </div>
                                    {countedCount === 2 ? (
                                        <span className="text-xs font-semibold text-emerald-300">Räknad</span>
                                    ) : countedCount > 0 ? (
                                        <span className="text-xs font-semibold text-amber-200">{countedCount}/2 räknade</span>
                                    ) : (
                                        <span className="text-xs text-slate-400">Återstår</span>
                                    )}
                                </div>
                                <div className="space-y-3">
                                    {CLICKITUP_DOOR_FIELDS.map((field) => renderFieldRow(size, field, true))}
                                </div>
                            </section>
                        );
                    })}
                </div>
            </section>

            <section aria-label="Hanar" className="border-t border-white/10 pt-6">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                        <h3 className="m-0 flex items-center gap-2 text-lg font-semibold text-slate-50">
                            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                            Hanar
                        </h3>
                        <p className="m-0 mt-1 text-sm text-slate-400">Standardhanar i 1000 mm och 1100 mm.</p>
                    </div>
                    <span className={`text-xs font-semibold ${haneDone === 4 ? 'text-emerald-300' : 'text-slate-400'}`}>
                        {haneDone}/4 räknade
                    </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                    {CLICKITUP_STANDARD_DOOR_HANE_SIZES.map((size) => {
                        const countedCount = CLICKITUP_HANE_FIELDS.filter(
                            (field) => countedMap[getClickitupFieldCountKey(size, field)] === true
                        ).length;

                        return (
                            <section key={`hane-${size}`} aria-label={`Hanar ${size} mm`} className="rounded-xl border border-white/10 bg-[#172027] p-3">
                                <div className="mb-3 flex items-center justify-between gap-3">
                                    <h4 className="m-0 text-lg font-bold text-slate-50">
                                        {size} <span className="text-sm font-normal text-slate-400">mm</span>
                                    </h4>
                                    {countedCount === 2 ? (
                                        <span className="text-xs font-semibold text-emerald-300">Räknad</span>
                                    ) : countedCount > 0 ? (
                                        <span className="text-xs font-semibold text-amber-200">{countedCount}/2 räknade</span>
                                    ) : (
                                        <span className="text-xs text-slate-400">Återstår</span>
                                    )}
                                </div>
                                <div className="space-y-3">
                                    {CLICKITUP_HANE_FIELDS.map((field) => renderFieldRow(size, field, true))}
                                </div>
                            </section>
                        );
                    })}
                </div>
            </section>

            <section aria-label="Specialdörrar och specialhanar" className="border-t border-white/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="m-0 text-sm font-semibold text-slate-200">Specialdörrar &amp; specialhanar</h3>
                        <p className="m-0 mt-0.5 text-xs text-slate-400">För enstaka dörrar eller hanar i övriga storlekar (t.ex. 700, 1200–2000 eller 980 special).</p>
                    </div>
                    {availableSpecialSizes.length > 0 ? (
                        <button
                            type="button"
                            onClick={() => setShowSpecialPicker((open) => !open)}
                            aria-expanded={showSpecialPicker}
                            className="min-h-10 rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/35 hover:bg-white/10"
                        >
                            {showSpecialPicker ? 'Stäng väljare' : '+ Lägg till specialdörr / hane'}
                        </button>
                    ) : null}
                </div>

                {showSpecialPicker && availableSpecialSizes.length > 0 ? (
                    <div className="mt-3 rounded-xl border border-white/10 bg-[#131b21] p-3">
                        <p className="m-0 mb-2 text-xs font-semibold text-slate-300">Välj storlek att visa dörrar och hanar för:</p>
                        <div className="flex flex-wrap gap-2">
                            {availableSpecialSizes.map((size) => (
                                <button
                                    key={size}
                                    type="button"
                                    onClick={() => addSpecialSize(size)}
                                    className="min-h-9 rounded-lg border border-white/15 bg-[#19242b] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-[#e8e1d4] hover:bg-white/10"
                                >
                                    {formatSizeHeading(size)}
                                </button>
                            ))}
                        </div>
                    </div>
                ) : null}

                {activeSpecialSizes.length > 0 ? (
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                        {activeSpecialSizes.map((size) => {
                            const hasData = hasSpecialDoorHaneData(size, stock, saved, countedMap);
                            const canCollapse = !hasData && expandedSpecialSizes.includes(size);
                            const countedCount = CLICKITUP_DOOR_HANE_FIELDS.filter(
                                (field) => countedMap[getClickitupFieldCountKey(size, field)] === true
                            ).length;

                            return (
                                <section key={`special-${size}`} aria-label={`Special ${size}`} className="rounded-xl border border-white/10 bg-[#172027] p-3">
                                    <div className="mb-3 flex items-center justify-between gap-3">
                                        <h4 className="m-0 text-base font-bold text-slate-50">
                                            Special · {formatSizeHeading(size)}
                                        </h4>
                                        <div className="flex items-center gap-3">
                                            <span className={`text-xs ${countedCount === 4 ? 'font-semibold text-emerald-300' : countedCount > 0 ? 'font-semibold text-amber-200' : 'text-slate-400'}`}>
                                                {countedCount === 4 ? 'Räknad' : countedCount > 0 ? `${countedCount}/4 räknade` : 'Återstår'}
                                            </span>
                                            {canCollapse ? (
                                                <button
                                                    type="button"
                                                    onClick={() => collapseSpecialSize(size)}
                                                    className="text-xs font-medium text-slate-400 underline hover:text-slate-200"
                                                >
                                                    Dölj
                                                </button>
                                            ) : null}
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        {CLICKITUP_FIELDS.slice(1).map((field) => renderFieldRow(size, field.key, true))}
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                ) : null}
            </section>
        </div>
    );
}
