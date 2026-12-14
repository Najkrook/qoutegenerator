import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense, type DragEvent } from 'react';
import { useAuth } from '../store/AuthContext';
import {
    db,
    collection,
    onSnapshot,
    collectionGroup,
    addDoc,
    deleteDoc,
    doc,
    runTransaction
} from '../services/firebase';
import {
    dismissNotification,
    notifyAction,
    notifySuccess,
    confirmAction,
    notifyError
} from '../services/notificationService';
import { normalizeQuoteMetadata } from '../services/quoteRepository';
import {
    changeAcceptance, createLinkedProject, dismissPlanning, needsPlanning, prepareProject,
    projectComplete, projectIdFor, projectStatus, projectStatuses
} from '../services/projectPlanning';
import { QuoteAcceptance } from '../components/features/QuoteAcceptance';
import { Button } from '../components/ui/Button';
import { normalizeAllowedValue, readSnapshotData } from '../utils/runtime';
import type {
    AcceptedRevision,
    BookingStatus,
    PlannerGroup,
    PlannerProjectType,
    QuoteMetadata,
    QuoteReference,
    ProjectStatus,
    PlannerContractor,
    PlannerPriority,
    PlannerProject,
    PlannerProjectDetailsPatch,
    PlannerProps,
    SnapshotSource
} from '../types/contracts';
import { Modal } from '../components/ui/Modal';
import { IconPlus, IconClipboardCheck, IconFileText } from '@tabler/icons-react';
import { PlannerBoard, needsReview } from './PlannerBoard';
import {
    addPlannerAssignee, boardFields, bookingAfterEdit, bookings, changeLead, CONTRACTOR_OPTIONS, dateWeek,
    getISOWeekString, getPlannerAssigneeLabel, moveFields, normalizePlannerAssignees, PLANNER_ASSIGNEE_OPTIONS,
    PRIORITY_OPTIONS, projectTypes, removePlannerAssignee, templateFor, shiftWeek, isInvoiceHistory, workTasks, unfinishedOnCompletion
} from '../services/plannerBoard';

export { addPlannerAssignee, normalizePlannerAssignees, PLANNER_ASSIGNEE_OPTIONS, removePlannerAssignee };

interface PlannerProjectDocument extends Omit<PlannerProject, 'id'> {}

const QuotePdfPreview = lazy(() => import('../components/features/QuotePdfPreview').then(m => ({ default: m.QuotePdfPreview })));

interface PlannerWeekSummary {
    week: string;
    totalCount: number;
    doneCount: number;
    completionRatio: number;
}

interface ProjectDetailsModalProps {
    project: PlannerProject;
    quote?: QuoteMetadata;
    creating?: boolean;
    onClose: () => void;
    onSave: (updates: PlannerProjectDetailsPatch) => Promise<void>;
}

const PLANNER_COLLECTION_PATH = 'planner_projects';

function compareISOWeekStrings(left: string, right: string): number {
    return left.localeCompare(right);
}

function generateCurrentAndFutureWeeks(currentDate = new Date(), weeksAhead = 8): string[] {
    const weeks: string[] = [];
    const current = getISOWeekString(currentDate);
    for (let i = 0; i <= weeksAhead; i += 1) weeks.push(shiftWeek(current, i));
    return weeks;
}

export function getWeekCompletionTone(
    summary: Pick<PlannerWeekSummary, 'totalCount' | 'completionRatio'>
): 'success' | 'warning' | 'danger' | null {
    if ((summary.totalCount || 0) <= 0) return null;
    if (summary.completionRatio >= 1) return 'success';
    if (summary.completionRatio > 0.3) return 'warning';
    return 'danger';
}

export function buildPlannerWeekSummaries(
    projects: PlannerProject[] = [],
    currentDate = new Date(),
    futureWeeksAhead = 8
): PlannerWeekSummary[] {
    const currentWeek = getISOWeekString(currentDate);
    const futureWeeks = generateCurrentAndFutureWeeks(currentDate, futureWeeksAhead);
    const weekStats = projects.reduce<Record<string, { totalCount: number; doneCount: number }>>((acc, project) => {
        const week = String(project.week || '').trim();
        if (!week) return acc;

        if (!acc[week]) {
            acc[week] = { totalCount: 0, doneCount: 0 };
        }

        const status = projectStatus(project);
        if (status === 'cancelled') return acc;
        acc[week].totalCount += 1;
        if (projectComplete(status)) {
            acc[week].doneCount += 1;
        }

        return acc;
    }, {});

    const visibleWeeks = new Set<string>(futureWeeks);
    Object.keys(weekStats).forEach((week) => {
        visibleWeeks.add(week);
    });

    return Array.from(visibleWeeks)
        .map((week) => {
            const stats = weekStats[week] || { totalCount: 0, doneCount: 0 };
            const completionRatio = stats.totalCount > 0 ? stats.doneCount / stats.totalCount : 0;

            return {
                week,
                totalCount: stats.totalCount,
                doneCount: stats.doneCount,
                completionRatio
            };
        })
        .filter((summary) => (
            weekStats[summary.week] || compareISOWeekStrings(summary.week, currentWeek) >= 0
        ))
        .sort((left, right) => compareISOWeekStrings(left.week, right.week));
}

