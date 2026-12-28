import React, { useMemo, useState } from 'react';
import type {
    BahamaAccessoryCategory,
    BahamaAccessoryCondition,
    BahamaAccessoryItem
} from '../../types/contracts';
import {
    BAHAMA_ACCESSORY_CATEGORIES,
    BAHAMA_ACCESSORY_CONDITION_LABELS,
    BAHAMA_ACCESSORY_QUICK_NAMES,
    buildBahamaAccessoryDisplayName,
    formatBahamaAccessorySpecs,
    type BahamaAccessoryDraftInput
} from '../../services/bahamaAccessoryInventory';
import {
    BAHAMA_FRAME_OPTIONS,
    BAHAMA_TEXTILE_OPTION_GROUPS,
    BAHAMA_TYPE_OPTIONS,
    getBahamaGroupedSizeOptions
} from './inventoryOptions';
import { StockQuantityControl } from './StockQuantityControl';

interface BahamaAccessoryStockProps {
    items: BahamaAccessoryItem[];
    cloudItems: BahamaAccessoryItem[];
    onAddItem: (input: BahamaAccessoryDraftInput) => void;
    onUpdateItem: (id: string, updates: BahamaAccessoryDraftInput) => void;
    onSetQuantity: (id: string, value: number) => void;
    onToggleCounted: (id: string) => void;
    onDeleteItem: (item: BahamaAccessoryItem) => void;
}

