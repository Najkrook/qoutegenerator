import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuote } from '../store/QuoteContext';
import { useAuth } from '../store/AuthContext';
import { db, doc, getDoc } from '../services/firebase';
import { InventoryTable } from '../components/features/InventoryTable';
import { ClickitupStockGrid } from '../components/features/ClickitupStockGrid';
import { ClickitupAccessoryStock } from '../components/features/ClickitupAccessoryStock';
import { ClickitupInventoryValueDashboard } from '../components/features/ClickitupInventoryValueDashboard';
import { BahamaInventoryValueDashboard } from '../components/features/BahamaInventoryValueDashboard';
import { OtherInventoryStock } from '../components/features/OtherInventoryStock';
import { BahamaAccessoryStock } from '../components/features/BahamaAccessoryStock';
import { InventoryItemModal } from '../components/features/InventoryItemModal';
import { PendingChangesPanel } from '../components/features/PendingChangesPanel';
import {
    BahamaRackDetail,
    BahamaStorageMap,
    BahamaStorageSidebar,
    type BahamaStorageFocusRequest
} from '../components/features/BahamaStorageMap';
import { BahamaMoveDialog } from '../components/features/BahamaMoveDialog';
import { BahamaCreateDialog } from '../components/features/BahamaCreateDialog';
import {
    BAHAMA_INVENTORY_STATUSES,
    cloneInventoryData,
    createDefaultInventoryData,
    normalizeStoredInventoryData
} from './inventoryData';
import {
    confirmAction,
    confirmChoiceAction,
    notifyError,
    notifySuccess
} from '../services/notificationService';
import { getErrorMessage } from '../utils/runtime';
import { useInventoryWorkflow } from '../services/useInventoryWorkflow';
import {
    formatClickitupCountKeyLabel,
    getClickitupCountProgressBreakdown,
    seedMissingClickitupAccessories,
    setClickitupAccessoryQuantity,
    setClickitupSizeQuantity,
    toggleClickitupCounted,
    toggleClickitupFieldCounted
} from '../services/clickitupInventory';
import {
    clearClickitupInventoryDraft,
    createClickitupDraftSnapshot,
    readClickitupInventoryDraft,
    restoreClickitupInventoryDraft,
    writeClickitupInventoryDraft
} from '../services/clickitupInventoryDraft';
import {
    addBahamaAccessoryItem,
    getBahamaAccessoryCountProgress,
    removeBahamaAccessoryItem,
    resetBahamaAccessoryCounted,
    setBahamaAccessoryQuantity,
    toggleBahamaAccessoryCounted,
    updateBahamaAccessoryItem,
    type BahamaAccessoryDraftInput
} from '../services/bahamaAccessoryInventory';
import {
    addOtherInventoryItem,
    getOtherInventoryCountProgress,
    removeOtherInventoryItem,
    resetOtherInventoryCounted,
    setOtherInventoryItemQuantity,
    toggleOtherInventoryItemCounted,
    updateOtherInventoryItem,
    type OtherInventoryItemInput
} from '../services/otherInventory';
import {
    formatBahamaStorageLocation,
    groupBahamaInventoryByStorageLocation,
    parseBahamaStorageLocation,
    type BahamaRackNumber,
    type BahamaStorageGrouping,
    type BahamaStorageLocation
} from '../services/bahamaStorageLocation';
import {
    planBahamaInventoryMove,
    undoBahamaInventoryMove
} from '../services/bahamaInventoryMove';
import {
    getInventoryRouteSearch,
    getClickitupInventoryRouteSearch,
    getOtherInventoryRouteSearch,
    readClickitupInventoryRoute,
    readInventoryRouteState,
    type InventoryView
} from '../navigation/inventoryLinks';
import type {
    BahamaAccessoryItem,
    BahamaInventoryStatus,
    BahamaInventoryV2Item,
    ClickitupFieldKey,
    InventoryData,
    InventoryManagerProps,
    OtherInventoryCategory,
    OtherInventoryItem
} from '../types/contracts';

type InspectorMode = 'view' | 'create' | 'edit';

interface InventoryViewTabsProps {
    view: InventoryView;
    accessoryCount: number;
    onChange: (view: 'map' | 'list' | 'accessories') => void;
}

const DEFAULT_INVENTORY_DATA: InventoryData = createDefaultInventoryData();

const STATUS_LABELS: Record<BahamaInventoryStatus, string> = {
    available: 'Tillgänglig',
    reserved: 'Reserverad',
    'needs-review': 'Kontroll',
    used: 'Begagnad',
    sold: 'Såld'
};

function InventoryViewTabs({ view, accessoryCount, onChange }: InventoryViewTabsProps) {
    return (
        <div className="inline-flex overflow-hidden rounded-lg border border-white/15 bg-[#10171c]" role="tablist" aria-label="Visningsläge för BaHaMa-lagret">
            <button
                type="button"
                role="tab"
                aria-selected={view !== 'list' && view !== 'accessories'}
                onClick={() => onChange('map')}
                className={`min-w-28 px-4 py-2.5 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f0dfc2] ${view !== 'list' && view !== 'accessories' ? 'bg-[#eadfce] text-[#17130f]' : 'text-slate-300 hover:bg-white/5'}`}
            >
                Lagerkarta
            </button>
            <button
                type="button"
                role="tab"
                aria-selected={view === 'list'}
                onClick={() => onChange('list')}
                className={`min-w-24 border-l border-white/10 px-4 py-2.5 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f0dfc2] ${view === 'list' ? 'bg-[#eadfce] text-[#17130f]' : 'text-slate-300 hover:bg-white/5'}`}
            >
                Lista
            </button>
            <button
                type="button"
                role="tab"
                aria-selected={view === 'accessories'}
                onClick={() => onChange('accessories')}
                className={`min-w-28 border-l border-white/10 px-4 py-2.5 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f0dfc2] ${view === 'accessories' ? 'bg-[#eadfce] text-[#17130f]' : 'text-slate-300 hover:bg-white/5'}`}
            >
                Tillbehör{accessoryCount > 0 ? ` (${accessoryCount})` : ''}
            </button>
        </div>
    );
}

function getStoragePresentation(items: BahamaInventoryV2Item[]): {
    grouping: BahamaStorageGrouping;
    error: string | null;
} {
    try {
        return {
            grouping: groupBahamaInventoryByStorageLocation(items),
            error: null
        };
    } catch (error) {
        return {
            grouping: {
                ...groupBahamaInventoryByStorageLocation([]),
                unplacedItems: items
            },
            error: getErrorMessage(error, 'Lagerplatserna kunde inte grupperas.')
        };
    }
}

function getSafeInventoryData(inventoryData: InventoryData | undefined): InventoryData {
    return normalizeStoredInventoryData({
        ...DEFAULT_INVENTORY_DATA,
        ...(inventoryData || {})
    });
}

function sortBahamaItems(items: BahamaInventoryV2Item[]): BahamaInventoryV2Item[] {
    return [...items].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' }));
}