function normalizePlannerContractor(value: string): PlannerContractor {
    return normalizeAllowedValue(value, CONTRACTOR_OPTIONS, '');
}

function normalizePlannerPriority(value: string): PlannerPriority {
    return normalizeAllowedValue(value, PRIORITY_OPTIONS, 'Normal');
}

export function normalizePlannerProject(snapshot: SnapshotSource & { id?: unknown }): PlannerProject {
    const raw = readSnapshotData<PlannerProjectDocument>(snapshot);
    const status = projectStatus(raw);

    return {
        id: String(snapshot.id || ''),
        title: typeof raw.title === 'string' ? raw.title : '',
        status,
        done: projectComplete(status),
        contact: typeof raw.contact === 'string' ? raw.contact : '',
        email: typeof raw.email === 'string' ? raw.email : '',
        reviewedAtMs: Number(raw.reviewedAtMs) || 0,
        sourceQuote: raw.sourceQuote?.ownerUid && raw.sourceQuote.quoteId ? raw.sourceQuote : undefined,
        contractor: normalizePlannerContractor(String(raw.contractor || '')),
        priority: normalizePlannerPriority(String(raw.priority || 'Normal')),
        createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : 0,
        createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
        week: typeof raw.week === 'string' ? raw.week : '',
        address: typeof raw.address === 'string' ? raw.address : '',
        phone: typeof raw.phone === 'string' ? raw.phone : '',
        notes: typeof raw.notes === 'string' ? raw.notes : '',
        ...boardFields(raw)
    };
}

type PlanningQuote = QuoteMetadata & QuoteReference;

type BoardChange = { project: PlannerProject; updates: Partial<PlannerProject> };

async function confirmCompletion(project: PlannerProject, updates: Partial<PlannerProject>, creating = false) {
    const unfinished = unfinishedOnCompletion(project, updates, creating);
    if (!unfinished.length) return true;
    return confirmAction({
        title: 'Projektet har uppgifter kvar',
        message: [project.title, ...unfinished.map(item => '• ' + item.text), '', 'Vill du ändå byta status till ' + projectStatuses[updates.status] + '?'].join('\n'),
        cancelText: 'Gå tillbaka',
        confirmText: 'Fortsätt ändå',
        tone: 'neutral'
    });
}

async function writeChanges(changes: BoardChange[]) {
    await runTransaction(db, async tx => {
        const refs = changes.map(({ project }) => doc(db, PLANNER_COLLECTION_PATH, project.id));
        const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
        changes.forEach(({ project, updates }, i) => {
            const snap = snapshots[i];
            if (!snap.exists() || JSON.stringify(normalizePlannerProject(snap)) !== JSON.stringify(project)) {
                throw new Error('Projektet har ändrats.');
            }
            tx.update(refs[i], { ...updates });
        });
    });
}

async function changeProjects(changes: BoardChange[]) {
    await writeChanges(changes);
    const reset = changes.some(({project, updates}) =>
        project.booking === 'confirmed' && updates.booking && updates.booking !== 'confirmed');
    const dateCleared = changes.some(({project, updates}) => project.date && updates.date === '' && updates.week !== project.week);
    const undo = changes.map(({project, updates}) => ({
        project: normalizePlannerProject({ id: project.id, data: () => ({ ...project, ...updates }) }),
        updates: Object.fromEntries(Object.keys(updates).map(key => [key, project[key]]))
    }));
    const feedback = [];
    if (dateCleared) feedback.push('Veckan ändrades och datumet togs bort.');
    if (reset) feedback.push('Bekräftelsen togs bort.');
    if (!feedback.length) feedback.push('Projektet uppdaterades.');
    notifyAction({
        message: changes[0].project.title + ' · ' + feedback.join(' '),
        actionLabel: 'Ångra',
        onAction: async () => {
            try {
                await writeChanges(undo);
            } catch {
                notifyError('Kunde inte ångra. Kontrollera projektets senaste uppgifter.');
            }
        }
    });
}