export function BahamaAccessoryStock({
    items,
    cloudItems,
    onAddItem,
    onUpdateItem,
    onSetQuantity,
    onToggleCounted,
    onDeleteItem
}: BahamaAccessoryStockProps) {
    const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [categoryDraft, setCategoryDraft] = useState<BahamaAccessoryCategory>('hylsor-fotter');
    const [nameDraft, setNameDraft] = useState('');
    const [modelDraft, setModelDraft] = useState('');
    const [sizeDraft, setSizeDraft] = useState('');
    const [textileDraft, setTextileDraft] = useState('');
    const [frameColorDraft, setFrameColorDraft] = useState('');
    const [withValanceDraft, setWithValanceDraft] = useState(false);
    const [conditionDraft, setConditionDraft] = useState<BahamaAccessoryCondition>('new');
    const [quantityDraft, setQuantityDraft] = useState('0');
    const [noteDraft, setNoteDraft] = useState('');

    const [categoryFilter, setCategoryFilter] = useState<'all' | BahamaAccessoryCategory>('all');
    const [modelFilter, setModelFilter] = useState('all');
    const [conditionFilter, setConditionFilter] = useState<'all' | BahamaAccessoryCondition>('all');
    const [searchTerm, setSearchTerm] = useState('');

    const cloudMap = useMemo(() => {
        const map = new Map<string, BahamaAccessoryItem>();
        cloudItems.forEach((item) => map.set(item.id, item));
        return map;
    }, [cloudItems]);

    const groupedSizes = useMemo(
        () => getBahamaGroupedSizeOptions(modelDraft || 'Jumbrella'),
        [modelDraft]
    );

    const previewName = useMemo(
        () => buildBahamaAccessoryDisplayName({
            category: categoryDraft,
            name: nameDraft,
            model: modelDraft,
            size: sizeDraft,
            textile: textileDraft,
            frameColor: frameColorDraft,
            withValance: withValanceDraft
        }),
        [categoryDraft, frameColorDraft, modelDraft, nameDraft, sizeDraft, textileDraft, withValanceDraft]
    );

    const filteredItems = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        return items.filter((item) => {
            if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
            if (modelFilter !== 'all' && item.model !== modelFilter) return false;
            if (conditionFilter !== 'all' && item.condition !== conditionFilter) return false;
            if (!term) return true;
            const haystack = [
                item.name,
                item.model,
                item.size,
                item.textile,
                item.frameColor,
                item.withValance ? 'med kappa' : '',
                BAHAMA_ACCESSORY_CONDITION_LABELS[item.condition],
                item.note
            ].join(' ').toLowerCase();
            return haystack.includes(term);
        });
    }, [categoryFilter, conditionFilter, items, modelFilter, searchTerm]);

    const openCreateForm = (initialCategory?: BahamaAccessoryCategory) => {
        setEditingId(null);
        setCategoryDraft(initialCategory || (categoryFilter === 'all' ? 'hylsor-fotter' : categoryFilter));
        setNameDraft('');
        setModelDraft('');
        setSizeDraft('');
        setTextileDraft('');
        setFrameColorDraft('');
        setWithValanceDraft(false);
        setConditionDraft('new');
        setQuantityDraft('0');
        setNoteDraft('');
        setFormMode('create');
    };

    const openEditForm = (item: BahamaAccessoryItem) => {
        setEditingId(item.id);
        setCategoryDraft(item.category);
        setNameDraft(item.name);
        setModelDraft(item.model);
        setSizeDraft(item.size);
        setTextileDraft(item.textile);
        setFrameColorDraft(item.frameColor);
        setWithValanceDraft(item.withValance);
        setConditionDraft(item.condition);
        setQuantityDraft(String(item.quantity));
        setNoteDraft(item.note);
        setFormMode('edit');
    };

    const openDuplicateForm = (item: BahamaAccessoryItem) => {
        setEditingId(null);
        setCategoryDraft(item.category);
        setNameDraft(item.category === 'textildukar' ? '' : item.name);
        setModelDraft(item.model);
        setSizeDraft(item.size);
        setTextileDraft(item.textile);
        setFrameColorDraft(item.frameColor);
        setWithValanceDraft(item.withValance);
        setConditionDraft(item.condition);
        setQuantityDraft('1');
        setNoteDraft(item.note);
        setFormMode('create');
    };

    const closeForm = () => {
        setFormMode('closed');
        setEditingId(null);
    };

    const handleCategoryChange = (nextCategory: BahamaAccessoryCategory) => {
        setCategoryDraft(nextCategory);
        if (nextCategory === 'textildukar' && !modelDraft) {
            setModelDraft('Jumbrella');
        }
    };

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!previewName) return;

        const payload: BahamaAccessoryDraftInput = {
            category: categoryDraft,
            name: nameDraft.trim(),
            model: modelDraft,
            size: sizeDraft.trim(),
            textile: textileDraft.trim(),
            frameColor: frameColorDraft.trim(),
            withValance: withValanceDraft,
            condition: conditionDraft,
            note: noteDraft.trim()
        };

        if (formMode === 'edit' && editingId) {
            onUpdateItem(editingId, payload);
            closeForm();
            return;
        }

        const parsedQty = /^\d+$/.test(quantityDraft.trim()) ? Number(quantityDraft.trim()) : 0;
        onAddItem({ ...payload, quantity: parsedQty });
        closeForm();
    };

    const visibleGroups = BAHAMA_ACCESSORY_CATEGORIES
        .map((category) => ({
            ...category,
            items: filteredItems.filter((item) => item.category === category.id)
        }))
        .filter((group) => group.items.length > 0);

    const quickNames = BAHAMA_ACCESSORY_QUICK_NAMES[categoryDraft];

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="m-0 text-lg font-semibold text-slate-50">BaHaMa tillbehör</h3>
                    <p className="m-0 mt-1 text-sm text-slate-400">Håll koll på hylsor, textildukar, profilrör och övriga reservdelar separat från QR-märkta parasoller.</p>
                </div>
                {formMode === 'closed' ? (
                    <button
                        type="button"
                        onClick={() => openCreateForm()}
                        className="min-h-11 rounded-lg border border-[#e8e1d4] bg-[#e8e1d4] px-4 py-2 text-sm font-semibold text-[#10161b] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e1d4]"
                    >
                        + Lägg till tillbehör
                    </button>
                ) : null}
            </div>

            {formMode !== 'closed' ? (
                <form
                    onSubmit={handleSubmit}
                    aria-label={formMode === 'edit' ? 'Redigera BaHaMa-tillbehör' : 'Lägg till BaHaMa-tillbehör'}
                    className="space-y-4 rounded-xl border border-[#e8e1d4]/30 bg-[#131b21] p-4"
                >
                    <div className="border-b border-white/10 pb-3">
                        <h4 className="m-0 text-base font-semibold text-slate-50">
                            {formMode === 'edit' ? 'Redigera BaHaMa-tillbehör' : 'Nytt BaHaMa-tillbehör'}
                        </h4>
                    </div>

                    <div>
                        <p className="m-0 mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Kategori</p>
                        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Välj tillbehörskategori">
                            {BAHAMA_ACCESSORY_CATEGORIES.map((category) => {
                                const selected = categoryDraft === category.id;
                                return (
                                    <button
                                        key={category.id}
                                        type="button"
                                        role="radio"
                                        aria-checked={selected}
                                        onClick={() => handleCategoryChange(category.id)}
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

                    {categoryDraft !== 'textildukar' && quickNames.length > 0 ? (
                        <div>
                            <p className="m-0 mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Snabbval</p>
                            <div className="flex flex-wrap gap-1.5">
                                {quickNames.map((quickName) => (
                                    <button
                                        key={quickName}
                                        type="button"
                                        onClick={() => setNameDraft(quickName)}
                                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${nameDraft === quickName
                                            ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200'
                                            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:bg-white/10'}`}
                                    >
                                        {quickName}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : null}

                    {categoryDraft === 'textildukar' ? (
                        <div className="grid gap-3 md:grid-cols-3">
                            <label className="flex flex-col gap-1.5 text-sm">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Modell</span>
                                <select
                                    value={modelDraft}
                                    onChange={(event) => {
                                        setModelDraft(event.target.value);
                                        setSizeDraft('');
                                    }}
                                    className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                                >
                                    <option value="">Välj modell</option>
                                    {BAHAMA_TYPE_OPTIONS.map((model) => (
                                        <option key={model} value={model}>{model}</option>
                                    ))}
                                </select>
                            </label>

                            <label className="flex flex-col gap-1.5 text-sm">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Storlek</span>
                                <select
                                    value={sizeDraft}
                                    onChange={(event) => setSizeDraft(event.target.value)}
                                    className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                                >
                                    <option value="">Välj storlek</option>
                                    {groupedSizes.map((group) => (
                                        group.label ? (
                                            <optgroup key={group.label} label={group.label}>
                                                {group.options.map((option) => (
                                                    <option key={option} value={option}>{option}</option>
                                                ))}
                                            </optgroup>
                                        ) : (
                                            group.options.map((option) => (
                                                <option key={option} value={option}>{option}</option>
                                            ))
                                        )
                                    ))}
                                </select>
                            </label>

                            <label className="flex flex-col gap-1.5 text-sm">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Textil / färg</span>
                                <select
                                    value={textileDraft}
                                    onChange={(event) => setTextileDraft(event.target.value)}
                                    className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                                >
                                    <option value="">Välj textilfärg</option>
                                    {BAHAMA_TEXTILE_OPTION_GROUPS.map((group) => (
                                        <optgroup key={group.label} label={group.label}>
                                            {group.options.map((option) => (
                                                <option key={option} value={option}>{option}</option>
                                            ))}
                                        </optgroup>
                                    ))}
                                </select>
                            </label>

                            <label className="flex items-center gap-2.5 text-sm text-slate-200 md:col-span-3">
                                <input
                                    type="checkbox"
                                    checked={withValanceDraft}
                                    onChange={(event) => setWithValanceDraft(event.target.checked)}
                                    className="h-4 w-4 accent-[#e8e1d4]"
                                />
                                <span>Med kappa</span>
                            </label>
                        </div>
                    ) : null}

                    {categoryDraft === 'profilror' ? (
                        <div className="grid gap-3 md:grid-cols-3">
                            <label className="flex flex-col gap-1.5 text-sm">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Artikelnamn</span>
                                <input
                                    type="text"
                                    value={nameDraft}
                                    onChange={(event) => setNameDraft(event.target.value)}
                                    placeholder={previewName || 't.ex. Profilrör'}
                                    className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4]"
                                />
                            </label>

                            <label className="flex flex-col gap-1.5 text-sm">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Modell</span>
                                <select
                                    value={modelDraft}
                                    onChange={(event) => setModelDraft(event.target.value)}
                                    className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                                >
                                    <option value="">Alla / ej specificerad</option>
                                    {BAHAMA_TYPE_OPTIONS.map((model) => (
                                        <option key={model} value={model}>{model}</option>
                                    ))}
                                </select>
                            </label>

                            <div className="flex flex-col gap-1.5 text-sm">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">RAL-färg</span>
                                <div className="flex items-center gap-2">
                                    {BAHAMA_FRAME_OPTIONS.map((ral) => (
                                        <button
                                            key={ral}
                                            type="button"
                                            onClick={() => setFrameColorDraft(ral)}
                                            className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors ${frameColorDraft === ral
                                                ? 'border-[#e8e1d4] bg-[#e8e1d4] text-[#10161b]'
                                                : 'border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/10'}`}
                                        >
                                            RAL {ral}
                                        </button>
                                    ))}
                                    <input
                                        type="text"
                                        aria-label="Annan RAL-färg"
                                        value={frameColorDraft}
                                        onChange={(event) => setFrameColorDraft(event.target.value)}
                                        placeholder="Annan"
                                        className="min-h-11 w-full min-w-0 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4]"
                                    />
                                </div>
                            </div>
                        </div>
                    ) : null}

                    {categoryDraft === 'hylsor-fotter' || categoryDraft === 'ovrigt' ? (
                        <div className="grid gap-3 md:grid-cols-3">
                            <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Artikelnamn</span>
                                <input
                                    type="text"
                                    value={nameDraft}
                                    onChange={(event) => setNameDraft(event.target.value)}
                                    placeholder={categoryDraft === 'hylsor-fotter' ? 't.ex. Gjuthylsa, Fot 0451, Tipping Base' : 't.ex. Hängränna 4x4, Skyddsfodral'}
                                    className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4]"
                                />
                            </label>

                            <label className="flex flex-col gap-1.5 text-sm">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Modell (valfritt)</span>
                                <select
                                    value={modelDraft}
                                    onChange={(event) => setModelDraft(event.target.value)}
                                    className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                                >
                                    <option value="">Alla / ej specificerad</option>
                                    {BAHAMA_TYPE_OPTIONS.map((model) => (
                                        <option key={model} value={model}>{model}</option>
                                    ))}
                                </select>
                            </label>

                            {categoryDraft === 'ovrigt' ? (
                                <label className="flex flex-col gap-1.5 text-sm">
                                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Storlek (valfritt)</span>
                                    <input
                                        type="text"
                                        value={sizeDraft}
                                        onChange={(event) => setSizeDraft(event.target.value)}
                                        placeholder="t.ex. 4x4 Kvadrat"
                                        className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4]"
                                    />
                                </label>
                            ) : null}
                        </div>
                    ) : null}

                    {categoryDraft === 'textildukar' ? (
                        <label className="flex flex-col gap-1.5 text-sm">
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Eget namn (valfritt – fylls i automatiskt)</span>
                            <input
                                type="text"
                                value={nameDraft}
                                onChange={(event) => setNameDraft(event.target.value)}
                                placeholder={previewName || 'Textilduk'}
                                className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4]"
                            />
                        </label>
                    ) : null}

                    <div className="grid gap-3 md:grid-cols-[auto_120px_minmax(0,1fr)] md:items-end">
                        <div>
                            <p className="m-0 mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Skick</p>
                            <div className="flex gap-2" role="radiogroup" aria-label="Välj skick">
                                {(['new', 'used'] as const).map((cond) => (
                                    <button
                                        key={cond}
                                        type="button"
                                        role="radio"
                                        aria-checked={conditionDraft === cond}
                                        onClick={() => setConditionDraft(cond)}
                                        className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors ${conditionDraft === cond
                                            ? cond === 'used'
                                                ? 'border-amber-300/60 bg-amber-400/20 text-amber-100'
                                                : 'border-[#e8e1d4] bg-[#e8e1d4] text-[#10161b]'
                                            : 'border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/10'}`}
                                    >
                                        {BAHAMA_ACCESSORY_CONDITION_LABELS[cond]}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {formMode === 'create' ? (
                            <label className="flex flex-col gap-1.5 text-sm">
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

                        <label className="flex flex-col gap-1.5 text-sm">
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Plats / anteckning (valfritt)</span>
                            <input
                                type="text"
                                value={noteDraft}
                                onChange={(event) => setNoteDraft(event.target.value)}
                                placeholder="t.ex. Hylla A2, låda 4 eller kartong"
                                className="min-h-11 rounded-lg border border-white/15 bg-[#0c1217] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4]"
                            />
                        </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <p className="m-0 text-xs text-slate-400">
                            {previewName ? <>Sparad benämning: <strong className="text-slate-200">{previewName}</strong></> : 'Ange artikelnamn eller välj egenskaper ovan.'}
                        </p>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={closeForm}
                                className="min-h-10 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-white/10"
                            >
                                Avbryt
                            </button>
                            <button
                                type="submit"
                                disabled={!previewName}
                                className="min-h-10 rounded-lg border border-emerald-400/40 bg-emerald-500 px-4 py-2 text-sm font-bold text-[#08150f] transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                {formMode === 'edit' ? 'Uppdatera tillbehör' : 'Lägg till'}
                            </button>
                        </div>
                    </div>
                </form>
            ) : null}

            {items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-[#131b21] p-8 text-center">
                    <p className="m-0 text-base font-semibold text-slate-100">Inga BaHaMa-tillbehör inlagda ännu</p>
                    <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-400">
                        Lägg till hylsor, textildukar, profilrör och övriga tillbehör med modell, storlek, textilfärg och skick så blir de lätta att hitta och inventera.
                    </p>
                    {formMode === 'closed' ? (
                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                            <button
                                type="button"
                                onClick={() => openCreateForm('hylsor-fotter')}
                                className="min-h-10 rounded-lg border border-[#e8e1d4] bg-[#e8e1d4] px-3.5 py-2 text-xs font-semibold text-[#10161b] hover:bg-white"
                            >
                                + Lägg till hylsa / fot
                            </button>
                            <button
                                type="button"
                                onClick={() => openCreateForm('textildukar')}
                                className="min-h-10 rounded-lg border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-white/10"
                            >
                                + Lägg till textilduk
                            </button>
                            <button
                                type="button"
                                onClick={() => openCreateForm('profilror')}
                                className="min-h-10 rounded-lg border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-white/10"
                            >
                                + Lägg till profilrör
                            </button>
                        </div>
                    ) : null}
                </div>
            ) : (
                <>
                    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#131b21] p-3">
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrera BaHaMa-tillbehörskategori">
                            <button
                                type="button"
                                onClick={() => setCategoryFilter('all')}
                                className={`min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${categoryFilter === 'all'
                                    ? 'border-[#e8e1d4] bg-[#e8e1d4] text-[#10161b]'
                                    : 'border-white/10 bg-[#19242b] text-slate-300 hover:bg-white/10'}`}
                            >
                                Alla ({items.length})
                            </button>
                            {BAHAMA_ACCESSORY_CATEGORIES.map((category) => {
                                const count = items.filter((item) => item.category === category.id).length;
                                return (
                                    <button
                                        key={category.id}
                                        type="button"
                                        onClick={() => setCategoryFilter(category.id)}
                                        className={`min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${categoryFilter === category.id
                                            ? 'border-[#e8e1d4] bg-[#e8e1d4] text-[#10161b]'
                                            : 'border-white/10 bg-[#19242b] text-slate-300 hover:bg-white/10'}`}
                                    >
                                        {category.label} ({count})
                                    </button>
                                );
                            })}
                        </div>

                        <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_170px_150px]">
                            <input
                                type="search"
                                value={searchTerm}
                                onChange={(event) => setSearchTerm(event.target.value)}
                                placeholder="Sök namn, storlek, textilfärg (t.ex. mushroom), RAL eller plats"
                                aria-label="Sök bland BaHaMa-tillbehör"
                                className="min-h-9 rounded-lg border border-white/10 bg-[#0c1217] px-3 py-1.5 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#e8e1d4]"
                            />
                            <select
                                value={modelFilter}
                                onChange={(event) => setModelFilter(event.target.value)}
                                aria-label="Filtrera på BaHaMa-modell"
                                className="min-h-9 rounded-lg border border-white/10 bg-[#0c1217] px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                            >
                                <option value="all">Alla modeller</option>
                                {BAHAMA_TYPE_OPTIONS.map((model) => (
                                    <option key={model} value={model}>{model}</option>
                                ))}
                            </select>
                            <select
                                value={conditionFilter}
                                onChange={(event) => setConditionFilter(event.target.value as 'all' | BahamaAccessoryCondition)}
                                aria-label="Filtrera på skick"
                                className="min-h-9 rounded-lg border border-white/10 bg-[#0c1217] px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                            >
                                <option value="all">Alla skick</option>
                                <option value="new">Ny</option>
                                <option value="used">Begagnad</option>
                            </select>
                        </div>
                    </div>

                    {visibleGroups.length === 0 ? (
                        <div className="rounded-xl border border-white/10 bg-[#131b21] p-6 text-center text-sm text-slate-400">
                            Inga BaHaMa-tillbehör matchar det valda filtret.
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
                                        const specs = formatBahamaAccessorySpecs(item);
                                        return (
                                            <div key={item.id} className="flex flex-col gap-3 rounded-lg border border-white/[0.07] bg-[#19242b] p-3 md:flex-row md:items-center md:justify-between">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <p className="m-0 text-sm font-semibold text-slate-100">{item.name}</p>
                                                        {isNew ? (
                                                            <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">Ny (osparad)</span>
                                                        ) : null}
                                                    </div>
                                                    {specs.length > 0 ? (
                                                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                                                            {specs.map((spec) => (
                                                                <span
                                                                    key={spec}
                                                                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${spec === BAHAMA_ACCESSORY_CONDITION_LABELS.used
                                                                        ? 'border border-amber-400/30 bg-amber-400/10 text-amber-200'
                                                                        : 'border border-white/10 bg-white/[0.05] text-slate-300'}`}
                                                                >
                                                                    {spec}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : null}
                                                    {item.note ? (
                                                        <p className="m-0 mt-1 text-xs text-slate-400">{item.note}</p>
                                                    ) : null}
                                                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                                                        <span className={item.counted ? 'font-semibold text-emerald-300' : 'text-slate-400'}>
                                                            {item.counted ? 'Räknad' : 'Återstår'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => openDuplicateForm(item)}
                                                            className="font-medium text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
                                                        >
                                                            Duplicera
                                                        </button>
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
