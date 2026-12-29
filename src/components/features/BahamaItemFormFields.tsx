import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ChangeEvent,
    type KeyboardEvent
} from 'react';
import { IconAlertTriangle, IconCheck, IconMapPin } from '@tabler/icons-react';
import { createBahamaQrId } from '../../services/bahamaQrService';
import { normalizeManualValueSek } from '../../views/inventoryData';
import {
    findNextEmptyBahamaStorageSlot,
    formatBahamaStorageLocation,
    parseBahamaStorageLocation,
    type BahamaFloorNumber,
    type BahamaRackNumber,
    type BahamaStorageDepth,
    type BahamaStorageGrouping,
    type BahamaStorageLocation
} from '../../services/bahamaStorageLocation';
import type { BahamaInventoryStatus, BahamaInventoryV2Item } from '../../types/contracts';
import {
    BAHAMA_FOOT_OPTIONS,
    BAHAMA_FRAME_OPTIONS,
    BAHAMA_HEAT_OPTIONS,
    BAHAMA_LIGHTING_OPTIONS,
    BAHAMA_TEXTILE_OPTION_GROUPS,
    BAHAMA_TYPE_OPTIONS,
    getBahamaGroupedSizeOptions,
    type InventoryOptionGroup
} from './inventoryOptions';

export type BahamaFormSurface = 'inspector' | 'modal';
type LocationMode = 'rack' | 'unplaced' | 'custom';

export const BAHAMA_STATUS_OPTIONS: Array<{ value: BahamaInventoryStatus; label: string }> = [
    { value: 'available', label: 'Tillgänglig' },
    { value: 'reserved', label: 'Reserverad' },
    { value: 'needs-review', label: 'Behöver kontroll' },
    { value: 'used', label: 'Begagnad' },
    { value: 'sold', label: 'Såld' }
];

const SURFACE_CLASSES: Record<BahamaFormSurface, {
    field: string;
    label: string;
    sectionHeading: string;
    pillActive: string;
    pillIdle: string;
    dropdown: string;
    dropdownGroup: string;
    dropdownOptionActive: string;
    dropdownOptionIdle: string;
    dropdownChevron: string;
    statusOk: string;
    statusWarn: string;
    statusDanger: string;
    locationBox: string;
}> = {
    inspector: {
        field: 'w-full rounded-md border border-white/10 bg-[#12191f] px-3 py-2 text-sm text-slate-100 outline-none transition-colors placeholder:text-slate-600 focus:border-[#e8e1d4]',
        label: 'text-[11px] font-semibold uppercase text-slate-500',
        sectionHeading: 'm-0 text-[11px] font-semibold uppercase text-slate-500',
        pillActive: 'border-[#e8e1d4] bg-[#e8e1d4] text-[#11171c]',
        pillIdle: 'border-white/15 bg-[#12191f] text-slate-200 hover:border-white/30 hover:bg-white/[0.06]',
        dropdown: 'border-white/10 bg-[#151b20] shadow-2xl shadow-black/45',
        dropdownGroup: 'text-amber-300',
        dropdownOptionActive: 'bg-white/35 text-white',
        dropdownOptionIdle: 'text-slate-100 hover:bg-white/[0.08]',
        dropdownChevron: 'text-slate-300',
        statusOk: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
        statusWarn: 'border-amber-400/35 bg-amber-400/10 text-amber-100',
        statusDanger: 'border-rose-400/40 bg-rose-400/10 text-rose-100',
        locationBox: 'rounded-lg border border-white/10 bg-[#0d1318] p-3'
    },
    modal: {
        field: 'w-full rounded-control border border-control-border bg-input px-3 py-2 text-sm text-text outline-none transition-colors placeholder:text-text-muted focus:border-action focus-visible:ring-2 focus-visible:ring-focus-ring',
        label: 'text-xs font-semibold uppercase tracking-wide text-text-muted',
        sectionHeading: 'm-0 text-xs font-semibold uppercase tracking-wide text-text-muted',
        pillActive: 'border-action bg-action text-on-action',
        pillIdle: 'border-control-border bg-surface text-text hover:bg-hover',
        dropdown: 'border-border bg-surface-raised shadow-2xl',
        dropdownGroup: 'text-brand',
        dropdownOptionActive: 'bg-action text-on-action',
        dropdownOptionIdle: 'text-text hover:bg-hover',
        dropdownChevron: 'text-text-muted',
        statusOk: 'border-success-border bg-success-bg text-success-text',
        statusWarn: 'border-warning-border bg-warning-bg text-warning-text',
        statusDanger: 'border-danger-border bg-danger-bg text-danger-text',
        locationBox: 'rounded-control border border-border bg-surface p-3'
    }
};

