import type { BookingStatus, PlannerGroup, PlannerProject, PlannerProjectType, PlannerPriority, PlannerContractor, ProjectStatus } from '../types/contracts';
import { projectComplete } from './projectPlanning';

interface PlannerAssigneeOption {
    email: string;
    label: string;
}

export const PRIORITY_OPTIONS: PlannerPriority[] = ['Låg', 'Normal', 'Hög'];
export const CONTRACTOR_OPTIONS: PlannerContractor[] = ['', 'Stabil', 'Tavi'];
export const PLANNER_ASSIGNEE_OPTIONS: PlannerAssigneeOption[] = [
    { email: 'johan@brixx.se', label: 'Johan' },
    { email: 'info@brixx.se', label: 'Info' },
    { email: 'erik@brixx.se', label: 'Erik' }
];
function getPlannerAssigneeOption(email: string): PlannerAssigneeOption | undefined {
    return PLANNER_ASSIGNEE_OPTIONS.find((option) => option.email === email);
}

export function normalizePlannerAssignees(value: unknown): string[] {
    if (!Array.isArray(value)) return [];

    const normalized = value
        .map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
        .filter((entry) => Boolean(getPlannerAssigneeOption(entry)));

    return Array.from(new Set(normalized));
}

export function addPlannerAssignee(currentAssignees: string[] = [], email: string): string[] {
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!getPlannerAssigneeOption(normalizedEmail)) return [...currentAssignees];
    if (currentAssignees.includes(normalizedEmail)) return [...currentAssignees];
    return [...currentAssignees, normalizedEmail];
}

export function removePlannerAssignee(currentAssignees: string[] = [], email: string): string[] {
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    return currentAssignees.filter((entry) => entry !== normalizedEmail);
}

export function getPlannerAssigneeLabel(email: string): string {
    return getPlannerAssigneeOption(email)?.label || email;
}

export function getISOWeekString(date = new Date()): string {
    const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = utcDate.getUTCDay() || 7;
    utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((utcDate.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `${utcDate.getUTCFullYear()}-W${weekNo.toString().padStart(2, '0')}`;
}


const templates: Record<PlannerProjectType, string[]> = {
    Montage: ['Mått verifierade', 'Etablerare bokad', 'Material beställt', 'Leverans bekräftad', 'Montage genomfört'],
    Leverans: ['Material tillgängligt', 'Varor packade', 'Transport bokad', 'Kund informerad', 'Levererat'],
    Service: ['Kund kontaktad', 'Fel identifierat', 'Reservdelar beställda', 'Service genomförd'],
    Platsbesök: ['Tid bokad', 'Underlag förberett', 'Besök genomfört', 'Kund kontaktad efter besöket'],
    Mätning: ['Tid bokad', 'Mått tagna', 'Skiss uppdaterad'],
    Hämtning: ['Hämtning bokad', 'Varor hämtade', 'Lager uppdaterat'],
    Internt: []
};

export const projectTypes = Object.keys(templates) as PlannerProjectType[];
export const bookings: Record<BookingStatus, string> = {
    unbooked: 'Ej bokad', tentative: 'Preliminär', confirmed: 'Bekräftad'
};

export function isInvoiceHistory(item: { text: string }) {
    return item.text.trim().toLowerCase() === 'fakturerat';
}

export function workTasks(checklist: PlannerProject['checklist'] = []) {
    return checklist.filter(item => !isInvoiceHistory(item));
}

export function unfinishedOnCompletion(project: PlannerProject, updates: Partial<PlannerProject>, creating = false) {
    if (!updates.status || !projectComplete(updates.status) || (!creating && projectComplete(project.status))) return [];
    return workTasks(updates.checklist ?? project.checklist).filter(item => !item.done);
}

export function templateFor(type: PlannerProjectType | '') {
    if (!type) return [];
    return templates[type].map(text => ({ text, done: false }));
}

export function weekStart(week: string) {
    const [year, number] = week.split('-W').map(Number);
    const date = new Date(year, 0, 4, 12);
    date.setDate(4 - ((date.getDay() + 6) % 7) + (number - 1) * 7);
    return date;
}

export function shiftWeek(week: string, delta: number) {
    const date = weekStart(week);
    date.setDate(date.getDate() + delta * 7);
    return getISOWeekString(date);
}

export function weekRange(week: string) {
    const start = weekStart(week);
    const end = weekStart(week);
    end.setDate(start.getDate() + 6);
    const short = (day: Date) => day.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }).replace('.', '');
    return (start.getMonth() === end.getMonth() ? start.getDate() : short(start)) + '–' + short(end);
}

