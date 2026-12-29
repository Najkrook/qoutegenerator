import React, { useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { notifyError } from '../../services/notificationService';
import {
    findNextEmptyBahamaStorageSlot,
    formatBahamaStorageLocation,
    getNextBahamaInventoryId,
    parseBahamaStorageLocation,
    type BahamaRackNumber,
    type BahamaStorageGrouping,
    type BahamaStorageLocation
} from '../../services/bahamaStorageLocation';
import type { BahamaInventoryV2Item } from '../../types/contracts';
import {
    BahamaItemFormFields,
    createBlankBahamaItem,
    validateBahamaItemDraft
} from './BahamaItemFormFields';

interface BahamaCreateDialogProps {
    initialLocation: BahamaStorageLocation | null;
    defaultRack: BahamaRackNumber;
    existingIds: string[];
    grouping: BahamaStorageGrouping;
    onAdd: (item: BahamaInventoryV2Item) => void;
    onClose: () => void;
}

export function BahamaCreateDialog({
    initialLocation,
    defaultRack,
    existingIds,
    grouping,
    onAdd,
    onClose
}: BahamaCreateDialogProps) {
    const [formData, setFormData] = useState<BahamaInventoryV2Item>(() => (
        createBlankBahamaItem({
            id: getNextBahamaInventoryId(existingIds),
            type: 'Jumbrella',
            location: initialLocation ? formatBahamaStorageLocation(initialLocation) : ''
        })
    ));
    const [addedCount, setAddedCount] = useState(0);

    const submitDraft = (mode: 'close' | 'another') => {
        const { item: trimmed, error } = validateBahamaItemDraft(formData, {
            existingIds,
            previousId: null,
            grouping
        });

        if (error) {
            notifyError(error);
            return;
        }

        onAdd(trimmed);

        if (mode === 'close') {
            onClose();
            return;
        }

        const nextExistingIds = [...existingIds, trimmed.id];
        const parsedLocation = parseBahamaStorageLocation(trimmed.location);
        let nextLocation = trimmed.location;

        if (parsedLocation) {
            const nextEmptySlot = findNextEmptyBahamaStorageSlot(
                grouping,
                parsedLocation.rack,
                parsedLocation,
                parsedLocation
            );
            nextLocation = nextEmptySlot ? formatBahamaStorageLocation(nextEmptySlot) : '';
        }

        setAddedCount((count) => count + 1);
        setFormData(createBlankBahamaItem({
            id: getNextBahamaInventoryId(nextExistingIds),
            type: trimmed.type,
            size: trimmed.size,
            status: trimmed.status,
            location: nextLocation,
            properties: { ...trimmed.properties },
            ...(trimmed.manualValueSek !== undefined ? { manualValueSek: trimmed.manualValueSek } : {}),
            comment: ''
        }));
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        submitDraft('close');
    };

    const description = addedCount > 0
        ? `${addedCount} ${addedCount === 1 ? 'artikel tillagd' : 'artiklar tillagda'} i den här omgången`
        : initialLocation
            ? formatBahamaStorageLocation(initialLocation)
            : 'Fyll i egenskaper och lägg till i väntande ändringar.';

    return (
        <Modal
            title="Ny BaHaMa-artikel"
            description={description}
            onClose={onClose}
            maxWidthClassName="max-w-2xl"
            footer={(
                <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button onClick={onClose}>Avbryt</Button>
                    <Button onClick={() => submitDraft('another')}>
                        Lägg till &amp; skapa en till
                    </Button>
                    <Button variant="primary" type="submit" form="bahama-create-form">
                        Lägg till
                    </Button>
                </div>
            )}
        >
            <form id="bahama-create-form" onSubmit={handleSubmit} className="p-5 sm:p-6">
                <BahamaItemFormFields
                    formData={formData}
                    onChange={setFormData}
                    disabled={false}
                    surface="modal"
                    grouping={grouping}
                    defaultRack={initialLocation?.rack || defaultRack}
                />
            </form>
        </Modal>
    );
}