export function createBlankBahamaItem(overrides: Partial<BahamaInventoryV2Item> = {}): BahamaInventoryV2Item {
    const timestamp = new Date().toISOString();
    const { properties: overrideProperties, ...restOverrides } = overrides;
    return {
        qrId: createBahamaQrId(),
        id: '',
        type: '',
        size: '',
        status: 'available',
        location: '',
        comment: '',
        createdAt: timestamp,
        updatedAt: timestamp,
        updatedByUid: '',
        updatedByEmail: '',
        ...restOverrides,
        properties: {
            stativ: '',
            textil: '',
            fot: '',
            belysning: '',
            varme: '',
            ...(overrideProperties || {})
        }
    };
}

export function trimBahamaItem(item: BahamaInventoryV2Item): BahamaInventoryV2Item {
    const manualValueSek = normalizeManualValueSek(item.manualValueSek);
    const { manualValueSek: _ignoredManualValue, ...rest } = item;
    return {
        ...rest,
        id: item.id.trim(),
        type: item.type.trim(),
        size: item.size.trim(),
        location: item.location.trim(),
        properties: {
            stativ: item.properties.stativ.trim(),
            textil: item.properties.textil.trim(),
            fot: item.properties.fot.trim(),
            belysning: item.properties.belysning.trim(),
            varme: item.properties.varme.trim()
        },
        comment: item.comment.trim(),
        ...(manualValueSek !== undefined ? { manualValueSek } : {})
    };
}

export function validateBahamaItemDraft(
    item: BahamaInventoryV2Item,
    options: {
        existingIds: string[];
        previousId: string | null;
        grouping?: BahamaStorageGrouping;
        currentItemQrId?: string | null;
    }
): { item: BahamaInventoryV2Item; error: string | null } {
    const trimmed = trimBahamaItem(item);
    if (!trimmed.id) {
        return { item: trimmed, error: 'Du måste ange ett lager-ID.' };
    }

    const normalizedPreviousId = options.previousId ? options.previousId.trim() : null;
    const isDuplicate = options.existingIds.some((id) => {
        const candidate = id.trim();
        return candidate === trimmed.id && candidate !== normalizedPreviousId;
    });
    if (isDuplicate) {
        return { item: trimmed, error: 'Lager-ID måste vara unikt.' };
    }

    if (options.grouping) {
        const parsedLocation = parseBahamaStorageLocation(trimmed.location);
        if (parsedLocation) {
            const canonicalLocation = formatBahamaStorageLocation(parsedLocation);
            const slot = options.grouping.racks
                .find((rackGroup) => rackGroup.rack === parsedLocation.rack)
                ?.slots.find((candidate) => candidate.canonicalLocation === canonicalLocation);

            if (slot?.status === 'conflict') {
                return {
                    item: trimmed,
                    error: 'Platsen har en konflikt. Välj en annan lagerplats.'
                };
            }
            if (slot?.item && slot.item.qrId !== options.currentItemQrId) {
                return {
                    item: trimmed,
                    error: `Platsen används redan av ${slot.item.id}. Välj en ledig plats.`
                };
            }
        }
    }

    return { item: trimmed, error: null };
}

function Field({
    label,
    surface,
    children
}: {
    label: string;
    surface: BahamaFormSurface;
    children: React.ReactNode;
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <span className={SURFACE_CLASSES[surface].label}>{label}</span>
            {children}
        </div>
    );
}

interface QuickSelectFieldProps {
    label: string;
    value: string;
    onValueChange: (value: string) => void;
    disabled: boolean;
    placeholder: string;
    options: string[];
    surface: BahamaFormSurface;
}