export function Planner({ source, onCloseSource }: PlannerProps) {
    const { user } = useAuth();
    const [allProjects, setAllProjects] = useState<PlannerProject[]>([]);
    const [quotes, setQuotes] = useState<Map<string, PlanningQuote> | null>(null);
    const [quoteError, setQuoteError] = useState(false);
    const [historical, setHistorical] = useState<PlanningQuote | null>(null);
    const [draftChoice, setDraftChoice] = useState<AcceptedRevision>();
    const [queue, setQueue] = useState<'waiting' | 'review' | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [selectedProjectDetails, setSelectedProjectDetails] = useState<PlannerProject | null>(null);
    const currentWeek = getISOWeekString(new Date());
    const [selectedWeek, setSelectedWeek] = useState(() => currentWeek);
    const pendingDeleteRef = useRef<Record<string, {
        project: PlannerProject;
        timeoutId: ReturnType<typeof setTimeout>;
        notificationId: string;
    }>>({});

    useEffect(() => onSnapshot(collection(db, PLANNER_COLLECTION_PATH), snapshot => {
        setAllProjects(snapshot.docs
            .filter(entry => !pendingDeleteRef.current[entry.id])
            .map(entry => normalizePlannerProject(entry))
            .sort((a, b) => b.createdAt - a.createdAt));
        setLoading(false);
    }, () => {
        notifyError('Kunde inte ladda projektplaneringen.');
        setLoading(false);
    }), []);

    useEffect(() => onSnapshot(collectionGroup(db, 'quotes'), snapshot => {
        const next = new Map<string, PlanningQuote>();
        for (const entry of snapshot.docs) {
            const ownerUid = entry.ref.parent.parent?.id;
            if (!ownerUid) continue;
            const quote = { ...normalizeQuoteMetadata(entry.id, entry.data()), ownerUid };
            if (quote.confirmedInternal) next.set(projectIdFor(quote), quote);
        }
        setQuotes(next);
    }, () => setQuoteError(true)), []);

    const waiting = useMemo(() => {
        const linked = new Set(allProjects.map(project => project.id));
        return Array.from(quotes?.values() || []).filter(quote => needsPlanning(quote) && !linked.has(projectIdFor(quote)));
    }, [quotes, allProjects]);

    const review = allProjects.filter(p => needsReview(p, quotes?.get(p.id)));
    const openRequest = useRef(0);
    const selectProject = (project: PlannerProject | null, choice?: AcceptedRevision) => {
        openRequest.current++;
        setSaving(false);
        setDraftChoice(choice);
        setSelectedProjectDetails(project);
    };
    const openQuote = async (quote: PlanningQuote, request = ++openRequest.current) => {
        if (request !== openRequest.current) return;
        const existing = allProjects.find(p => p.id === projectIdFor(quote));
        if (existing) {
            setSelectedWeek(existing.week || currentWeek);
            selectProject(existing);
            return;
        }
        if (quote.status !== 'won') return notifyError('Offerten är inte längre vunnen.');
        if (!quote.acceptedRevision) {
            setHistorical(quote);
            return;
        }
        setSaving(true);
        try {
            const draft = await prepareProject({ ownerUid: quote.ownerUid, quoteId: quote.quoteId }, quote, user?.email || '');
            if (request === openRequest.current) selectProject(draft, quote.acceptedRevision);
        } catch {
            if (request === openRequest.current) notifyError('Kunde inte läsa offertens uppgifter. Försök igen.');
        } finally {
            if (request === openRequest.current) setSaving(false);
        }
    };

    const openedSource = useRef('');
    useEffect(() => {
        if (!source) {
            openedSource.current = '';
            return;
        }
        if (loading || !quotes) return;
        const key = projectIdFor(source);
        if (openedSource.current === key) return;
        openedSource.current = key;
        const quote = quotes.get(key);
        if (quote) void openQuote(quote);
        else notifyError('Planeringen kräver en intern offert med bekräftat ursprung.');
        onCloseSource?.();
    }, [loading, quotes, source]);

    const dismiss = async (quote: PlanningQuote) => {
        if (!await confirmAction({
            title: 'Ingen planering krävs',
            message: 'Ta bort offerten från väntelistan? Du kan skapa projektet från historiken senare.',
            confirmText: 'Ta bort från listan',
            cancelText: 'Avbryt'
        })) return;
        try {
            await dismissPlanning(quote, quote.acceptedRevision);
        } catch {
            notifyError('Kunde inte ta bort offerten från väntelistan. Läs in sidan igen.');
        }
    };

    const weekSummaries = useMemo(
        () => buildPlannerWeekSummaries(allProjects, new Date()),
        [allProjects]
    );

    useEffect(() => () => {
        Object.values(pendingDeleteRef.current).forEach((pendingDelete) => {
            clearTimeout(pendingDelete.timeoutId);
            dismissNotification(pendingDelete.notificationId);
        });
        pendingDeleteRef.current = {};
    }, []);

    const addProject = (group: PlannerGroup, value: string) => {
        const draft: PlannerProject = {
            id: '', title: '', createdBy: user?.email || '', createdAt: Date.now(), contractor: '', priority: 'Normal',
            week: '', status: 'unscheduled', done: false, projectType: 'Montage', booking: 'unbooked', date: '',
            assignees: [], responsible: ''
        };
        selectProject({ ...draft, ...moveFields(draft, group, value) });
    };

    const saveProject = async (project: PlannerProject, updates: PlannerProjectDetailsPatch) => {
        let next: PlannerProject = { ...project, ...updates };
        if (draftChoice) {
            const existing = await createLinkedProject(next, draftChoice);
            if (existing) next = normalizePlannerProject(existing);
            notifySuccess(existing ? 'Projektet finns redan. Den befintliga bokningen behölls.' : 'Projektet har skapats.');
        } else if (!project.id) {
            const { id, ...fields } = next;
            await addDoc(collection(db, PLANNER_COLLECTION_PATH), fields);
            notifySuccess('Projektet har skapats.');
        } else {
            await changeProjects([{ project, updates }]);
        }
        if (draftChoice || !project.id || next.week !== project.week) {
            setSelectedWeek(next.week || currentWeek);
            setQueue(null);
        }
    };

    const handleMove = async (changes: BoardChange[]) => {
        try {
            for (const { project, updates } of changes) {
                if (!await confirmCompletion(project, updates)) return;
            }
            await changeProjects(changes);
        } catch {
            notifyError('Kunde inte uppdatera projektet. Kontrollera de senaste uppgifterna och försök igen.');
        }
    };

    const restoreDeletedProject = useCallback((project: PlannerProject) => {
        setAllProjects((prev) => {
            if (prev.some((entry) => entry.id === project.id)) {
                return prev;
            }

            return [...prev, project].sort((a, b) => b.createdAt - a.createdAt);
        });
    }, []);

    const clearPendingDelete = useCallback((projectId: string) => {
        const pendingDelete = pendingDeleteRef.current[projectId];
        if (!pendingDelete) return null;

        clearTimeout(pendingDelete.timeoutId);
        delete pendingDeleteRef.current[projectId];
        return pendingDelete;
    }, []);

    const finalizeDelete = useCallback(async (projectId: string) => {
        const pendingDelete = clearPendingDelete(projectId);
        if (!pendingDelete) return;

        dismissNotification(pendingDelete.notificationId);

        try {
            await deleteDoc(doc(db, PLANNER_COLLECTION_PATH, projectId));
        } catch (error) {
            console.error('Failed to delete project:', error);
            restoreDeletedProject(pendingDelete.project);
            notifyError('Kunde inte ta bort projektet.');
        }
    }, [clearPendingDelete, restoreDeletedProject]);

    const handleUndoDelete = useCallback((projectId: string) => {
        const pendingDelete = clearPendingDelete(projectId);
        if (!pendingDelete) return;

        dismissNotification(pendingDelete.notificationId);
        restoreDeletedProject(pendingDelete.project);
    }, [clearPendingDelete, restoreDeletedProject]);

    const handleDelete = (project: PlannerProject) => {
        setAllProjects((prev) => prev.filter((entry) => entry.id !== project.id));
        const timeoutId = setTimeout(() => {
            void finalizeDelete(project.id);
        }, 5000);

        const notificationId = notifyAction({
            message: `"${project.title}" raderades`,
            actionLabel: 'Ångra',
            onAction: () => handleUndoDelete(project.id),
            onDismiss: () => finalizeDelete(project.id)
        });

        pendingDeleteRef.current[project.id] = {
            project,
            timeoutId,
            notificationId
        };
    };

    return (
        <div className="min-w-0 w-full p-3 text-text sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="m-0 text-xl font-semibold tracking-tight sm:text-3xl">Projektplanerare</h1>
                <Button variant="primary" className="gap-1" onClick={() => addProject('week', '')}><IconPlus size={18}/>Nytt projekt</Button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" className="gap-2" variant={queue === 'waiting' ? 'primary' : 'secondary'}
                    aria-expanded={queue === 'waiting'} onClick={() => setQueue(queue === 'waiting' ? null : 'waiting')}>
                    <IconFileText size={16}/>Vunna offerter <span>{waiting.length}</span>
                </Button>
                <Button size="sm" className="gap-2" variant={queue === 'review' ? 'primary' : review.length ? 'warning' : 'secondary'}
                    aria-expanded={queue === 'review'} onClick={() => setQueue(queue === 'review' ? null : 'review')}>
                    <IconClipboardCheck size={16}/>Kräver granskning <span>{review.length}</span>
                </Button>
            </div>
            {quoteError && <p role="alert" className="my-4 text-danger-text">Kunde inte läsa offertstatus. Läs in sidan igen innan du bekräftar bokningar.</p>}
            {queue === 'waiting' && <div className="my-4 space-y-3">
                {loading || (!quotes && !quoteError) ? <p>Laddar offerter…</p> : !quoteError && !waiting.length && <p>Inga vunna offerter väntar på planering.</p>}
                {!loading && waiting.map(quote => <article key={projectIdFor(quote)} className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-border bg-surface p-4">
                    <div>
                        <h3 className="font-semibold text-text">{quote.reference || quote.company || quote.customerName || quote.quoteNumber}</h3>
                        <p className="text-sm text-text-muted">{quote.company} · {quote.quoteNumber} · Godkänd v{quote.acceptedRevision.version}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button disabled={saving} onClick={() => void dismiss(quote)}>Ingen planering krävs</Button>
                        <Button disabled={saving} variant="primary" onClick={() => void openQuote(quote)}>Skapa projekt</Button>
                    </div>
                </article>)}
            </div>}
            {queue === 'review' && <div className="my-4 space-y-2">
                {!loading && quotes && !review.length && <p>Inga bokningar behöver granskas.</p>}
                {review.map(project => <div key={project.id} className="flex items-center justify-between rounded-panel border border-warning-border bg-warning-bg p-3 text-sm text-warning-text">
                    <span>{project.title} · {project.week || 'Ej planerad'}</span>
                    <Button size="sm" onClick={() => selectProject(project)}>Granska</Button>
                </div>)}
            </div>}
            {loading && <p role="status">Laddar projekt...</p>}
            <PlannerBoard projects={allProjects} quotes={quotes} weeks={weekSummaries.map(s => s.week)}
                week={selectedWeek} navigate={setSelectedWeek} open={project => selectProject(project)} add={addProject}
                remove={handleDelete} move={handleMove} invoice={project => handleMove([{ project, updates: { status:'invoice', done:true } }])}/>

            {historical && <QuoteAcceptance historical ownerUid={historical.ownerUid} quoteId={historical.quoteId}
                onClose={() => setHistorical(null)}
                onConfirm={async choice => {
                    setHistorical(null);
                    try {
                        const request = ++openRequest.current;
                        const updated = await changeAcceptance(historical, undefined, choice, { uid: user.uid, email: user.email });
                        await openQuote(updated, request);
                    } catch {
                        notifyError('Kunde inte bekräfta versionen. Läs in offerten igen.');
                    }
                }} />}
            {selectedProjectDetails && (
                <ProjectDetailsModal
                    key={selectedProjectDetails.id}
                    project={selectedProjectDetails}
                    quote={quotes?.get(selectedProjectDetails.id)}
                    creating={Boolean(draftChoice) || !selectedProjectDetails.id}
                    onClose={() => selectProject(null)}
                    onSave={updates => saveProject(selectedProjectDetails, updates)}
                />
            )}

        </div>
    );
}