export function dateWeek(date: string) {
    return getISOWeekString(new Date(date + 'T12:00:00'));
}

export function boardFields(raw: Partial<PlannerProject>) {
    const assignees = normalizePlannerAssignees(raw.assignees);
    const responsible = raw.responsible === '' ? '' : assignees.includes(raw.responsible) ? raw.responsible : assignees[0] || '';
    const ranks = Object.fromEntries(Object.entries(raw.ranks || {}).filter(([, value]) => Number.isFinite(value)).sort());
    const checklist = Array.isArray(raw.checklist)
        ? raw.checklist.filter(item => typeof item?.text === 'string').map(item => ({ text: item.text, done: item.done === true }))
        : [];
    return {
        assignees, responsible, ranks, checklist,
        projectType: raw.projectType && projectTypes.includes(raw.projectType) ? raw.projectType : '' as const,
        booking: raw.week && Object.hasOwn(bookings, raw.booking) ? raw.booking : 'unbooked' as BookingStatus,
        date: raw.week && typeof raw.date === 'string' && dateWeek(raw.date) === raw.week ? raw.date : '',
        city: typeof raw.city === 'string' ? raw.city : '',
        product: typeof raw.product === 'string' ? raw.product : ''
    };
}

export function bookingAfterEdit(project: PlannerProject, next: Partial<PlannerProject>) {
    if (!next.week) return 'unbooked';
    if (project.booking === 'confirmed' && (next.week !== project.week || next.contractor !== project.contractor ||
        (project.date && project.date !== next.date))) return 'tentative';
    return next.booking || 'unbooked';
}

export function changeLead(project: Partial<PlannerProject>, responsible: string) {
    const others = (project.assignees || []).filter(email => email !== project.responsible && email !== responsible);
    return { responsible, assignees: responsible ? [responsible, ...others] : others };
}

export function moveFields(project: PlannerProject, group: PlannerGroup, value: string): Partial<PlannerProject> {
    if (project[group] === value) return {};
    if (group === 'responsible') return changeLead(project, value);
    if (group === 'projectType') return {
        projectType: value as PlannerProjectType,
        ...(!project.checklist?.length ? { checklist: templateFor(value as PlannerProjectType) } : {})
    };
    const next = { ...project, [group]: value };
    if (group === 'contractor') return { contractor: next.contractor, booking: bookingAfterEdit(project, next) };
    let status: ProjectStatus = next.status;
    if (group === 'week' && (status === 'scheduled' || status === 'unscheduled')) {
        status = value ? 'scheduled' : 'unscheduled';
    }
    if (status === 'unscheduled') next.week = '';
    if (status === 'scheduled' && !next.week) next.week = getISOWeekString();
    if (next.week !== project.week) next.date = '';
    return { week: next.week, date: next.date, status, done: projectComplete(status), booking: bookingAfterEdit(project, next) };
}

export function rankOf(project: PlannerProject, group: PlannerGroup) {
    return project.ranks?.[group] ?? -project.createdAt;
}

export function orderedMoves(project: PlannerProject, group: PlannerGroup, value: string, column: PlannerProject[], before?: string) {
    const rest = column.filter(item => item.id !== project.id);
    const index = before ? rest.findIndex(item => item.id === before) : rest.length;
    const left = index > 0 ? rankOf(rest[index-1], group) : null;
    const right = rest[index] ? rankOf(rest[index], group) : null;
    const rank = left == null ? (right ?? 0) - 1024 : right == null ? left + 1024 : (left + right) / 2;
    const fields = moveFields(project, group, value);
    if (rank === left || rank === right) {
        rest.splice(index, 0, project);
        return rest.map((item, i) => ({
            project: item, updates: { ...(item.id === project.id ? fields : {}), ranks: { ...item.ranks, [group]: i * 1024 } }
        }));
    }
    return [{ project, updates: { ...fields, ranks: { ...project.ranks, [group]: rank } } }];
}