function QuickSelectField({
    label,
    value,
    onValueChange,
    disabled,
    placeholder,
    options,
    surface
}: QuickSelectFieldProps) {
    const styles = SURFACE_CLASSES[surface];
    const [customOpen, setCustomOpen] = useState(false);
    const customInputRef = useRef<HTMLInputElement | null>(null);
    const normalizedValue = value.trim().toLowerCase();
    const matchedPreset = options.find((option) => option.toLowerCase() === normalizedValue) || null;
    const isPresetValue = matchedPreset !== null;
    const isCustomValue = normalizedValue.length > 0 && !isPresetValue;
    const showCustomInput = !disabled && (customOpen || isCustomValue);

    useEffect(() => {
        if (isPresetValue) {
            setCustomOpen(false);
        }
    }, [isPresetValue]);

    const handlePresetClick = (option: string) => {
        if (disabled) return;
        setCustomOpen(false);
        onValueChange(matchedPreset === option ? '' : option);
    };

    const handleCustomToggle = () => {
        if (disabled) return;
        if (showCustomInput && !isCustomValue) {
            setCustomOpen(false);
            return;
        }
        if (isPresetValue) {
            onValueChange('');
        }
        setCustomOpen(true);
        window.requestAnimationFrame(() => {
            customInputRef.current?.focus();
        });
    };

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
                {options.map((option) => {
                    const selected = matchedPreset === option;
                    return (
                        <button
                            key={option}
                            type="button"
                            disabled={disabled}
                            aria-pressed={selected}
                            onClick={() => handlePresetClick(option)}
                            className={`min-h-9 rounded-md border px-3 py-1.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50 ${
                                selected ? styles.pillActive : styles.pillIdle
                            }`}
                        >
                            {option}
                        </button>
                    );
                })}
                <button
                    type="button"
                    disabled={disabled}
                    aria-pressed={showCustomInput}
                    onClick={handleCustomToggle}
                    className={`min-h-9 rounded-md border px-3 py-1.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50 ${
                        showCustomInput ? styles.pillActive : styles.pillIdle
                    }`}
                >
                    Annan…
                </button>
            </div>
            {showCustomInput ? (
                <input
                    ref={customInputRef}
                    type="text"
                    value={value}
                    onChange={(event) => onValueChange(event.target.value)}
                    disabled={disabled}
                    className={styles.field}
                    placeholder={placeholder}
                    aria-label={`${label} (eget värde)`}
                />
            ) : null}
        </div>
    );
}

interface PresetTextInputProps {
    value: string;
    onValueChange: (value: string) => void;
    disabled: boolean;
    placeholder: string;
    options: string[];
    optionGroups?: InventoryOptionGroup[];
    formatOptionLabel?: (value: string) => string;
    surface: BahamaFormSurface;
    ariaLabel?: string;
}

interface RenderedPresetOption {
    type: 'option';
    value: string;
    optionIndex: number;
}

interface RenderedPresetGroup {
    type: 'group';
    label: string;
}

type RenderedPresetRow = RenderedPresetOption | RenderedPresetGroup;