function getSearchBlob(item: BahamaInventoryV2Item): string {
    return [
        item.id,
        item.type,
        item.size,
        STATUS_LABELS[item.status],
        item.status,
        item.location,
        item.properties.stativ,
        item.properties.textil,
        item.properties.fot,
        item.properties.belysning,
        item.properties.varme,
        item.comment
    ].join(' ').toLowerCase();
}

function getUserEmail(user: { email?: string | null } | null): string {
    return user?.email || 'unknown';
}

function getUserUid(user: { uid?: string | null } | null): string {
    return user?.uid || '';
}

export function InventoryManager(_props: InventoryManagerProps) {
    const { state, dispatch } = useQuote();
    const { user } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | BahamaInventoryStatus>('all');
    const [sizeFilter, setSizeFilter] = useState('all');
    const [selectedBahamaQrId, setSelectedBahamaQrId] = useState<string | null>(null);
    const [inspectorMode, setInspectorMode] = useState<InspectorMode>('view');
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [draggingBahamaQrId, setDraggingBahamaQrId] = useState<string | null>(null);
    const [moveDialogQrId, setMoveDialogQrId] = useState<string | null>(null);
    const [createDialogState, setCreateDialogState] = useState<{
        initialLocation: BahamaStorageLocation | null;
    } | null>(null);
    const [storageFocusRequest, setStorageFocusRequest] = useState<BahamaStorageFocusRequest | null>(null);
    const storageFocusSequence = useRef(0);
    const dropHandledRef = useRef(false);
    const inspectorAnchorRef = useRef<HTMLDivElement | null>(null);

    const inventoryData = useMemo(() => getSafeInventoryData(state.inventoryData), [state.inventoryData]);
    const cloudInventoryData = useMemo(() => getSafeInventoryData(state.cloudInventoryData), [state.cloudInventoryData]);
    const { changes, isSaving, save, moveHistory, setMoveHistory } = useInventoryWorkflow({
        inventory: inventoryData,
        baseline: cloudInventoryData,
        updateDraft: (payload) => dispatch({ type: 'SET_INVENTORY_DATA', payload }),
        updateBaseline: (payload) => dispatch({ type: 'SET_CLOUD_INVENTORY_DATA', payload })
    });
    const bahamaItems = inventoryData.bahamaV2 || [];
    const bahamaAccessories = inventoryData.bahamaAccessories || [];
    const cloudBahamaAccessories = cloudInventoryData.bahamaAccessories || [];
    const bahamaAccessoryProgress = getBahamaAccessoryCountProgress(bahamaAccessories);
    const sortedBahamaItems = useMemo(() => sortBahamaItems(bahamaItems), [bahamaItems]);
    const selectedItem = useMemo(
        () => sortedBahamaItems.find((item) => item.qrId === selectedBahamaQrId) || null,
        [selectedBahamaQrId, sortedBahamaItems]
    );
    const moveDialogItem = useMemo(
        () => sortedBahamaItems.find((item) => item.qrId === moveDialogQrId) || null,
        [moveDialogQrId, sortedBahamaItems]
    );
    const inventoryRoute = readInventoryRouteState(searchParams);
    const clickitupRoute = readClickitupInventoryRoute(searchParams);
    const activeLine = clickitupRoute.line;
    const countBreakdown = getClickitupCountProgressBreakdown(inventoryData.clickitupCounted, inventoryData.clickitup);
    const countProgress = countBreakdown.total;
    const otherItems = inventoryData.otherItems || [];
    const cloudOtherItems = cloudInventoryData.otherItems || [];
    const otherCountProgress = getOtherInventoryCountProgress(otherItems);
    const storagePresentation = useMemo(
        () => getStoragePresentation(sortedBahamaItems),
        [sortedBahamaItems]
    );
    const selectedRack = storagePresentation.grouping.racks.find((rack) => rack.rack === inventoryRoute.rack)
        || storagePresentation.grouping.racks[0];

    const sizeOptions = useMemo(() => {
        const sizes = new Set<string>();
        sortedBahamaItems.forEach((item) => {
            if (item.size) {
                sizes.add(item.size);
            }
        });
        return Array.from(sizes).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    }, [sortedBahamaItems]);

    const filteredBahamaItems = useMemo(() => {
        const lowerTerm = searchTerm.trim().toLowerCase();
        return sortedBahamaItems.filter((item) => {
            if (statusFilter !== 'all' && item.status !== statusFilter) {
                return false;
            }
            if (sizeFilter !== 'all' && item.size !== sizeFilter) {
                return false;
            }
            if (!lowerTerm) {
                return true;
            }
            return getSearchBlob(item).includes(lowerTerm);
        });
    }, [searchTerm, sizeFilter, sortedBahamaItems, statusFilter]);

    const changesPending = changes.length > 0;

    const navigateInventory = (view: InventoryView, rack: BahamaRackNumber = inventoryRoute.rack) => {
        setSearchParams(new URLSearchParams(getInventoryRouteSearch(view, rack)));
    };

    const navigateClickitup = (tab: 'sections' | 'accessories' = 'sections') => {
        setSearchParams(new URLSearchParams(getClickitupInventoryRouteSearch(tab)));
    };

    const navigateOther = () => {
        setSearchParams(new URLSearchParams(getOtherInventoryRouteSearch()));
    };

    const loadInventory = useCallback(async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            const docRef = doc(db, 'stock', 'main_inventory');
            const docSnap = await getDoc(docRef);
            const rawInventory = docSnap.exists() ? docSnap.data() : null;
            const loadedInventory = rawInventory
                ? normalizeStoredInventoryData(rawInventory)
                : createDefaultInventoryData();
            let workingInventory = seedMissingClickitupAccessories(cloneInventoryData(loadedInventory), rawInventory);
            const localDraft = readClickitupInventoryDraft(user?.uid);
            if (localDraft) {
                const recovery = restoreClickitupInventoryDraft(loadedInventory, localDraft);
                const resumedInventory = restoreClickitupInventoryDraft(workingInventory, localDraft).inventory;
                const hasConflict = recovery.conflicts.length > 0;
                const conflictLabels = recovery.conflicts.slice(0, 3).map((item) => formatClickitupCountKeyLabel(item));
                const choice = await confirmChoiceAction({
                    title: hasConflict ? 'Molnlagret har ändrats' : 'Återuppta inventering?',
                    message: hasConflict
                        ? `${recovery.conflicts.length} av dina ändrade rader har också ändrats i molnet (${conflictLabels.join(', ')}${recovery.conflicts.length > 3 ? ' med flera' : ''}). Om du återupptar används dina lokala värden för dessa rader; övriga molnändringar behålls.`
                        : 'Det finns osparade ClickitUp-ändringar på den här enheten. Vill du fortsätta där du slutade?',
                    confirmText: 'Återuppta lokalt',
                    cancelText: 'Använd molnlagret',
                    tone: hasConflict ? 'danger' : 'neutral'
                });
                if (choice === 'confirm') workingInventory = resumedInventory;
                else clearClickitupInventoryDraft(user?.uid);
            }

            dispatch({ type: 'SET_CLOUD_INVENTORY_DATA', payload: cloneInventoryData(loadedInventory) });
            dispatch({ type: 'SET_INVENTORY_DATA', payload: cloneInventoryData(workingInventory) });
            setMoveHistory([]);
        } catch (err) {
            console.error('Failed to load Firestore inventory:', err);
            setLoadError(getErrorMessage(err, 'Kunde inte läsa lagersaldot.'));
        } finally {
            setIsLoading(false);
        }
    }, [dispatch, user?.uid]);

    useEffect(() => {
        void loadInventory();
    }, [loadInventory]);

    useEffect(() => {
        if (isLoading || loadError) return;
        writeClickitupInventoryDraft(
            user?.uid,
            createClickitupDraftSnapshot(cloudInventoryData),
            createClickitupDraftSnapshot(inventoryData)
        );
    }, [cloudInventoryData, inventoryData, isLoading, loadError, user?.uid]);

    useEffect(() => {
        if (inspectorMode === 'create') {
            return;
        }
        if (selectedBahamaQrId && sortedBahamaItems.some((item) => item.qrId === selectedBahamaQrId)) {
            return;
        }
        setSelectedBahamaQrId(sortedBahamaItems[0]?.qrId || null);
        setInspectorMode(sortedBahamaItems[0] ? 'edit' : 'view');
    }, [inspectorMode, selectedBahamaQrId, sortedBahamaItems]);

    const replaceBahamaItems = (items: BahamaInventoryV2Item[]) => {
        dispatch({
            type: 'SET_INVENTORY_DATA',
            payload: {
                ...inventoryData,
                bahamaV2: sortBahamaItems(items)
            }
        });
    };

    const handleSelectItem = (item: BahamaInventoryV2Item) => {
        setSelectedBahamaQrId(item.qrId);
        setInspectorMode('edit');
    };

    const handleJumpToBahamaItem = (qrId: string) => {
        const targetItem = sortedBahamaItems.find((item) => item.qrId === qrId);
        if (!targetItem) {
            return;
        }

        setSelectedBahamaQrId(targetItem.qrId);
        setInspectorMode('edit');

        if (inventoryRoute.view === 'list') {
            if (!filteredBahamaItems.some((item) => item.qrId === targetItem.qrId)) {
                setSearchTerm('');
                setStatusFilter('all');
                setSizeFilter('all');
            }
            window.requestAnimationFrame(() => {
                const rowElement = document.querySelector(`[data-inventory-row-qr-id="${targetItem.qrId}"]`);
                if (rowElement && typeof rowElement.scrollIntoView === 'function') {
                    rowElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                } else {
                    inspectorAnchorRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
                }
            });
            return;
        }

        const parsedLocation = parseBahamaStorageLocation(targetItem.location);
        if (parsedLocation) {
            navigateInventory('rack', parsedLocation.rack);
        }
        window.requestAnimationFrame(() => {
            inspectorAnchorRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        });
    };

    const requestStorageFocus = (qrId: string) => {
        storageFocusSequence.current += 1;
        setStorageFocusRequest({ qrId, sequence: storageFocusSequence.current });
    };

    const handleCreateItem = () => {
        setCreateDialogState({ initialLocation: null });
    };

    const handleOpenCreateAtSlot = (location: BahamaStorageLocation) => {
        setCreateDialogState({ initialLocation: location });
    };

    const handleAddBahamaItem = (item: BahamaInventoryV2Item) => {
        handleSaveBahamaItem(item, null);
    };

    const handleUpdateBahamaManualValue = (qrId: string, manualValueSek: number | null) => {
        const targetItem = bahamaItems.find((candidate) => candidate.qrId === qrId);
        if (!targetItem) {
            return;
        }
        const now = new Date().toISOString();
        const { manualValueSek: _prevManual, ...rest } = targetItem;
        const nextItem: BahamaInventoryV2Item = {
            ...rest,
            ...(manualValueSek !== null ? { manualValueSek } : {}),
            updatedAt: now,
            updatedByUid: getUserUid(user),
            updatedByEmail: getUserEmail(user)
        };
        replaceBahamaItems(bahamaItems.map((candidate) => candidate.qrId === qrId ? nextItem : candidate));
        setMoveHistory([]);
    };

    const handleSaveBahamaItem = (item: BahamaInventoryV2Item, previousId: string | null) => {
        const now = new Date().toISOString();
        const userEmail = getUserEmail(user);
        const userUid = getUserUid(user);
        const existingItem = previousId ? bahamaItems.find((candidate) => candidate.id === previousId) : null;
        const nextItem: BahamaInventoryV2Item = {
            ...item,
            createdAt: existingItem?.createdAt || item.createdAt || now,
            updatedAt: now,
            updatedByUid: userUid,
            updatedByEmail: userEmail
        };

        const nextItems = previousId
            ? bahamaItems.map((candidate) => candidate.id === previousId ? nextItem : candidate)
            : [...bahamaItems, nextItem];

        replaceBahamaItems(nextItems);
        setMoveHistory([]);
        setSelectedBahamaQrId(nextItem.qrId);
        setInspectorMode('edit');
        notifySuccess(previousId ? 'BaHaMa-artikel uppdaterad' : 'BaHaMa-artikel tillagd');
    };

    const handleDeleteBahamaItem = async (item: BahamaInventoryV2Item) => {
        const confirmed = await confirmAction({
            title: 'Ta bort artikel',
            message: `Ta bort BaHaMa-artikel ${item.id}?`,
            confirmText: 'Ta bort',
            cancelText: 'Avbryt',
            tone: 'danger'
        });
        if (!confirmed) return;

        replaceBahamaItems(bahamaItems.filter((candidate) => candidate.id !== item.id));
        setMoveHistory([]);
        setSelectedBahamaQrId(null);
        setInspectorMode('view');
        notifySuccess('BaHaMa-artikel borttagen');
    };

    const handleStageBahamaMove = async (
        sourceQrId: string,
        target: BahamaStorageLocation | null
    ): Promise<boolean> => {
        const plan = planBahamaInventoryMove(bahamaItems, sourceQrId, target, {
            updatedAt: new Date().toISOString(),
            updatedByUid: getUserUid(user),
            updatedByEmail: getUserEmail(user)
        });

        if (plan.status === 'blocked') {
            notifyError(plan.reason === 'target-conflict'
                ? 'Platsen har en konflikt och kan inte användas som mål.'
                : 'Artikeln kunde inte hittas i den lokala arbetskopian.');
            requestStorageFocus(sourceQrId);
            return false;
        }

        if (plan.status === 'noop') {
            requestStorageFocus(sourceQrId);
            return true;
        }

        if (plan.requiresConfirmation && plan.displacedItem) {
            const targetLabel = target ? formatBahamaStorageLocation(target) : 'Ej placerade';
            const confirmed = await confirmAction({
                title: 'Bekräfta platsväxling',
                message: `${targetLabel} används av ${plan.displacedItem.id}. Byt plats på ${plan.sourceItem?.id || 'artikeln'} och ${plan.displacedItem.id}?`,
                confirmText: 'Byt plats',
                cancelText: 'Avbryt',
                tone: 'neutral'
            });
            if (!confirmed) {
                requestStorageFocus(sourceQrId);
                return false;
            }
        }

        replaceBahamaItems(plan.items);
        setMoveHistory((history) => [...history, {
            changes: plan.changes,
            label: `${plan.sourceItem?.id || 'Artikel'} → ${target ? formatBahamaStorageLocation(target) : 'Ej placerade'}`,
            sourceQrId
        }]);
        setSelectedBahamaQrId(sourceQrId);
        setInspectorMode('edit');
        if (target) {
            navigateInventory('rack', target.rack);
        }
        requestStorageFocus(sourceQrId);
        notifySuccess(plan.kind === 'swap' ? 'Platsväxling lagd i väntande ändringar' : 'Flytt lagd i väntande ändringar');
        return true;
    };

    const handleUndoBahamaMove = () => {
        const latestMove = moveHistory.at(-1);
        if (!latestMove) {
            return;
        }
        replaceBahamaItems(undoBahamaInventoryMove(bahamaItems, latestMove.changes));
        setMoveHistory((history) => history.slice(0, -1));
        setSelectedBahamaQrId(latestMove.sourceQrId);
        requestStorageFocus(latestMove.sourceQrId);
        notifySuccess('Senaste flytten ångrades');
    };

    const handleDragStartItem = (item: BahamaInventoryV2Item, event: React.DragEvent<HTMLElement>) => {
        dropHandledRef.current = false;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', item.qrId);
        setDraggingBahamaQrId(item.qrId);
        setSelectedBahamaQrId(item.qrId);
    };

    const handleDragEndItem = (item: BahamaInventoryV2Item) => {
        setDraggingBahamaQrId(null);
        if (dropHandledRef.current) {
            dropHandledRef.current = false;
        } else {
            requestStorageFocus(item.qrId);
        }
    };

    const handleDropItem = (sourceQrId: string, target: BahamaStorageLocation | null) => {
        dropHandledRef.current = true;
        setDraggingBahamaQrId(null);
        void handleStageBahamaMove(sourceQrId, target);
    };

    const handleOpenMoveDialog = (item: BahamaInventoryV2Item) => {
        handleSelectItem(item);
        setMoveDialogQrId(item.qrId);
    };

    const handleSetStock = (size: string, field: ClickitupFieldKey, value: number) => {
        const next = setClickitupSizeQuantity(inventoryData, size, field, value);
        if (next !== inventoryData) dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
    };

    const handleSetAccessoryStock = (id: string, value: number) => {
        const next = setClickitupAccessoryQuantity(inventoryData, id, value);
        if (next !== inventoryData) dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
    };

    const handleToggleCounted = (type: 'size' | 'accessory', id: string) => {
        const next = toggleClickitupCounted(inventoryData, type, id);
        if (next !== inventoryData) dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
    };

    const handleToggleFieldCounted = (size: string, field: ClickitupFieldKey) => {
        const next = toggleClickitupFieldCounted(inventoryData, size, field);
        if (next !== inventoryData) dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
    };

    const handleNewCountRound = async () => {
        if (Object.keys(inventoryData.clickitupCounted).length === 0) return;
        const confirmed = await confirmAction({
            title: 'Starta ny inventeringsrunda',
            message: 'Rensa alla ClickitUp-avprickningar? Lagersaldona behålls.',
            confirmText: 'Rensa avprickningar',
            cancelText: 'Avbryt',
            tone: 'danger'
        });
        if (!confirmed) return;
        dispatch({ type: 'SET_INVENTORY_DATA', payload: { ...inventoryData, clickitupCounted: {} } });
    };

    const handleAddOtherItem = (input: OtherInventoryItemInput) => {
        const next = addOtherInventoryItem(inventoryData, input);
        if (next !== inventoryData) {
            dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
            notifySuccess('Artikel tillagd i Värmare & övrigt');
        }
    };

    const handleUpdateOtherItem = (id: string, updates: { name: string; category: OtherInventoryCategory; note: string }) => {
        const next = updateOtherInventoryItem(inventoryData, id, updates);
        if (next !== inventoryData) {
            dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
            notifySuccess('Artikel uppdaterad');
        }
    };

    const handleSetOtherQuantity = (id: string, value: number) => {
        const next = setOtherInventoryItemQuantity(inventoryData, id, value);
        if (next !== inventoryData) dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
    };

    const handleToggleOtherCounted = (id: string) => {
        const next = toggleOtherInventoryItemCounted(inventoryData, id);
        if (next !== inventoryData) dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
    };

    const handleDeleteOtherItem = async (item: OtherInventoryItem) => {
        const confirmed = await confirmAction({
            title: 'Ta bort artikel',
            message: `Ta bort "${item.name}" från Värmare & övrigt?`,
            confirmText: 'Ta bort',
            cancelText: 'Avbryt',
            tone: 'danger'
        });
        if (!confirmed) return;
        const next = removeOtherInventoryItem(inventoryData, item.id);
        if (next !== inventoryData) {
            dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
            notifySuccess('Artikel borttagen');
        }
    };

    const handleNewOtherCountRound = async () => {
        if (otherCountProgress.done === 0) return;
        const confirmed = await confirmAction({
            title: 'Starta ny inventeringsrunda',
            message: 'Rensa alla avprickningar för Värmare & övrigt? Lagersaldona behålls.',
            confirmText: 'Rensa avprickningar',
            cancelText: 'Avbryt',
            tone: 'danger'
        });
        if (!confirmed) return;
        dispatch({ type: 'SET_INVENTORY_DATA', payload: resetOtherInventoryCounted(inventoryData) });
    };

    const handleAddBahamaAccessory = (input: BahamaAccessoryDraftInput) => {
        const next = addBahamaAccessoryItem(inventoryData, input);
        if (next !== inventoryData) {
            dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
            notifySuccess('BaHaMa-tillbehör tillagt');
        }
    };

    const handleUpdateBahamaAccessory = (id: string, updates: BahamaAccessoryDraftInput) => {
        const next = updateBahamaAccessoryItem(inventoryData, id, updates);
        if (next !== inventoryData) {
            dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
            notifySuccess('BaHaMa-tillbehör uppdaterat');
        }
    };

    const handleSetBahamaAccessoryQuantity = (id: string, value: number) => {
        const next = setBahamaAccessoryQuantity(inventoryData, id, value);
        if (next !== inventoryData) dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
    };

    const handleToggleBahamaAccessoryCounted = (id: string) => {
        const next = toggleBahamaAccessoryCounted(inventoryData, id);
        if (next !== inventoryData) dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
    };

    const handleDeleteBahamaAccessory = async (item: BahamaAccessoryItem) => {
        const confirmed = await confirmAction({
            title: 'Ta bort tillbehör',
            message: `Ta bort "${item.name}" från BaHaMa-tillbehör?`,
            confirmText: 'Ta bort',
            cancelText: 'Avbryt',
            tone: 'danger'
        });
        if (!confirmed) return;
        const next = removeBahamaAccessoryItem(inventoryData, item.id);
        if (next !== inventoryData) {
            dispatch({ type: 'SET_INVENTORY_DATA', payload: next });
            notifySuccess('BaHaMa-tillbehör borttaget');
        }
    };

    const handleNewBahamaAccessoryRound = async () => {
        if (bahamaAccessoryProgress.done === 0) return;
        const confirmed = await confirmAction({
            title: 'Starta ny inventeringsrunda',
            message: 'Rensa alla avprickningar för BaHaMa-tillbehör? Lagersaldona behålls.',
            confirmText: 'Rensa avprickningar',
            cancelText: 'Avbryt',
            tone: 'danger'
        });
        if (!confirmed) return;
        dispatch({ type: 'SET_INVENTORY_DATA', payload: resetBahamaAccessoryCounted(inventoryData) });
    };

    const handleCommit = async () => {
        if (!user) {
            notifyError('Du måste vara inloggad för att spara ändringar.');
            return;
        }

        try {
            if (await save(user)) notifySuccess('Ändringar sparade till molnet!');
        } catch (err) {
            console.error('Failed to commit:', err);
            notifyError(getErrorMessage(err, 'Nätverksfel. Kontrollera din internetuppkoppling.'));
        }
    };

    const inventoryInspector = (
        <div ref={inspectorAnchorRef} className="min-w-0 shrink-0">
            <InventoryItemModal
                item={inspectorMode === 'create' ? null : selectedItem}
                mode={inspectorMode}
                existingIds={bahamaItems.map((item) => item.id)}
                grouping={storagePresentation.grouping}
                defaultRack={inventoryRoute.rack}
                onSave={handleSaveBahamaItem}
                onDelete={(item) => {
                    void handleDeleteBahamaItem(item);
                }}
                onCancel={() => {
                    setInspectorMode(selectedItem ? 'edit' : 'view');
                }}
            />
        </div>
    );

    const pendingChangesPanel = (
        <div className="space-y-4">
            {moveHistory.length > 0 ? (
                <section aria-label="Ångra lagerflytt" className="rounded-xl border border-[#d9bd91]/30 bg-[#d9bd91]/10 p-4">
                    <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#d9bd91]">Senaste flytt</p>
                    <p className="m-0 mt-1 text-sm text-slate-200">{moveHistory.at(-1)?.label}</p>
                    <button
                        type="button"
                        onClick={handleUndoBahamaMove}
                        className="mt-3 rounded-md border border-[#d9bd91]/40 px-3 py-2 text-sm font-semibold text-[#f0dfc2] outline-none hover:bg-[#d9bd91]/10 focus-visible:ring-2 focus-visible:ring-[#f0dfc2]"
                    >
                        Ångra senaste flytten
                    </button>
                </section>
            ) : null}
            <PendingChangesPanel
                changes={changes}
                onCommit={handleCommit}
                isSaving={isSaving}
            />
        </div>
    );

    if (isLoading) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center rounded-xl border border-panel-border bg-[#0d1115]">
                <div className="text-center">
                    <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-[#e8e1d4] border-t-transparent" />
                    <p className="m-0 text-sm text-slate-400">Laddar lagersaldo...</p>
                </div>
            </div>
        );
    }

    if (loadError) {
        return (
            <div className="rounded-xl border border-amber-400/30 bg-[#11191d] p-6 text-slate-100">
                <h2 className="m-0 text-xl font-semibold">Kunde inte öppna lagret</h2>
                <p className="mt-2 text-sm text-amber-100">{loadError} Försök igen för att hämta molnlagret och återuppta ett eventuellt lokalt utkast.</p>
                <button type="button" onClick={() => { void loadInventory(); }} className="min-h-11 rounded-lg bg-[#e8e1d4] px-4 py-2 font-semibold text-[#10161b]">
                    Försök igen
                </button>
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-[40rem] overflow-clip rounded-xl border border-panel-border bg-[#0d1115] text-slate-100">
            <aside className="hidden w-[248px] shrink-0 border-r border-white/10 bg-[#10161b] p-5 lg:flex lg:flex-col">
                <div className="mb-8">
                    <p className="m-0 text-xs font-semibold uppercase text-slate-500">Brixx</p>
                    <h1 className="m-0 mt-1 text-2xl font-semibold tracking-normal text-slate-50">Lagersaldo</h1>
                </div>

                <nav aria-label="Produktlinjer i lager" className="space-y-6 text-sm">
                    <div>
                        <p className="mb-2 text-[11px] font-semibold uppercase text-slate-600">Produktlinjer</p>
                        <button
                            type="button"
                            onClick={() => navigateInventory(inventoryRoute.view === 'accessories' ? 'map' : inventoryRoute.view, inventoryRoute.rack)}
                            className={`mb-1 flex w-full items-center justify-between rounded-md px-3 py-2 text-left font-semibold transition-colors ${
                                activeLine === 'bahama' && inventoryRoute.view !== 'accessories' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-300 hover:bg-white/5'
                            }`}
                        >
                            BaHaMa
                            <span>{bahamaItems.length}</span>
                        </button>
                        <div className="mb-2 ml-3 border-l border-white/10 pl-2">
                            <button
                                type="button"
                                onClick={() => navigateInventory('accessories')}
                                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                                    activeLine === 'bahama' && inventoryRoute.view === 'accessories' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                                }`}
                            >
                                BaHaMa tillbehör
                                <span>{bahamaAccessoryProgress.total > 0 ? `${bahamaAccessoryProgress.done}/${bahamaAccessoryProgress.total}` : 0}</span>
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigateClickitup('sections')}
                            className={`mb-1 flex w-full items-center justify-between rounded-md px-3 py-2 text-left font-semibold transition-colors ${
                                activeLine === 'clickitup' && clickitupRoute.tab !== 'accessories' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-300 hover:bg-white/5'
                            }`}
                        >
                            ClickitUp
                            <span>{countBreakdown.sections.done}/{countBreakdown.sections.total}</span>
                        </button>
                        <div className="mb-2 ml-3 border-l border-white/10 pl-2">
                            <button
                                type="button"
                                onClick={() => navigateClickitup('accessories')}
                                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                                    activeLine === 'clickitup' && clickitupRoute.tab === 'accessories' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                                }`}
                            >
                                ClickitUp tillbehör
                                <span>{countBreakdown.accessories.done}/{countBreakdown.accessories.total}</span>
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={navigateOther}
                            className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left font-semibold transition-colors ${
                                activeLine === 'other' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-300 hover:bg-white/5'
                            }`}
                        >
                            Värmare &amp; övrigt
                            <span>{otherCountProgress.total > 0 ? `${otherCountProgress.done}/${otherCountProgress.total}` : 0}</span>
                        </button>
                    </div>

                </nav>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                <header className="border-b border-white/10 bg-[#0f1418] px-4 py-4 md:px-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <p className="m-0 text-xs font-semibold uppercase text-slate-500">Inventory V2</p>
                            <h2 className="m-0 mt-1 text-2xl font-semibold text-slate-50">
                                {activeLine === 'bahama'
                                    ? 'BaHaMa lagersaldo'
                                    : activeLine === 'clickitup'
                                        ? 'ClickitUp lagersaldo'
                                        : 'Värmare & övrigt'}
                            </h2>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {activeLine === 'bahama' && inventoryRoute.view !== 'accessories' && (
                                <button
                                    type="button"
                                    onClick={handleCreateItem}
                                    className="rounded-md border border-[#e8e1d4] bg-[#e8e1d4] px-4 py-2 text-sm font-semibold text-[#10161b] transition-colors hover:bg-white"
                                >
                                    Ny artikel
                                </button>
                            )}
                            <div className="flex rounded-lg border border-white/10 bg-[#12191f] p-1 lg:hidden">
                                <button
                                    type="button"
                                    onClick={() => navigateInventory(inventoryRoute.view, inventoryRoute.rack)}
                                    className={`rounded-md px-3 py-2 text-sm font-semibold transition-colors ${activeLine === 'bahama' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-400 hover:text-slate-100'}`}
                                >
                                    BaHaMa
                                </button>
                                <button
                                    type="button"
                                    onClick={() => navigateClickitup(clickitupRoute.tab)}
                                    className={`rounded-md px-3 py-2 text-sm font-semibold transition-colors ${activeLine === 'clickitup' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-400 hover:text-slate-100'}`}
                                >
                                    ClickitUp
                                </button>
                                <button
                                    type="button"
                                    onClick={navigateOther}
                                    className={`rounded-md px-3 py-2 text-sm font-semibold transition-colors ${activeLine === 'other' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-400 hover:text-slate-100'}`}
                                >
                                    Värmare &amp; övrigt
                                </button>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    void handleCommit();
                                }}
                                disabled={!changesPending || isSaving}
                                className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm font-semibold text-emerald-100 transition-colors hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                {isSaving ? 'Sparar...' : 'Spara ändringar'}
                            </button>
                        </div>
                    </div>
                </header>

                {activeLine === 'bahama' ? (
                    <div className="min-h-0 flex-1 p-4 md:p-6">
                        {inventoryRoute.view !== 'accessories' ? (
                            <BahamaInventoryValueDashboard
                                inventoryData={inventoryData}
                                cloudInventoryData={cloudInventoryData}
                                defaultExchangeRate={state.exchangeRate}
                                selectedItemQrId={selectedBahamaQrId}
                                onSelectItem={handleJumpToBahamaItem}
                                onUpdateManualValue={handleUpdateBahamaManualValue}
                            />
                        ) : null}
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                            <InventoryViewTabs
                                view={inventoryRoute.view}
                                accessoryCount={bahamaAccessories.length}
                                onChange={(view) => navigateInventory(view)}
                            />
                            <p className="m-0 text-sm text-slate-500">
                                {inventoryRoute.view === 'list'
                                    ? `${filteredBahamaItems.length} av ${bahamaItems.length} artiklar`
                                    : inventoryRoute.view === 'accessories'
                                        ? `${bahamaAccessories.length} tillbehörsartiklar`
                                        : '40 Lagerplatser · 4 Grenställ'}
                            </p>
                        </div>

                        {inventoryRoute.view === 'accessories' ? (
                            <div className="space-y-4 pb-20 md:pb-0">
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#10161b] p-3 sm:p-4">
                                    <div>
                                        <p className="m-0 text-sm font-semibold text-slate-100">
                                            {bahamaAccessoryProgress.total > 0
                                                ? `${bahamaAccessoryProgress.done} av ${bahamaAccessoryProgress.total} BaHaMa-tillbehör räknade`
                                                : 'Inga BaHaMa-tillbehör att räkna ännu'}
                                        </p>
                                        <p className="m-0 mt-1 text-xs text-slate-400">Saldot sparas först när du väljer Spara ändringar.</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => { void handleNewBahamaAccessoryRound(); }}
                                        disabled={bahamaAccessoryProgress.done === 0}
                                        className="min-h-11 rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        Ny inventeringsrunda
                                    </button>
                                </div>
                                <section className="rounded-xl border border-white/10 bg-[#10161b] p-3 sm:p-4">
                                    <BahamaAccessoryStock
                                        items={bahamaAccessories}
                                        cloudItems={cloudBahamaAccessories}
                                        onAddItem={handleAddBahamaAccessory}
                                        onUpdateItem={handleUpdateBahamaAccessory}
                                        onSetQuantity={handleSetBahamaAccessoryQuantity}
                                        onToggleCounted={handleToggleBahamaAccessoryCounted}
                                        onDeleteItem={(item) => { void handleDeleteBahamaAccessory(item); }}
                                    />
                                </section>
                                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
                                    <section className="rounded-lg border border-white/10 bg-[#10161b] p-5">
                                        <label className="flex flex-col gap-2">
                                            <span className="text-[11px] font-semibold uppercase text-slate-500">Noteringar</span>
                                            <textarea
                                                value={inventoryData.notes || ''}
                                                onChange={(event) => {
                                                    dispatch({
                                                        type: 'SET_INVENTORY_DATA',
                                                        payload: { ...inventoryData, notes: event.target.value }
                                                    });
                                                }}
                                                className="min-h-32 rounded-md border border-white/10 bg-[#12191f] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                                            />
                                        </label>
                                    </section>
                                    <PendingChangesPanel
                                        changes={changes}
                                        onCommit={handleCommit}
                                        isSaving={isSaving}
                                    />
                                </div>
                                <div className="sticky bottom-0 z-10 -mx-4 border-t border-white/15 bg-[#0f1418]/95 p-3 backdrop-blur md:hidden">
                                    <button
                                        type="button"
                                        onClick={() => { void handleCommit(); }}
                                        disabled={!changesPending || isSaving}
                                        className="min-h-12 w-full rounded-lg bg-emerald-500 px-4 py-3 text-sm font-bold text-[#08150f] disabled:cursor-not-allowed disabled:opacity-45"
                                    >
                                        {isSaving ? 'Sparar...' : `Spara ändringar${changesPending ? ` (${changes.length})` : ''}`}
                                    </button>
                                </div>
                            </div>
                        ) : inventoryRoute.view === 'list' ? (
                            <div className="grid min-h-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
                                <section className="flex min-h-0 flex-col gap-4" aria-label="BaHaMa lagerlista">
                                    <div className="grid gap-3 rounded-lg border border-white/10 bg-[#10161b] p-3 md:grid-cols-[minmax(220px,1fr)_180px_180px]">
                                        <input
                                            type="search"
                                            value={searchTerm}
                                            onChange={(event) => setSearchTerm(event.target.value)}
                                            placeholder="Sök ID, typ, status, storlek, lagerplats eller egenskap"
                                            aria-label="Sök i BaHaMa-lagret"
                                            className="rounded-md border border-white/10 bg-[#12191f] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-[#e8e1d4] focus-visible:ring-2 focus-visible:ring-[#f0dfc2]"
                                        />
                                        <select
                                            value={statusFilter}
                                            onChange={(event) => setStatusFilter(event.target.value as 'all' | BahamaInventoryStatus)}
                                            aria-label="Filtrera på status"
                                            className="rounded-md border border-white/10 bg-[#12191f] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4] focus-visible:ring-2 focus-visible:ring-[#f0dfc2]"
                                        >
                                            <option value="all">Alla statusar</option>
                                            {BAHAMA_INVENTORY_STATUSES.map((status) => (
                                                <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                                            ))}
                                        </select>
                                        <select
                                            value={sizeFilter}
                                            onChange={(event) => setSizeFilter(event.target.value)}
                                            aria-label="Filtrera på storlek"
                                            className="rounded-md border border-white/10 bg-[#12191f] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4] focus-visible:ring-2 focus-visible:ring-[#f0dfc2]"
                                        >
                                            <option value="all">Alla storlekar</option>
                                            {sizeOptions.map((size) => (
                                                <option key={size} value={size}>{size}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                                        <div className="rounded-lg border border-white/10 bg-[#10161b] p-3">
                                            <p className="m-0 text-[11px] uppercase text-slate-500">Totalt</p>
                                            <p className="m-0 mt-1 text-xl font-semibold">{bahamaItems.length}</p>
                                        </div>
                                        {BAHAMA_INVENTORY_STATUSES.slice(0, 4).map((status) => (
                                            <div key={status} className="rounded-lg border border-white/10 bg-[#10161b] p-3">
                                                <p className="m-0 text-[11px] uppercase text-slate-500">{STATUS_LABELS[status]}</p>
                                                <p className="m-0 mt-1 text-xl font-semibold">
                                                    {bahamaItems.filter((item) => item.status === status).length}
                                                </p>
                                            </div>
                                        ))}
                                    </div>

                                    <InventoryTable
                                        items={filteredBahamaItems}
                                        selectedItemId={selectedItem?.id || null}
                                        onSelect={handleSelectItem}
                                    />
                                </section>

                                <div
                                    data-testid="bahama-list-inspector-rail"
                                    className="flex min-h-0 flex-col gap-4 xl:sticky xl:top-4 xl:self-start xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto xl:pr-1"
                                >
                                    {inventoryInspector}
                                    {pendingChangesPanel}
                                </div>
                            </div>
                        ) : (
                            <div className="grid min-h-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
                                {inventoryRoute.view === 'rack' ? (
                                    <BahamaRackDetail
                                        rack={selectedRack}
                                        selectedItemQrId={selectedBahamaQrId}
                                        onSelectItem={handleSelectItem}
                                        onAddAtSlot={handleOpenCreateAtSlot}
                                        onOpenRack={(rack) => navigateInventory('rack', rack)}
                                        onBackToMap={() => navigateInventory('map')}
                                        draggingItemQrId={draggingBahamaQrId}
                                        focusRequest={storageFocusRequest}
                                        onDragStartItem={handleDragStartItem}
                                        onDragEndItem={handleDragEndItem}
                                        onDropItem={handleDropItem}
                                        onOpenMoveDialog={handleOpenMoveDialog}
                                    />
                                ) : (
                                    <BahamaStorageMap
                                        grouping={storagePresentation.grouping}
                                        selectedRack={inventoryRoute.rack}
                                        onOpenRack={(rack) => navigateInventory('rack', rack)}
                                    />
                                )}
                                <BahamaStorageSidebar
                                    grouping={storagePresentation.grouping}
                                    selectedRack={inventoryRoute.rack}
                                    selectedItemQrId={selectedBahamaQrId}
                                    onSelectItem={handleSelectItem}
                                    onOpenRack={(rack) => navigateInventory('rack', rack)}
                                    showRackDetailAction={inventoryRoute.view === 'map'}
                                    groupingError={storagePresentation.error}
                                    inspector={inventoryInspector}
                                    pendingChanges={pendingChangesPanel}
                                    draggingItemQrId={draggingBahamaQrId}
                                    focusRequest={storageFocusRequest}
                                    onDragStartItem={handleDragStartItem}
                                    onDragEndItem={handleDragEndItem}
                                    onDropItem={handleDropItem}
                                    onOpenMoveDialog={handleOpenMoveDialog}
                                />
                            </div>
                        )}
                        {changesPending && inventoryRoute.view !== 'accessories' ? (
                            <div
                                role="region"
                                aria-label="Osparade lagerändringar"
                                className="sticky bottom-0 z-20 -mx-4 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-400/25 bg-[#0f171b]/95 px-4 py-3 shadow-[0_-12px_32px_rgba(0,0,0,0.35)] backdrop-blur md:-mx-6 md:px-6"
                            >
                                <div>
                                    <p className="m-0 text-sm font-semibold text-emerald-100">
                                        {changes.length} {changes.length === 1 ? 'osparad ändring' : 'osparade ändringar'}
                                    </p>
                                    <p className="m-0 mt-0.5 text-xs text-slate-400">
                                        Spara för att skriva till molnet och uppdatera QR-koder.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        void handleCommit();
                                    }}
                                    disabled={isSaving}
                                    className="min-h-11 rounded-lg bg-emerald-400 px-5 py-2.5 text-sm font-bold text-[#08150f] transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {isSaving ? 'Sparar till molnet...' : `Spara ändringar (${changes.length})`}
                                </button>
                            </div>
                        ) : null}
                    </div>
                ) : activeLine === 'clickitup' ? (
                    <div className="min-h-0 flex-1 space-y-4 p-3 pb-24 sm:p-4 md:p-6 md:pb-6">
                        <ClickitupInventoryValueDashboard
                            inventoryData={inventoryData}
                            cloudInventoryData={cloudInventoryData}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#10161b] p-3 sm:p-4">
                            <div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-slate-100">
                                    <span className={countBreakdown.sektioner.done === countBreakdown.sektioner.total ? 'text-emerald-300' : 'text-slate-100'}>
                                        Sektioner: {countBreakdown.sektioner.done}/{countBreakdown.sektioner.total}
                                    </span>
                                    <span aria-hidden="true" className="text-slate-600">·</span>
                                    <span className={countBreakdown.dorrar.done === countBreakdown.dorrar.total ? 'text-emerald-300' : 'text-slate-200'}>
                                        Dörrar: {countBreakdown.dorrar.done}/{countBreakdown.dorrar.total}
                                    </span>
                                    <span aria-hidden="true" className="text-slate-600">·</span>
                                    <span className={countBreakdown.hanar.done === countBreakdown.hanar.total ? 'text-emerald-300' : 'text-slate-200'}>
                                        Hanar: {countBreakdown.hanar.done}/{countBreakdown.hanar.total}
                                    </span>
                                    <span aria-hidden="true" className="text-slate-600">·</span>
                                    <span className={countBreakdown.accessories.done === countBreakdown.accessories.total ? 'text-emerald-300' : 'text-slate-300'}>
                                        Tillbehör: {countBreakdown.accessories.done}/{countBreakdown.accessories.total}
                                    </span>
                                </div>
                                <p className="m-0 mt-1 text-xs text-slate-400">Totalt {countProgress.done} av {countProgress.total} rader räknade. Saldot sparas först när du väljer Spara ändringar.</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => { void handleNewCountRound(); }}
                                disabled={countProgress.done === 0}
                                className="min-h-11 rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Ny inventeringsrunda
                            </button>
                        </div>
                        {Object.keys(cloudInventoryData.clickitupAccessories).length === 0 && Object.keys(inventoryData.clickitupAccessories).length > 0 ? (
                            <p className="m-0 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100">
                                Excel-antalen är förifyllda som startsaldo. Spara ändringarna för att lägga in dem i molnlagret.
                            </p>
                        ) : null}
                        <div role="tablist" aria-label="ClickitUp lagerdelar" className="inline-flex w-full rounded-xl border border-white/10 bg-[#10161b] p-1 sm:w-auto">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={clickitupRoute.tab === 'sections'}
                                onClick={() => navigateClickitup('sections')}
                                className={`min-h-11 flex-1 rounded-lg px-4 py-2 text-sm font-semibold sm:flex-none ${clickitupRoute.tab === 'sections' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-300 hover:bg-white/10'}`}
                            >Sektioner</button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={clickitupRoute.tab === 'accessories'}
                                onClick={() => navigateClickitup('accessories')}
                                className={`min-h-11 flex-1 rounded-lg px-4 py-2 text-sm font-semibold sm:flex-none ${clickitupRoute.tab === 'accessories' ? 'bg-[#e8e1d4] text-[#10161b]' : 'text-slate-300 hover:bg-white/10'}`}
                            >Tillbehör</button>
                        </div>
                        <section className="rounded-xl border border-white/10 bg-[#10161b] p-3 sm:p-4">
                            {clickitupRoute.tab === 'sections' ? (
                                <ClickitupStockGrid
                                    inventoryData={inventoryData}
                                    cloudInventoryData={cloudInventoryData}
                                    onSetStock={handleSetStock}
                                    onToggleFieldCounted={handleToggleFieldCounted}
                                />
                            ) : (
                                <ClickitupAccessoryStock
                                    inventoryData={inventoryData}
                                    cloudInventoryData={cloudInventoryData}
                                    onSetStock={handleSetAccessoryStock}
                                    onToggleCounted={(id) => handleToggleCounted('accessory', id)}
                                />
                            )}
                        </section>
                        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
                            <section className="rounded-lg border border-white/10 bg-[#10161b] p-5">
                                <label className="flex flex-col gap-2">
                                    <span className="text-[11px] font-semibold uppercase text-slate-500">Noteringar</span>
                                    <textarea
                                        value={inventoryData.notes || ''}
                                        onChange={(event) => {
                                            dispatch({
                                                type: 'SET_INVENTORY_DATA',
                                                payload: { ...inventoryData, notes: event.target.value }
                                            });
                                        }}
                                        className="min-h-32 rounded-md border border-white/10 bg-[#12191f] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                                    />
                                </label>
                            </section>
                            <PendingChangesPanel
                                changes={changes}
                                onCommit={handleCommit}
                                isSaving={isSaving}
                            />
                        </div>
                        <div className="sticky bottom-0 z-10 -mx-3 border-t border-white/15 bg-[#0f1418]/95 p-3 backdrop-blur sm:-mx-4 md:hidden">
                            <button
                                type="button"
                                onClick={() => { void handleCommit(); }}
                                disabled={!changesPending || isSaving}
                                className="min-h-12 w-full rounded-lg bg-emerald-500 px-4 py-3 text-sm font-bold text-[#08150f] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                {isSaving ? 'Sparar...' : `Spara ändringar${changesPending ? ` (${changes.length})` : ''}`}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="min-h-0 flex-1 space-y-4 p-3 pb-24 sm:p-4 md:p-6 md:pb-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#10161b] p-3 sm:p-4">
                            <div>
                                <p className="m-0 text-sm font-semibold text-slate-100">
                                    {otherCountProgress.total > 0
                                        ? `${otherCountProgress.done} av ${otherCountProgress.total} artiklar räknade`
                                        : 'Inga artiklar att räkna ännu'}
                                </p>
                                <p className="m-0 mt-1 text-xs text-slate-400">Saldot sparas först när du väljer Spara ändringar.</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => { void handleNewOtherCountRound(); }}
                                disabled={otherCountProgress.done === 0}
                                className="min-h-11 rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Ny inventeringsrunda
                            </button>
                        </div>
                        <section className="rounded-xl border border-white/10 bg-[#10161b] p-3 sm:p-4">
                            <OtherInventoryStock
                                items={otherItems}
                                cloudItems={cloudOtherItems}
                                onAddItem={handleAddOtherItem}
                                onUpdateItem={handleUpdateOtherItem}
                                onSetQuantity={handleSetOtherQuantity}
                                onToggleCounted={handleToggleOtherCounted}
                                onDeleteItem={(item) => { void handleDeleteOtherItem(item); }}
                            />
                        </section>
                        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
                            <section className="rounded-lg border border-white/10 bg-[#10161b] p-5">
                                <label className="flex flex-col gap-2">
                                    <span className="text-[11px] font-semibold uppercase text-slate-500">Noteringar</span>
                                    <textarea
                                        value={inventoryData.notes || ''}
                                        onChange={(event) => {
                                            dispatch({
                                                type: 'SET_INVENTORY_DATA',
                                                payload: { ...inventoryData, notes: event.target.value }
                                            });
                                        }}
                                        className="min-h-32 rounded-md border border-white/10 bg-[#12191f] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e8e1d4]"
                                    />
                                </label>
                            </section>
                            <PendingChangesPanel
                                changes={changes}
                                onCommit={handleCommit}
                                isSaving={isSaving}
                            />
                        </div>
                        <div className="sticky bottom-0 z-10 -mx-3 border-t border-white/15 bg-[#0f1418]/95 p-3 backdrop-blur sm:-mx-4 md:hidden">
                            <button
                                type="button"
                                onClick={() => { void handleCommit(); }}
                                disabled={!changesPending || isSaving}
                                className="min-h-12 w-full rounded-lg bg-emerald-500 px-4 py-3 text-sm font-bold text-[#08150f] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                {isSaving ? 'Sparar...' : `Spara ändringar${changesPending ? ` (${changes.length})` : ''}`}
                            </button>
                        </div>
                    </div>
                )}
            </div>
            {createDialogState ? (
                <BahamaCreateDialog
                    initialLocation={createDialogState.initialLocation}
                    defaultRack={inventoryRoute.rack}
                    existingIds={bahamaItems.map((item) => item.id)}
                    grouping={storagePresentation.grouping}
                    onAdd={handleAddBahamaItem}
                    onClose={() => setCreateDialogState(null)}
                />
            ) : null}
            {moveDialogItem ? (
                <BahamaMoveDialog
                    grouping={storagePresentation.grouping}
                    initialRack={inventoryRoute.rack}
                    item={moveDialogItem}
                    onClose={() => setMoveDialogQrId(null)}
                    onMove={(target) => handleStageBahamaMove(moveDialogItem.qrId, target)}
                />
            ) : null}
        </div>
    );
}