const control = 'mt-1 w-full min-w-0 rounded-control border border-control-border bg-input px-3 py-2 text-sm font-normal text-text';

export function ProjectDetailsModal({ project, quote, creating, onClose, onSave }: ProjectDetailsModalProps) {
    const [title, setTitle] = useState(project.title);
    const [email, setEmail] = useState(project.email || '');
    const [contact, setContact] = useState(project.contact || '');
    const [priority, setPriority] = useState(project.priority);
    const [contractor, setContractor] = useState(project.contractor);
    const [week, setWeek] = useState(project.week);
    const [status, setStatus] = useState(projectStatus(project));
    const [preview, setPreview] = useState<AcceptedRevision>();
    const [reviewed, setReviewed] = useState(0);
    const warning = needsReview(project, quote);
    const [city, setCity] = useState(project.city || '');
    const [product, setProduct] = useState(project.product || '');
    const [date, setDate] = useState(project.date || '');
    const [booking, setBooking] = useState<BookingStatus>(project.booking || 'unbooked');
    const [projectType, setType] = useState<PlannerProjectType | ''>(project.projectType ?? (creating ? 'Montage' : ''));
    const history = (project.checklist ?? []).filter(isInvoiceHistory);
    const [checklist, setChecklist] = useState(() => workTasks(project.checklist ?? templateFor(projectType)));
    const [task, setTask] = useState('');
    const completed = checklist.filter(item => item.done).length;
    const reservedTask = isInvoiceHistory({ text: task });
    const updatedChecklist = task.trim() && !reservedTask ? [...checklist, { text: task.trim(), done: false }] : checklist;
    const addTask = () => {
        if (reservedTask) return;
        setChecklist(updatedChecklist);
        setTask('');
    };
    const effectiveBooking = bookingAfterEdit(project, { week, contractor, date, booking });
    const reset = booking === 'confirmed' && effectiveBooking !== booking;
    const invalidWeek = week && (!/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(week) || shiftWeek(week, 0) !== week);
    const [clearedDate, setClearedDate] = useState('');
    const selectWeek = (value: string) => {
        if (value !== week && date) {
            setClearedDate(date);
            setDate('');
        }
        setWeek(value);
        if (status === 'unscheduled' || status === 'scheduled') setStatus(value ? 'scheduled' : 'unscheduled');
    };
    const selectStatus = (value: ProjectStatus) => {
        setStatus(value);
        if (value === 'unscheduled') {
            selectWeek('');
        }
    };
    const [address, setAddress] = useState(project.address || '');
    const [phone, setPhone] = useState(project.phone || '');
    const [notes, setNotes] = useState(project.notes || '');
    const [assignees, setAssignees] = useState<string[]>(() => normalizePlannerAssignees(project.assignees));
    const [saving, setSaving] = useState(false);
    const [lead, setLead] = useState(project.responsible ?? assignees[0] ?? '');
    const responsible = assignees.includes(lead) ? lead : '';
    const [isAssigneeDragOver, setIsAssigneeDragOver] = useState(false);

    const handleSave = async () => {
        setSaving(true);
        try {
            const updates: PlannerProjectDetailsPatch = {
                title: title.trim(), contact, email, week, contractor, priority, status, done: projectComplete(status),
                address, phone, notes, assignees, responsible, projectType, city, product, date,
                booking: effectiveBooking, checklist: [...updatedChecklist, ...history],
                ...(reviewed && reviewed === quote?.reviewAtMs ? { reviewedAtMs: reviewed } : {})
            };
            if (!await confirmCompletion({ ...project, title: title.trim() }, updates, creating)) return;
            await onSave(updates);
            onClose();
        } catch {
            notifyError('Kunde inte spara projektet. Kontrollera uppgifterna och försök igen.');
        } finally {
            setSaving(false);
        }
    };

    const handleAssigneeDragStart = (event: DragEvent<HTMLButtonElement>, email: string) => {
        event.dataTransfer.setData('text/plain', email);
        event.dataTransfer.effectAllowed = 'move';
    };

    const handleAssigneeDragOver = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        if (!isAssigneeDragOver) {
            setIsAssigneeDragOver(true);
        }
    };

    const handleAssigneeDragLeave = (event: DragEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setIsAssigneeDragOver(false);
        }
    };

    const handleAssigneeDrop = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setIsAssigneeDragOver(false);
        const droppedEmail = event.dataTransfer.getData('text/plain');
        setAssignees((current) => addPlannerAssignee(current, droppedEmail));
    };

    const toggleAssignee = (email: string): void => {
        setAssignees((current) => (
            current.includes(email)
                ? removePlannerAssignee(current, email)
                : addPlannerAssignee(current, email)
        ));
    };

    return (
        <Modal
            onClose={onClose}
            title={creating ? 'Skapa projekt' : project.title}
            dismissible={!saving}
            description={project.sourceQuote ? 'Projekt från offert' : 'Manuellt projekt'}
            maxWidthClassName="max-w-4xl"
            footer={(
                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <Button disabled={saving} onClick={onClose}>
                        Avbryt
                    </Button>
                    <Button
                        onClick={() => void handleSave()}
                        disabled={saving || reservedTask || Boolean(invalidWeek) || !title.trim() || (status === 'scheduled' && !week)}
                        variant="primary"
                        data-testid="planner-assignee-save"
                    >
                        {saving ? 'Sparar...' : creating ? 'Skapa projekt' : 'Spara'}
                    </Button>
                </div>
            )}
        >
                <div className="flex flex-col gap-5 p-4 sm:p-6">
                    {warning && <section className="rounded-panel border border-warning-border bg-warning-bg p-4 text-sm text-warning-text">
                        <h3 className="font-semibold">Granska bokningen</h3>
                        <p className="my-2">{quote.status === 'lost' ? 'Affären är förlorad.' : 'Offertens status har ändrats.'} Bokningen ligger kvar tills du ändrar den.</p>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" onClick={() => { setReviewed(quote.reviewAtMs); setStatus(projectStatus(project)); setWeek(project.week); setDate(project.date || ''); setClearedDate(''); }}>Behåll bokning</Button>
                            <Button size="sm" onClick={() => { setReviewed(quote.reviewAtMs); selectStatus('unscheduled'); }}>Planera om</Button>
                            <Button size="sm" onClick={() => { setReviewed(quote.reviewAtMs); setStatus('cancelled'); }}>Avbryt projekt</Button>
                        </div>
                        {reviewed === quote.reviewAtMs && <p className="mt-2">Spara för att bekräfta granskningen · {projectStatuses[status]} {week}</p>}
                    </section>}
                    {project.sourceQuote && <section className="rounded-panel border border-border bg-surface p-4 text-sm">
                        {quote?.acceptedRevision ? <>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div><h3 className="font-semibold text-text">{quote.quoteNumber || 'Offert'} · Godkänd v{quote.acceptedRevision.version}</h3>
                                    <p className="mt-1 text-text-muted">{quote.company || quote.customerName} · Senaste version v{quote.latestVersion}</p>
                                </div>
                                <Button size="sm" onClick={() => setPreview(quote.acceptedRevision)}>Visa offert (PDF)</Button>
                            </div>
                            {!!quote.previousAccepted?.length && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                                <span className="text-text-muted">Tidigare godkända versioner</span>
                                {quote.previousAccepted.map((entry, index) => <Button key={index} size="sm" onClick={() => setPreview(entry)}>v{entry.version} · PDF</Button>)}
                            </div>}
                            {preview && <Suspense fallback={<p>Laddar PDF…</p>}>
                                <QuotePdfPreview quote={quote} ownerUid={project.sourceQuote.ownerUid} version={preview.version}
                                    revisionId={preview.revisionId} onClose={() => setPreview(undefined)} />
                            </Suspense>}
                        </> : 'Godkänd offert är inte tillgänglig.'}
                    </section>}
                    <section className="grid min-w-0 gap-4 text-xs font-semibold text-text-muted sm:grid-cols-2">
                        <label className="sm:col-span-2">Projektnamn<input className={control} value={title} onChange={event => setTitle(event.target.value)} /></label>
                        <label>Ort<input className={control} value={city} onChange={e => setCity(e.target.value)}/></label>
                        <label>Produkt eller uppdrag<input className={control} value={product} onChange={e => setProduct(e.target.value)}/></label>
                        <label>Planerad vecka<input className={control} type="week" value={week} onChange={event => selectWeek(event.target.value)} /></label>
                        <label>Ansvarig<select className={control} value={responsible} onChange={e => {
                            const next = changeLead({assignees, responsible}, e.target.value);
                            setLead(next.responsible);
                            setAssignees(next.assignees);
                        }}>
                            <option value="">Ej tilldelad</option>
                            {PLANNER_ASSIGNEE_OPTIONS.map(o => <option key={o.email} value={o.email}>{o.label}</option>)}
                        </select></label>
                        <label>Projekttyp<select className={control} value={projectType} onChange={e => {
                            const type = e.target.value as PlannerProjectType;
                            if (!checklist.length || (creating && JSON.stringify(checklist) === JSON.stringify(templateFor(projectType)))) {
                                setChecklist(templateFor(type));
                            }
                            setType(type);
                        }}>{!projectType && <option value="">Ej angiven</option>}{projectTypes.map(type => <option key={type}>{type}</option>)}</select></label>
                        <label>Datum (valfritt)<input className={control} type="date" value={date} onChange={e => {
                            if (e.target.value) selectWeek(dateWeek(e.target.value));
                            setDate(e.target.value);
                            setClearedDate('');
                        }}/></label>
                        {clearedDate && <p role="status" className="text-warning-text">Datumet {clearedDate} togs bort eftersom veckan ändrades.</p>}
                        {invalidWeek && <p className="text-warning-text">Ange år och vecka, till exempel 2027-W03.</p>}
                        {status === 'scheduled' && !week && <p className="text-warning-text">Välj en vecka för det planerade projektet.</p>}
                        <label>Projektstatus<select className={control} value={status} onChange={event => selectStatus(event.target.value as ProjectStatus)}>
                            {Object.entries(projectStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </select></label>
                        <label>Bokningsstatus<select className={control} value={effectiveBooking} disabled={!week || reset} onChange={e => setBooking(e.target.value as BookingStatus)}>
                            {Object.entries(bookings).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
                        </select></label>
                        {reset && <p role="status" className="text-warning-text">Ändringen tar bort den tidigare bekräftelsen.</p>}
                    </section>
                    <details open={!creating} className="rounded-panel border border-border bg-surface p-3">
                        <summary className="cursor-pointer text-sm font-semibold">Kontaktuppgifter och anteckningar</summary>
                        <div className="mt-4 grid gap-3 text-xs font-semibold text-text-muted sm:grid-cols-2">
                            <label>Kontaktperson<input className={control} value={contact} onChange={event => setContact(event.target.value)} /></label>
                            <label>Telefon<input type="tel" className={control} value={phone} onChange={e => setPhone(e.target.value)}/></label>
                            <label>E-post<input className={control} type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
                            <label>Adress<input className={control} value={address} onChange={e => setAddress(e.target.value)}/></label>
                            <label className="sm:col-span-2">Interna anteckningar<textarea rows={2} className={control} value={notes} onChange={e => setNotes(e.target.value)}/></label>
                        </div>
                    </details>
                    <details open={!creating} className="rounded-panel border border-border bg-surface p-3">
                        <summary className="cursor-pointer text-sm font-semibold">Checklista · {completed}/{checklist.length}</summary>
                        <div className="mt-3">
                            <div className="flex items-center justify-end text-sm text-text">
                                {projectType && projectType !== 'Internt' && <Button size="sm" variant="ghost" onClick={() => {
                                    const added = templateFor(projectType).filter(item => !checklist.some(t => t.text === item.text));
                                    setChecklist([...checklist, ...added]);
                                }}>Fyll på från mall</Button>}
                            </div>
                            <progress className="my-2 h-1.5 w-full accent-action" max={checklist.length || 1} value={completed}/>
                            {checklist.map((item, index) => <div key={index} className="flex items-center justify-between gap-2">
                                <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-normal text-text">
                                    <input type="checkbox" className="size-4 shrink-0 accent-action" checked={item.done} onChange={() =>
                                        setChecklist(checklist.map((t,i) => i === index ? {...item,done:!item.done} : t))}/>
                                    <span className={item.done ? 'break-all text-text-muted line-through' : 'break-all'}>{item.text}</span>
                                </label>
                                <Button size="sm" variant="ghost" aria-label={'Ta bort ' + item.text}
                                    onClick={() => setChecklist(checklist.filter((_,i) => i !== index))}>×</Button>
                            </div>)}
                            <div className="mt-2 flex items-center gap-2">
                                <input aria-label="Ny uppgift" className={control} placeholder="Ny uppgift" value={task} onChange={e => setTask(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTask(); } }}/>
                                <Button aria-label="Lägg till uppgift" onClick={addTask} disabled={!task.trim() || reservedTask}><IconPlus size={16}/></Button>
                            </div>
                            {reservedTask && <p role="alert">Använd projektstatusen Fakturerat för att registrera fakturering.</p>}
                            {history.map((item, index) => <p key={index} className="mt-3 text-xs text-text-muted">
                                Tidigare checklista · Fakturerat · {item.done ? 'Markerad' : 'Ej markerad'}
                            </p>)}
                        </div>
                    </details>
                    <details open={!creating} className="rounded-panel border border-border bg-surface p-3">
                        <summary className="cursor-pointer text-sm font-semibold">Etablerare, prioritet och medverkande</summary>
                        <div className="my-4 grid gap-3 text-xs font-semibold text-text-muted sm:grid-cols-2">
                            <label>Etablerare<select className={control} value={contractor} onChange={event => setContractor(normalizePlannerContractor(event.target.value))}>
                                {CONTRACTOR_OPTIONS.map(option => <option key={option} value={option}>{option || 'Ingen etablerare'}</option>)}
                            </select></label>
                            <label>Prioritet<select className={control} value={priority} onChange={event => setPriority(normalizePlannerPriority(event.target.value))}>
                                {PRIORITY_OPTIONS.map(option => <option key={option}>{option}</option>)}
                            </select></label>
                        </div>
                        <div className="mt-4 flex flex-col gap-2">
                            <p id="planner-assignee-pool-label" className="m-0 text-xs font-semibold uppercase tracking-wider text-text-muted">
                                {'Tillg\u00E4ngliga anv\u00E4ndare'}
                            </p>
                            <p className="m-0 text-xs text-text-muted">
                                Klicka för att tilldela eller ta bort. Du kan även dra en användare till listan.
                            </p>
                            <div
                                role="group"
                                aria-labelledby="planner-assignee-pool-label"
                                className="flex flex-wrap gap-2"
                                data-testid="planner-assignee-pool"
                            >
                                {PLANNER_ASSIGNEE_OPTIONS.map((option) => {
                                    const isAssigned = assignees.includes(option.email);

                                    return (
                                        <button
                                            key={option.email}
                                            type="button"
                                            draggable
                                            aria-label={`${isAssigned ? 'Ta bort' : 'Tilldela'} ${option.label}`}
                                            aria-pressed={isAssigned}
                                            onClick={() => toggleAssignee(option.email)}
                                            onDragStart={(event) => handleAssigneeDragStart(event, option.email)}
                                            className={`rounded-full border px-3 py-2 text-left transition-colors ${isAssigned ? 'border-action bg-action-soft text-action-soft-text' : 'border-control-border bg-surface-raised text-text hover:border-action/50 hover:bg-surface-hover'}`}
                                            title={option.email}
                                            data-testid={`planner-assignee-option-${option.email}`}
                                        >
                                            <span className="block text-xs font-semibold">{option.label}</span>
                                            <span className="block text-[11px] text-text-secondary">{option.email}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="mt-4 flex flex-col gap-2">
                            <p id="planner-assignee-selected-label" className="m-0 text-xs font-semibold uppercase tracking-wider text-text-muted">
                                Ansvarig och medverkande
                            </p>
                            <div
                                role="group"
                                aria-labelledby="planner-assignee-selected-label"
                                onDragOver={handleAssigneeDragOver}
                                onDragLeave={handleAssigneeDragLeave}
                                onDrop={handleAssigneeDrop}
                                className={`min-h-14 rounded-panel border border-dashed p-3 transition-colors ${isAssigneeDragOver ? 'border-action bg-action-soft' : 'border-border bg-surface'}`}
                                data-testid="planner-assignee-dropzone"
                            >
                                {assignees.length > 0 ? (
                                    <div className="flex flex-wrap gap-2">
                                        {assignees.map((assignee) => (
                                            <span
                                                key={assignee}
                                                className="inline-flex items-center gap-2 rounded-full border border-action/35 bg-action-soft px-3 py-1 text-xs font-semibold text-action-soft-text"
                                                title={assignee}
                                            >
                                                <span>{getPlannerAssigneeLabel(assignee)}{responsible === assignee && ' · Ansvarig'}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setAssignees((current) => removePlannerAssignee(current, assignee))}
                                                    className="cursor-pointer rounded px-1 py-0.5 text-action-soft-text underline-offset-2 hover:underline"
                                                    aria-label={`Ta bort ${assignee}`}
                                                    data-testid={`planner-assignee-remove-${assignee}`}
                                                >
                                                    Ta bort
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="m-0 text-sm text-text-muted">
                                        Välj en användare ovan eller dra hit för att tilldela.
                                    </p>
                                )}
                            </div>
                        </div>
                    </details>

                    {project.createdBy && <p className="text-xs text-text-muted">Skapad av {project.createdBy}</p>}
                </div>
        </Modal>
    );
}