function PresetTextInput({
    value,
    onValueChange,
    disabled,
    placeholder,
    options,
    optionGroups,
    formatOptionLabel = (option) => option,
    surface,
    ariaLabel
}: PresetTextInputProps) {
    const styles = SURFACE_CLASSES[surface];
    const wrapperRef = useRef<HTMLDivElement>(null);
    const blurTimeoutRef = useRef<number | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const [hasNavigated, setHasNavigated] = useState(false);
    const [dropdownMaxHeight, setDropdownMaxHeight] = useState(224);
    const sourceGroups = useMemo<InventoryOptionGroup[]>(() => (
        optionGroups && optionGroups.length > 0 ? optionGroups : [{ label: '', options }]
    ), [optionGroups, options]);
    const { filteredGroups, hasFilterMatch } = useMemo(() => {
        const normalizedValue = value.trim().toLowerCase();
        if (!normalizedValue) {
            return { filteredGroups: sourceGroups, hasFilterMatch: false };
        }
        const matches = sourceGroups
            .map((group) => {
                const matchingOptions = group.options.filter((option) => option.toLowerCase().includes(normalizedValue));
                const prefixMatches = matchingOptions.filter((option) => option.toLowerCase().startsWith(normalizedValue));
                const substringMatches = matchingOptions.filter((option) => !option.toLowerCase().startsWith(normalizedValue));
                return {
                    ...group,
                    options: [...prefixMatches, ...substringMatches]
                };
            })
            .filter((group) => group.options.length > 0);
        return matches.length > 0
            ? { filteredGroups: matches, hasFilterMatch: true }
            : { filteredGroups: sourceGroups, hasFilterMatch: false };
    }, [sourceGroups, value]);
    const renderedRows = useMemo<RenderedPresetRow[]>(() => {
        let optionIndex = 0;
        return filteredGroups.flatMap((group) => {
            const rows: RenderedPresetRow[] = [];
            if (group.label) {
                rows.push({ type: 'group', label: group.label });
            }
            group.options.forEach((option) => {
                rows.push({ type: 'option', value: option, optionIndex });
                optionIndex += 1;
            });
            return rows;
        });
    }, [filteredGroups]);
    const filteredOptions = useMemo(() => (
        filteredGroups.flatMap((group) => group.options)
    ), [filteredGroups]);

    useEffect(() => {
        setActiveIndex(0);
        setHasNavigated(false);
    }, [sourceGroups, value]);

    const canShowOptions = !disabled && filteredOptions.length > 0;
    const hasDropdownOptions = sourceGroups.some((group) => group.options.length > 0);

    const updateDropdownHeight = useCallback(() => {
        const wrapper = wrapperRef.current;
        if (!wrapper) return;

        const rect = wrapper.getBoundingClientRect();
        const availableBelow = window.innerHeight - rect.bottom - 16;
        setDropdownMaxHeight(Math.max(160, Math.min(360, availableBelow)));
    }, []);

    useEffect(() => {
        if (!isOpen || !canShowOptions) return undefined;

        updateDropdownHeight();
        window.addEventListener('resize', updateDropdownHeight);
        return () => window.removeEventListener('resize', updateDropdownHeight);
    }, [canShowOptions, isOpen, updateDropdownHeight]);

    useEffect(() => () => {
        if (blurTimeoutRef.current !== null) {
            window.clearTimeout(blurTimeoutRef.current);
        }
    }, []);

    const selectOption = (option: string) => {
        onValueChange(option);
        setIsOpen(false);
        setActiveIndex(0);
        setHasNavigated(false);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (!canShowOptions) return;

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setIsOpen(true);
            setHasNavigated(true);
            setActiveIndex((prev) => (prev + 1) % filteredOptions.length);
            return;
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault();
            setIsOpen(true);
            setHasNavigated(true);
            setActiveIndex((prev) => (prev - 1 + filteredOptions.length) % filteredOptions.length);
            return;
        }

        if (event.key === 'Enter' && isOpen) {
            event.preventDefault();
            selectOption(filteredOptions[activeIndex] || filteredOptions[0]);
            return;
        }

        if (event.key === 'Tab' && !event.shiftKey && isOpen) {
            if (hasFilterMatch || hasNavigated) {
                selectOption(filteredOptions[activeIndex] || filteredOptions[0]);
            } else {
                setIsOpen(false);
                setHasNavigated(false);
            }
            return;
        }

        if (event.key === 'Escape') {
            setIsOpen(false);
            setHasNavigated(false);
        }
    };

    return (
        <div className="relative" ref={wrapperRef}>
            <input
                type="text"
                value={value}
                onChange={(event) => {
                    onValueChange(event.target.value);
                    setIsOpen(true);
                    window.requestAnimationFrame(updateDropdownHeight);
                }}
                onFocus={() => {
                    if (blurTimeoutRef.current !== null) {
                        window.clearTimeout(blurTimeoutRef.current);
                        blurTimeoutRef.current = null;
                    }
                    setIsOpen(true);
                    window.requestAnimationFrame(updateDropdownHeight);
                }}
                onBlur={() => {
                    blurTimeoutRef.current = window.setTimeout(() => {
                        setIsOpen(false);
                        blurTimeoutRef.current = null;
                    }, 120);
                }}
                onKeyDown={handleKeyDown}
                disabled={disabled}
                className={`${styles.field} pr-9`}
                placeholder={placeholder}
                aria-label={ariaLabel}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={isOpen && canShowOptions}
            />
            {hasDropdownOptions ? (
                <span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs ${styles.dropdownChevron}`}>
                    ▾
                </span>
            ) : null}
            {isOpen && canShowOptions ? (
                <div
                    className={`absolute left-0 right-0 top-[calc(100%+6px)] z-30 overflow-y-auto rounded-lg border py-1 ${styles.dropdown}`}
                    role="listbox"
                    style={{ maxHeight: dropdownMaxHeight }}
                >
                    {renderedRows.map((row) => (
                        row.type === 'group' ? (
                            <div
                                key={`group-${row.label}`}
                                className={`px-3 pb-1 pt-2 text-[11px] font-bold uppercase ${styles.dropdownGroup}`}
                                role="presentation"
                            >
                                --- {row.label.toUpperCase()} ---
                            </div>
                        ) : (
                            <button
                                key={row.value}
                                type="button"
                                onMouseDown={(event) => {
                                    event.preventDefault();
                                    selectOption(row.value);
                                }}
                                onMouseEnter={() => setActiveIndex(row.optionIndex)}
                                className={`block w-full px-5 py-2.5 text-left text-sm font-semibold uppercase transition-colors ${
                                    row.optionIndex === activeIndex
                                        ? styles.dropdownOptionActive
                                        : styles.dropdownOptionIdle
                                }`}
                                role="option"
                                aria-selected={row.optionIndex === activeIndex}
                            >
                                {formatOptionLabel(row.value)}
                            </button>
                        )
                    ))}
                </div>
            ) : null}
        </div>
    );
}

function resolveLocationMode(value: string): LocationMode {
    if (!value.trim()) {
        return 'unplaced';
    }
    if (parseBahamaStorageLocation(value)) {
        return 'rack';
    }
    return 'custom';
}

interface BahamaLocationFieldProps {
    value: string;
    onValueChange: (value: string) => void;
    disabled: boolean;
    grouping?: BahamaStorageGrouping;
    defaultRack: BahamaRackNumber;
    currentItemQrId?: string | null;
    surface: BahamaFormSurface;
}

function BahamaLocationField({
    value,
    onValueChange,
    disabled,
    grouping,
    defaultRack,
    currentItemQrId,
    surface
}: BahamaLocationFieldProps) {
    const styles = SURFACE_CLASSES[surface];
    const parsedInitial = parseBahamaStorageLocation(value);
    const [mode, setMode] = useState<LocationMode>(() => resolveLocationMode(value));
    const [rackState, setRackState] = useState<BahamaStorageLocation>(() => (
        parsedInitial || { rack: defaultRack, floor: 5, depth: 'front' }
    ));
    const lastEmittedRef = useRef<string>(value);

    useEffect(() => {
        if (value === lastEmittedRef.current) {
            return;
        }
        lastEmittedRef.current = value;
        const parsed = parseBahamaStorageLocation(value);
        setMode(resolveLocationMode(value));
        if (parsed) {
            setRackState(parsed);
        }
    }, [value]);

    const emitValue = (nextValue: string) => {
        lastEmittedRef.current = nextValue;
        onValueChange(nextValue);
    };

    const handleSelectMode = (nextMode: LocationMode) => {
        if (disabled) return;
        setMode(nextMode);
        if (nextMode === 'unplaced') {
            emitValue('');
            return;
        }
        if (nextMode === 'custom') {
            if (parseBahamaStorageLocation(value)) {
                emitValue('');
            }
            return;
        }
        const existingParsed = parseBahamaStorageLocation(value);
        if (existingParsed) {
            setRackState(existingParsed);
            emitValue(formatBahamaStorageLocation(existingParsed));
            return;
        }
        const suggestedSlot = grouping
            ? findNextEmptyBahamaStorageSlot(grouping, rackState.rack)
            : null;
        const nextLocation = suggestedSlot || rackState;
        setRackState(nextLocation);
        emitValue(formatBahamaStorageLocation(nextLocation));
    };

    const updateRackPart = (patch: Partial<BahamaStorageLocation>) => {
        const nextLocation: BahamaStorageLocation = { ...rackState, ...patch };
        setRackState(nextLocation);
        emitValue(formatBahamaStorageLocation(nextLocation));
    };

    const selectedSlot = useMemo(() => {
        if (mode !== 'rack' || !grouping) {
            return null;
        }
        const canonical = formatBahamaStorageLocation(rackState);
        return grouping.racks
            .find((rackGroup) => rackGroup.rack === rackState.rack)
            ?.slots.find((slot) => slot.canonicalLocation === canonical) || null;
    }, [grouping, mode, rackState]);

    const occupiedByOther = selectedSlot?.item && selectedSlot.item.qrId !== currentItemQrId
        ? selectedSlot.item
        : null;
    const isCurrentSlot = Boolean(selectedSlot?.item && selectedSlot.item.qrId === currentItemQrId);
    const hasSlotConflict = selectedSlot?.status === 'conflict';

    return (
        <div className={`space-y-3 ${styles.locationBox}`}>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Typ av lagerplats">
                {([
                    { value: 'rack', label: 'Grenställ' },
                    { value: 'unplaced', label: 'Ej placerad' },
                    { value: 'custom', label: 'Annan plats' }
                ] as Array<{ value: LocationMode; label: string }>).map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        disabled={disabled}
                        aria-pressed={mode === option.value}
                        onClick={() => handleSelectMode(option.value)}
                        className={`min-h-9 rounded-md border px-3 py-1.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50 ${
                            mode === option.value ? styles.pillActive : styles.pillIdle
                        }`}
                    >
                        {option.label}
                    </button>
                ))}
            </div>

            {mode === 'rack' ? (
                <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2">
                        <label className="flex flex-col gap-1">
                            <span className={styles.label}>Grenställ</span>
                            <select
                                aria-label="Grenställ"
                                value={rackState.rack}
                                disabled={disabled}
                                onChange={(event) => updateRackPart({ rack: Number(event.target.value) as BahamaRackNumber })}
                                className={styles.field}
                            >
                                {([1, 2, 3, 4] as BahamaRackNumber[]).map((rackNumber) => (
                                    <option key={rackNumber} value={rackNumber}>{rackNumber}</option>
                                ))}
                            </select>
                        </label>
                        <label className="flex flex-col gap-1">
                            <span className={styles.label}>Våning</span>
                            <select
                                aria-label="Våning"
                                value={rackState.floor}
                                disabled={disabled}
                                onChange={(event) => updateRackPart({ floor: Number(event.target.value) as BahamaFloorNumber })}
                                className={styles.field}
                            >
                                {([5, 4, 3, 2, 1] as BahamaFloorNumber[]).map((floorNumber) => (
                                    <option key={floorNumber} value={floorNumber}>{floorNumber}</option>
                                ))}
                            </select>
                        </label>
                        <label className="flex flex-col gap-1">
                            <span className={styles.label}>Djup</span>
                            <select
                                aria-label="Djup"
                                value={rackState.depth}
                                disabled={disabled}
                                onChange={(event) => updateRackPart({ depth: event.target.value as BahamaStorageDepth })}
                                className={styles.field}
                            >
                                <option value="front">Främre</option>
                                <option value="back">Bakre</option>
                            </select>
                        </label>
                    </div>

                    {grouping ? (
                        hasSlotConflict ? (
                            <p role="alert" className={`m-0 flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium ${styles.statusDanger}`}>
                                <IconAlertTriangle size={15} className="shrink-0" aria-hidden="true" />
                                Platskonflikt på den här platsen. Välj en annan plats.
                            </p>
                        ) : occupiedByOther ? (
                            <p role="alert" className={`m-0 flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium ${styles.statusWarn}`}>
                                <IconAlertTriangle size={15} className="shrink-0" aria-hidden="true" />
                                Upptagen av {occupiedByOther.id}. Välj en ledig plats.
                            </p>
                        ) : (
                            <p role="status" className={`m-0 flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium ${styles.statusOk}`}>
                                {isCurrentSlot ? <IconMapPin size={15} className="shrink-0" aria-hidden="true" /> : <IconCheck size={15} className="shrink-0" aria-hidden="true" />}
                                {isCurrentSlot ? 'Nuvarande lagerplats.' : 'Ledig plats.'}
                            </p>
                        )
                    ) : null}
                </div>
            ) : mode === 'custom' ? (
                <input
                    type="text"
                    value={value}
                    onChange={(event) => emitValue(event.target.value)}
                    disabled={disabled}
                    className={styles.field}
                    placeholder="T.ex. Utställning eller Ute"
                    aria-label="Annan lagerplats"
                />
            ) : null}
        </div>
    );
}

export interface BahamaItemFormFieldsProps {
    formData: BahamaInventoryV2Item;
    onChange: (updater: (prev: BahamaInventoryV2Item) => BahamaInventoryV2Item) => void;
    disabled: boolean;
    surface: BahamaFormSurface;
    grouping?: BahamaStorageGrouping;
    defaultRack?: BahamaRackNumber;
    currentItemQrId?: string | null;
    autoFocusId?: boolean;
}

export function BahamaItemFormFields({
    formData,
    onChange,
    disabled,
    surface,
    grouping,
    defaultRack = 1,
    currentItemQrId = null,
    autoFocusId = false
}: BahamaItemFormFieldsProps) {
    const styles = SURFACE_CLASSES[surface];
    const sizeOptionGroups = useMemo(() => getBahamaGroupedSizeOptions(formData.type), [formData.type]);

    const updateField = (field: keyof Pick<BahamaInventoryV2Item, 'id' | 'comment'>) => (
        event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        const value = event.target.value;
        onChange((prev) => ({ ...prev, [field]: value }));
    };

    const updateStatus = (event: ChangeEvent<HTMLSelectElement>) => {
        onChange((prev) => ({ ...prev, status: event.target.value as BahamaInventoryStatus }));
    };

    const updateFieldValue = (field: keyof Pick<BahamaInventoryV2Item, 'type' | 'size' | 'location'>) => (value: string) => {
        onChange((prev) => ({ ...prev, [field]: value }));
    };

    const updatePropertyValue = (field: keyof BahamaInventoryV2Item['properties']) => (value: string) => {
        onChange((prev) => ({
            ...prev,
            properties: {
                ...prev.properties,
                [field]: value
            }
        }));
    };

    const [manualValueText, setManualValueText] = useState<string>(() => (
        formData.manualValueSek !== undefined ? String(formData.manualValueSek) : ''
    ));

    useEffect(() => {
        setManualValueText(formData.manualValueSek !== undefined ? String(formData.manualValueSek) : '');
    }, [formData.qrId, formData.manualValueSek]);

    const handleManualValueChange = (event: ChangeEvent<HTMLInputElement>) => {
        const raw = event.target.value;
        setManualValueText(raw);
        const parsed = normalizeManualValueSek(raw);
        onChange((prev) => {
            const { manualValueSek: _prevManual, ...rest } = prev;
            return parsed !== undefined ? { ...rest, manualValueSek: parsed } : rest;
        });
    };

    const handleClearManualValue = () => {
        setManualValueText('');
        onChange((prev) => {
            const { manualValueSek: _prevManual, ...rest } = prev;
            return rest;
        });
    };

    return (
        <div className="space-y-5">
            <section className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Lager-ID" surface={surface}>
                        <input
                            autoFocus={autoFocusId}
                            type="text"
                            value={formData.id}
                            onChange={updateField('id')}
                            disabled={disabled}
                            className={styles.field}
                            placeholder="BA-001"
                            aria-label="Lager-ID"
                        />
                    </Field>
                    <Field label="Status" surface={surface}>
                        <select
                            value={formData.status}
                            onChange={updateStatus}
                            disabled={disabled}
                            className={styles.field}
                            aria-label="Status"
                        >
                            {BAHAMA_STATUS_OPTIONS.map((status) => (
                                <option key={status.value} value={status.value}>{status.label}</option>
                            ))}
                        </select>
                    </Field>
                </div>

                <Field label="Typ" surface={surface}>
                    <QuickSelectField
                        label="Typ"
                        value={formData.type}
                        onValueChange={updateFieldValue('type')}
                        disabled={disabled}
                        placeholder="T.ex. Specialmodell"
                        options={BAHAMA_TYPE_OPTIONS}
                        surface={surface}
                    />
                </Field>

                <Field label="Storlek" surface={surface}>
                    <PresetTextInput
                        value={formData.size}
                        onValueChange={updateFieldValue('size')}
                        disabled={disabled}
                        placeholder="4x4"
                        options={[]}
                        optionGroups={sizeOptionGroups}
                        surface={surface}
                        ariaLabel="Storlek"
                    />
                </Field>

                <Field label="Lagerplats" surface={surface}>
                    <BahamaLocationField
                        value={formData.location}
                        onValueChange={updateFieldValue('location')}
                        disabled={disabled}
                        grouping={grouping}
                        defaultRack={defaultRack}
                        currentItemQrId={currentItemQrId}
                        surface={surface}
                    />
                </Field>
            </section>

            <section className="space-y-3.5">
                <h4 className={styles.sectionHeading}>Egenskaper</h4>

                <Field label="Stativ" surface={surface}>
                    <QuickSelectField
                        label="Stativ"
                        value={formData.properties.stativ}
                        onValueChange={updatePropertyValue('stativ')}
                        disabled={disabled}
                        placeholder="T.ex. RAL 8019"
                        options={BAHAMA_FRAME_OPTIONS}
                        surface={surface}
                    />
                </Field>

                <Field label="Textil" surface={surface}>
                    <PresetTextInput
                        value={formData.properties.textil}
                        onValueChange={updatePropertyValue('textil')}
                        disabled={disabled}
                        placeholder="9947 - mushroom"
                        options={[]}
                        optionGroups={BAHAMA_TEXTILE_OPTION_GROUPS}
                        surface={surface}
                        ariaLabel="Textil"
                    />
                </Field>

                <Field label="Fot" surface={surface}>
                    <QuickSelectField
                        label="Fot"
                        value={formData.properties.fot}
                        onValueChange={updatePropertyValue('fot')}
                        disabled={disabled}
                        placeholder="T.ex. Specialfot"
                        options={BAHAMA_FOOT_OPTIONS}
                        surface={surface}
                    />
                </Field>

                <Field label="Belysning" surface={surface}>
                    <QuickSelectField
                        label="Belysning"
                        value={formData.properties.belysning}
                        onValueChange={updatePropertyValue('belysning')}
                        disabled={disabled}
                        placeholder="T.ex. LED"
                        options={BAHAMA_LIGHTING_OPTIONS}
                        surface={surface}
                    />
                </Field>

                <Field label="Värme" surface={surface}>
                    <QuickSelectField
                        label="Värme"
                        value={formData.properties.varme}
                        onValueChange={updatePropertyValue('varme')}
                        disabled={disabled}
                        placeholder="T.ex. Infravärme"
                        options={BAHAMA_HEAT_OPTIONS}
                        surface={surface}
                    />
                </Field>
            </section>

            <Field label="Eget lagervärde (kr)" surface={surface}>
                <div className="flex items-center gap-2">
                    <input
                        type="text"
                        inputMode="numeric"
                        value={manualValueText}
                        onChange={handleManualValueChange}
                        disabled={disabled}
                        className={styles.field}
                        placeholder="Automatiskt från katalog"
                        aria-label="Eget lagervärde i SEK"
                    />
                    {!disabled && manualValueText.trim().length > 0 ? (
                        <button
                            type="button"
                            onClick={handleClearManualValue}
                            className={`shrink-0 rounded-md border px-2.5 py-2 text-xs font-semibold transition-colors ${styles.pillIdle}`}
                        >
                            Rensa
                        </button>
                    ) : null}
                </div>
            </Field>

            <Field label="Kommentar" surface={surface}>
                <textarea
                    rows={3}
                    value={formData.comment}
                    onChange={updateField('comment')}
                    disabled={disabled}
                    className={`${styles.field} resize-none`}
                    placeholder="Intern kommentar"
                    aria-label="Kommentar"
                />
            </Field>
        </div>
    );
}
