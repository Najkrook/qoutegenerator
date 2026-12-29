import React, { useEffect, useState, type FormEvent } from 'react';
import { notifyError } from '../../services/notificationService';
import type { BahamaInventoryV2Item, InventoryItemModalProps } from '../../types/contracts';
import {
    BahamaItemFormFields,
    createBlankBahamaItem,
    validateBahamaItemDraft
} from './BahamaItemFormFields';

export function InventoryItemModal({
    item,
    mode,
    existingIds,
    grouping,
    defaultRack = 1,
    onSave,
    onDelete,
    onCancel
}: InventoryItemModalProps) {
    const [formData, setFormData] = useState<BahamaInventoryV2Item>(() => item || createBlankBahamaItem());
    const isCreate = mode === 'create';
    const canEdit = mode === 'create' || mode === 'edit';

    useEffect(() => {
        setFormData(item || createBlankBahamaItem());
    }, [item, mode]);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const previousId = item?.id || null;
        const { item: trimmed, error } = validateBahamaItemDraft(formData, {
            existingIds,
            previousId,
            grouping,
            currentItemQrId: item?.qrId || null
        });

        if (error) {
            notifyError(error);
            return;
        }

        onSave(trimmed, previousId);
    };

    if (!item && mode === 'view') {
        return (
            <aside className="flex min-h-0 flex-col rounded-lg border border-white/10 bg-[#10161b] p-5">
                <div className="mb-5">
                    <h3 className="m-0 text-lg font-semibold text-slate-100">Inspektör</h3>
                    <p className="m-0 mt-1 text-sm text-slate-500">Välj en rad eller skapa en ny artikel.</p>
                </div>
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-white/10 text-center text-sm text-slate-500">
                    Ingen artikel vald
                </div>
            </aside>
        );
    }

    return (
        <aside className="flex min-h-0 shrink-0 flex-col rounded-lg border border-white/10 bg-[#10161b]">
            <div className="border-b border-white/10 px-5 py-4">
                <p className="m-0 text-[11px] font-semibold uppercase text-slate-500">Inspektör</p>
                <h3 className="m-0 mt-1 text-lg font-semibold text-slate-100">
                    {isCreate ? 'Ny BaHaMa-artikel' : formData.id || 'BaHaMa-artikel'}
                </h3>
            </div>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    <BahamaItemFormFields
                        formData={formData}
                        onChange={setFormData}
                        disabled={!canEdit}
                        surface="inspector"
                        grouping={grouping}
                        defaultRack={defaultRack}
                        currentItemQrId={item?.qrId || null}
                        autoFocusId={isCreate}
                    />
                </div>

                <div className="sticky bottom-0 z-10 border-t border-white/10 bg-[#10161b] p-5">
                    <div className="flex gap-2">
                        {!isCreate && item ? (
                            <button
                                type="button"
                                onClick={() => onDelete(item)}
                                className="rounded-md border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm font-semibold text-rose-200 transition-colors hover:bg-rose-400/20"
                            >
                                Ta bort
                            </button>
                        ) : null}
                        <button
                            type="button"
                            onClick={onCancel}
                            className="ml-auto rounded-md border border-white/10 bg-transparent px-3 py-2 text-sm font-semibold text-slate-300 transition-colors hover:bg-white/5"
                        >
                            Avbryt
                        </button>
                        <button
                            type="submit"
                            className="rounded-md border border-[#e8e1d4] bg-[#e8e1d4] px-4 py-2 text-sm font-semibold text-[#11171c] transition-colors hover:bg-white"
                        >
                            Spara
                        </button>
                    </div>
                </div>
            </form>
        </aside>
    );
}
