import React, { useMemo, useState } from 'react';
import type { OtherInventoryCategory, OtherInventoryItem } from '../../types/contracts';
import { OTHER_INVENTORY_CATEGORIES, type OtherInventoryItemInput } from '../../services/otherInventory';
import { StockQuantityControl } from './StockQuantityControl';

interface OtherInventoryStockProps {
    items: OtherInventoryItem[];
    cloudItems: OtherInventoryItem[];
    onAddItem: (input: OtherInventoryItemInput) => void;
    onUpdateItem: (id: string, updates: { name: string; category: OtherInventoryCategory; note: string }) => void;
    onSetQuantity: (id: string, value: number) => void;
    onToggleCounted: (id: string) => void;
    onDeleteItem: (item: OtherInventoryItem) => void;
}

export function OtherInventoryStock({
    items,
    cloudItems,
    onAddItem,
    onUpdateItem,
    onSetQuantity,
    onToggleCounted,
    onDeleteItem
}: OtherInventoryStockProps) {
    const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [nameDraft, setNameDraft] = useState('');
    const [categoryDraft, setCategoryDraft] = useState<OtherInventoryCategory>('varmare');
    const [quantityDraft, setQuantityDraft] = useState('0');
    const [noteDraft, setNoteDraft] = useState('');
    const [categoryFilter, setCategoryFilter] = useState<'all' | OtherInventoryCategory>('all');
    const [searchTerm, setSearchTerm] = useState('');

    const cloudMap = useMemo(() => {
        const map = new Map<string, OtherInventoryItem>();
        cloudItems.forEach((item) => map.set(item.id, item));
        return map;
    }, [cloudItems]);

    const filteredItems = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        return items.filter((item) => {
            if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
            if (!term) return true;
            return `${item.name} ${item.note}`.toLowerCase().includes(term);
        });
    }, [categoryFilter, items, searchTerm]);

    const openCreateForm = () => {
        setEditingId(null);
        setNameDraft('');
        setCategoryDraft(categoryFilter === 'all' ? 'varmare' : categoryFilter);
        setQuantityDraft('0');
        setNoteDraft('');
        setFormMode('create');
    };

    const openEditForm = (item: OtherInventoryItem) => {
        setEditingId(item.id);
        setNameDraft(item.name);
        setCategoryDraft(item.category);
        setQuantityDraft(String(item.quantity));
        setNoteDraft(item.note);
        setFormMode('edit');
    };

    const closeForm = () => {
        setFormMode('closed');
        setEditingId(null);
        setNameDraft('');
        setNoteDraft('');
        setQuantityDraft('0');
    };

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const trimmedName = nameDraft.trim();
        if (!trimmedName) return;

        if (formMode === 'edit' && editingId) {
            onUpdateItem(editingId, {
                name: trimmedName,
                category: categoryDraft,
                note: noteDraft.trim()
            });
            closeForm();
            return;
        }

        const parsedQty = /^\d+$/.test(quantityDraft.trim()) ? Number(quantityDraft.trim()) : 0;
        onAddItem({
            name: trimmedName,
            category: categoryDraft,
            quantity: parsedQty,
            note: noteDraft.trim()
        });
        closeForm();
    };

    const visibleGroups = OTHER_INVENTORY_CATEGORIES
        .map((category) => ({
            ...category,
            items: filteredItems.filter((item) => item.category === category.id)
        }))
        .filter((group) => group.items.length > 0);

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="m-0 text-lg font-semibold text-slate-50">Värmare &amp; övrigt</h3>
                    <p className="m-0 mt-1 text-sm text-slate-400">Lägg till och räkna värmare, foderrör, markplattor och övrigt lager i egen takt.</p>
                </div>
                {formMode === 'closed' ? (
                    <button
                        type="button"
                        onClick={openCreateForm}
                        className="min-h-11 rounded-lg border border-[#e8e1d4] bg-[#e8e1d4] px-4 py-2 text-sm font-semibold text-[#10161b] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4]"
                    >
                        + Lägg till artikel
                    </button>
                ) : null}
            </div>

            {formMode !== 'closed' ? (
                <form
                    onSubmit={handleSubmit}
                    aria-label={formMode === 'edit' ? 'Redigera artikel' : 'Lägg till artikel'}
                    className="space-y-4 rounded-xl border border-[#e8e1d4]/30 bg-[#131b21] p-4"
                >
                    <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                        <h4 className="m-0 text-base font-semibold text-slate-50">
                            {formMode === 'edit' ? 'Redigera artikel' : 'Ny artikel i Värmare & övrigt'}
                        </h4>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                        <label className="flex flex-col gap-1.5 text-sm">
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Artikelnamn</span>
                            <input
                                type="text"
                                required
                                value={nameDraft}
                                onChange={(event) => setNameDraft(event.target.value)}
                                placeholder="t.ex. FIESTA Biogasstolpe 12 kW, Rostfritt foderrör, Markplatta"
                                className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4]"
                            />
                        </label>

                        <label className="flex flex-col gap-1.5 text-sm">
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Anteckning / placering (valfritt)</span>
                            <input
                                type="text"
                                value={noteDraft}
                                onChange={(event) => setNoteDraft(event.target.value)}
                                placeholder="t.ex. Svart, hylla B eller pall 2"
                                className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4]"
                            />
                        </label>
                    </div>

                    <div className="flex flex-wrap items-end gap-4">
                        <div className="flex-1 min-w-[220px]">
                            <p className="m-0 mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Kategori</p>
                            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Välj kategori">
                                {OTHER_INVENTORY_CATEGORIES.map((category) => {
                                    const selected = categoryDraft === category.id;
                                    return (
                                        <button
                                            key={category.id}
                                            type="button"
                                            role="radio"
                                            aria-checked={selected}
                                            onClick={() => setCategoryDraft(category.id)}
                                            className={`min-h-10 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${selected
                                                ? 'border-[#e8e1d4] bg-[#e8e1d4] text-[#10161b]'
                                                : 'border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/10'}`}
                                        >
                                            {category.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {formMode === 'create' ? (
                            <label className="flex w-32 flex-col gap-1.5 text-sm">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Antal</span>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    value={quantityDraft}
                                    onChange={(event) => setQuantityDraft(event.target.value)}
                                    className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-center text-sm font-bold text-slate-100 outline-none focus:border-[#e8e1d4]"
                                />
                            </label>
                        ) : null}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={closeForm}
                            className="min-h-10 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-white/10"
                        >
                            Avbryt
                        </button>
                        <button
                            type="submit"
                            disabled={!nameDraft.trim()}
                            className="min-h-10 rounded-lg border border-emerald-400/40 bg-emerald-500 px-4 py-2 text-sm font-bold text-[#08150f] transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                            {formMode === 'edit' ? 'Uppdatera artikel' : 'Lägg till'}
                        </button>
                    </div>
                </form>
            ) : null}

            {items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-[#131b21] p-8 text-center">
                    <p className="m-0 text-base font-semibold text-slate-100">Inga artiklar i Värmare &amp; övrigt ännu</p>
                    <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-400">
                        Lägg till värmare, foderrör, markplattor och annat övrigt lager allt eftersom ni inventerar.
                    </p>
                    {formMode === 'closed' ? (
                        <button
                            type="button"
                            onClick={openCreateForm}
                            className="mt-4 min-h-11 rounded-lg border border-[#e8e1d4] bg-[#e8e1d4] px-4 py-2 text-sm font-semibold text-[#10161b] transition-colors hover:bg-white"
                        >
                            + Lägg till första artikeln
                        </button>
                    ) : null}
                </div>
            ) : (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrera kategori">
                            <button
                                type="button"
                                onClick={() => setCategoryFilter('all')}
                                className={`min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${categoryFilter === 'all'
                                    ? 'border-[#e8e1d4] bg-[#e8e1d4] text-[#10161b]'
                                    : 'border-white/10 bg-[#131b21] text-slate-300 hover:bg-white/10'}`}
                            >
                                Alla ({items.length})
                            </button>
                            {OTHER_INVENTORY_CATEGORIES.map((category) => {
                                const count = items.filter((item) => item.category === category.id).length;
                                return (
                                    <button
                                        key={category.id}
                                        type="button"
                                        onClick={() => setCategoryFilter(category.id)}
                                        className={`min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${categoryFilter === category.id
                                            ? 'border-[#e8e1d4] bg-[#e8e1d4] text-[#10161b]'
                                            : 'border-white/10 bg-[#131b21] text-slate-300 hover:bg-white/10'}`}
                                    >
                                        {category.label} ({count})
                                    </button>
                                );
                            })}
                        </div>
                        <input
                            type="search"
                            value={searchTerm}
                            onChange={(event) => setSearchTerm(event.target.value)}
                            placeholder="Sök artikel eller anteckning"
                            aria-label="Sök i Värmare och övrigt"
                            className="min-h-9 w-full rounded-lg border border-white/10 bg-[#12191f] px-3 py-1.5 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4] sm:w-64"
                        />
                    </div>

                    {visibleGroups.length === 0 ? (
                        <div className="rounded-xl border border-white/10 bg-[#131b21] p-6 text-center text-sm text-slate-400">
                            Inga artiklar matchar det valda filtret.
                        </div>
                    ) : (
                        visibleGroups.map((group) => (
                            <section key={group.id} aria-label={group.label} className="rounded-xl border border-white/10 bg-[#131b21] p-3 sm:p-4">
                                <div className="mb-3 flex items-center justify-between gap-3 border-b border-white/10 pb-2.5">
                                    <h4 className="m-0 text-base font-bold text-slate-50">{group.label}</h4>
                                    <span className="text-xs text-slate-400">{group.items.length} {group.items.length === 1 ? 'artikel' : 'artiklar'}</span>
                                </div>
                                <div className="space-y-2">
                                    {group.items.map((item) => {
                                        const savedItem = cloudMap.get(item.id);
                                        const delta = savedItem ? item.quantity - savedItem.quantity : 0;
                                        const isNew = !savedItem;
                                        return (
                                            <div key={item.id} className="flex flex-col gap-3 rounded-lg border border-white/[0.07] bg-[#19242b] p-3 md:flex-row md:items-center md:justify-between">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <p className="m-0 text-sm font-semibold text-slate-100">{item.name}</p>
                                                        {isNew ? (
                                                            <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">Ny (osparad)</span>
                                                        ) : null}
                                                    </div>
                                                    {item.note ? (
                                                        <p className="m-0 mt-0.5 text-xs text-slate-400">{item.note}</p>
                                                    ) : null}
                                                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                                                        <span className={item.counted ? 'font-semibold text-emerald-300' : 'text-slate-400'}>
                                                            {item.counted ? 'Räknad' : 'Återstår'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditForm(item)}
                                                            className="font-medium text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
                                                        >
                                                            Redigera
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => onDeleteItem(item)}
                                                            className="font-medium text-rose-300/80 underline-offset-2 hover:text-rose-200 hover:underline"
                                                        >
                                                            Ta bort
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                                                    <div>
                                                        <StockQuantityControl
                                                            label={item.name}
                                                            value={item.quantity}
                                                            onSet={(next) => onSetQuantity(item.id, next)}
                                                        />
                                                        {delta !== 0 ? (
                                                            <p className={`m-0 mt-1 text-xs font-semibold ${delta > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                                                                Osparat {delta > 0 ? `+${delta}` : delta}
                                                            </p>
                                                        ) : null}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        aria-pressed={item.counted}
                                                        aria-label={`${item.name}: ${item.counted ? 'räknad' : 'ej räknad'}`}
                                                        onClick={() => onToggleCounted(item.id)}
                                                        className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4] ${item.counted
                                                            ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200'
                                                            : 'border-white/20 bg-white/5 text-slate-300 hover:bg-white/10'}`}
                                                    >
                                                        {item.counted ? '✓ Räknad' : 'Markera räknad'}
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        ))
                    )}
                </>
            )}
        </div>
    );
}
