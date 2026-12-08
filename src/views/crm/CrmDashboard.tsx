import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { crmRepository } from '../../services/crmRepository';
import { notifyError, notifySuccess } from '../../services/notificationService';
import { useAuth } from '../../store/AuthContext';
import type { CrmActivity, CrmCustomerDirectory, CrmDeal } from '../../types/crm';
import { getCrmActor, useCrmLoader } from './crmHooks';
import {
    CRM_PATHS,
    CrmPanel,
    CrmShell,
    ErrorState,
    LoadingState,
    StageBadge,
    TaskRescheduleControl,
    formatCrmDate,
    isOpenDeal,
    isOpenTask,
    isOverdueTask,
    isSameLocalDay,
    secondaryButtonClass
} from './crmShared';

interface DashboardData extends CrmCustomerDirectory {
    activities: CrmActivity[];
}

const EMPTY_DASHBOARD: DashboardData = { companies: [], contacts: [], deals: [], activities: [] };
const recordLinkClass = 'break-words text-text-primary underline decoration-text-secondary/60 underline-offset-4 hover:text-primary';

export interface CrmDashboardSummary {
    overdueTasks: CrmActivity[];
    todayTasks: CrmActivity[];
    upcomingTasks: CrmActivity[];
    dealsWithoutFollowUp: CrmDeal[];
}

export function buildCrmDashboardSummary(
    deals: CrmDeal[],
    activities: CrmActivity[],
    now = Date.now()
): CrmDashboardSummary {
    const overdueTasks: CrmActivity[] = [];
    const todayTasks: CrmActivity[] = [];
    const upcomingTasks: CrmActivity[] = [];
    const dealsWithFollowUp = new Set<string>();
    const openTasks = activities.filter(isOpenTask).sort((left, right) => (
        (left.dueAtMs || Number.MAX_SAFE_INTEGER) - (right.dueAtMs || Number.MAX_SAFE_INTEGER)
    ));

    for (const task of openTasks) {
        if (task.dealId && task.dueAtMs) dealsWithFollowUp.add(task.dealId);
        if (isOverdueTask(task, now)) {
            overdueTasks.push(task);
        } else if (isSameLocalDay(task.dueAtMs, now)) {
            todayTasks.push(task);
        } else {
            upcomingTasks.push(task);
        }
    }

    return {
        overdueTasks,
        todayTasks,
        upcomingTasks,
        dealsWithoutFollowUp: deals
            .filter((deal) => isOpenDeal(deal) && !dealsWithFollowUp.has(deal.id))
            .sort((left, right) => right.updatedAtMs - left.updatedAtMs)
    };
}

interface RecordLink {
    to: string;
    label: string;
}

function FollowUpRow({
    activity,
    customer,
    deal,
    overdue,
    onComplete,
    onRescheduled
}: {
    activity: CrmActivity;
    customer?: RecordLink;
    deal?: CrmDeal;
    overdue: boolean;
    onComplete: (activity: CrmActivity) => Promise<void>;
    onRescheduled: (activity: CrmActivity) => void;
}) {
    const [completing, setCompleting] = useState(false);
    const [rescheduling, setRescheduling] = useState(false);

    const complete = async (): Promise<void> => {
        if (completing || rescheduling) return;
        setCompleting(true);
        try {
            await onComplete(activity);
        } finally {
            setCompleting(false);
        }
    };

    return (
        <li className="py-4 first:pt-0 last:pb-0">
            <article className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h4 className="min-w-0 break-words text-sm font-semibold text-text-primary">
                        {activity.subject || 'Uppföljning'}
                    </h4>
                    {activity.dueAtMs ? (
                        <time
                            dateTime={new Date(activity.dueAtMs).toISOString()}
                            className={overdue ? 'text-xs font-semibold text-danger' : 'text-xs text-text-secondary'}
                        >
                            {formatCrmDate(activity.dueAtMs, true)}
                        </time>
                    ) : <p className="text-xs text-text-secondary">Datum saknas</p>}
                </div>
                {customer || deal ? (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                        {customer ? <Link to={customer.to} className={recordLinkClass}>{customer.label}</Link> : null}
                        {deal ? <Link to={CRM_PATHS.deal(deal.id)} className={recordLinkClass}>{deal.title}</Link> : null}
                    </div>
                ) : null}
                {activity.notes ? (
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-text-secondary">{activity.notes}</p>
                ) : null}
                <div className="flex flex-wrap gap-2 pt-1">
                    <button
                        type="button"
                        className={secondaryButtonClass + ' min-h-9 px-3 py-1.5 text-xs'}
                        disabled={completing || rescheduling}
                        onClick={() => void complete()}
                    >
                        {completing ? 'Markerar...' : 'Markera som klar'}
                    </button>
                    <TaskRescheduleControl
                        activity={activity}
                        disabled={completing}
                        onMovingChange={setRescheduling}
                        onRescheduled={onRescheduled}
                    />
                </div>
            </article>
        </li>
    );
}

export function CrmDashboardPage() {
    const { user } = useAuth();
    const [localDay, setLocalDay] = useState(Date.now);

    useEffect(() => {
        const nextMidnight = new Date(localDay);
        nextMidnight.setHours(24, 0, 0, 0);
        const timer = window.setTimeout(() => setLocalDay(Date.now()), Math.max(0, nextMidnight.getTime() - Date.now()));
        return () => window.clearTimeout(timer);
    }, [localDay]);

    const load = useCallback(async (): Promise<DashboardData> => {
        const [directory, activities] = await Promise.all([
            crmRepository.listCustomerDirectory(),
            crmRepository.listOpenTasks()
        ]);
        return { ...directory, activities };
    }, []);

    const { data, loading, error, reload, updateData } = useCrmLoader(
        load,
        EMPTY_DASHBOARD,
        'Kunde inte ladda uppföljningarna.'
    );

    const summary = useMemo(
        () => buildCrmDashboardSummary(data.deals, data.activities, localDay),
        [data.activities, data.deals, localDay]
    );
    const companyById = useMemo(() => new Map(data.companies.map((company) => [company.id, company])), [data.companies]);
    const contactById = useMemo(() => new Map(data.contacts.map((contact) => [contact.id, contact])), [data.contacts]);
    const dealById = useMemo(() => new Map(data.deals.map((deal) => [deal.id, deal])), [data.deals]);

    const getCustomerLink = (companyId?: string | null, contactId?: string | null): RecordLink | undefined => {
        const contact = contactById.get(contactId || '');
        const company = companyById.get(companyId || '') || companyById.get(contact?.companyId || '');
        if (company) return { to: CRM_PATHS.company(company.id), label: company.name };
        if (contact) return { to: CRM_PATHS.contact(contact.id), label: contact.name };
    };

    const updateTask = (updatedActivity: CrmActivity): void => {
        updateData((current) => ({
            ...current,
            activities: isOpenTask(updatedActivity)
                ? current.activities.map((activity) => activity.id === updatedActivity.id ? updatedActivity : activity)
                : current.activities.filter((activity) => activity.id !== updatedActivity.id)
        }));
    };

    const completeTask = async (activity: CrmActivity): Promise<void> => {
        try {
            const completed = await crmRepository.completeActivity({ activityId: activity.id, actor: getCrmActor(user) });
            updateTask(completed);
            notifySuccess('Uppgiften är klar.');
        } catch (completeError) {
            console.error('Failed to complete CRM activity:', completeError);
            notifyError('Kunde inte markera uppgiften som klar. Försök igen.');
        }
    };

    const taskGroups = [
        { title: 'Försenat', tasks: summary.overdueTasks, emptyMessage: 'Inga försenade uppgifter.', overdue: true },
        { title: 'I dag', tasks: summary.todayTasks, emptyMessage: 'Inga uppgifter i dag.' },
        { title: 'Kommande', tasks: summary.upcomingTasks, emptyMessage: 'Inga kommande uppgifter.' }
    ];

    return (
        <CrmShell title="Att göra">
            {loading ? <LoadingState label="Laddar uppföljningar..." /> : null}
            {!loading && error ? <ErrorState message={error} onRetry={reload} /> : null}
            {!loading && !error ? (
                <div className="grid items-start gap-6 lg:grid-cols-2">
                    {taskGroups.map(({ title, tasks, emptyMessage, overdue }) => (
                        <CrmPanel key={title} title={title}>
                            {tasks.length ? (
                                <ul className="divide-y divide-panel-border">
                                    {tasks.map((activity) => {
                                        const deal = dealById.get(activity.dealId || '');
                                        const customer = getCustomerLink(activity.companyId, activity.contactId)
                                            || getCustomerLink(deal?.companyId, deal?.primaryContactId);
                                        return (
                                            <FollowUpRow
                                                key={activity.id}
                                                activity={activity}
                                                customer={customer}
                                                deal={deal}
                                                overdue={Boolean(overdue)}
                                                onComplete={completeTask}
                                                onRescheduled={updateTask}
                                            />
                                        );
                                    })}
                                </ul>
                            ) : <p className="m-0 text-sm text-text-secondary">{emptyMessage}</p>}
                        </CrmPanel>
                    ))}

                    <CrmPanel title="Affärer utan nästa steg">
                        {summary.dealsWithoutFollowUp.length ? (
                            <ul className="divide-y divide-panel-border">
                                {summary.dealsWithoutFollowUp.map((deal) => {
                                    const customer = getCustomerLink(deal.companyId, deal.primaryContactId);
                                    return (
                                        <li key={deal.id} className="flex items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                                            <div className="min-w-0 space-y-1 text-sm">
                                                <Link to={CRM_PATHS.deal(deal.id)} className={recordLinkClass + ' font-semibold'}>
                                                    {deal.title}
                                                </Link>
                                                {customer ? (
                                                    <p><Link to={customer.to} className={recordLinkClass}>{customer.label}</Link></p>
                                                ) : null}
                                            </div>
                                            <span className="shrink-0"><StageBadge stage={deal.stage} /></span>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : <p className="m-0 text-sm text-text-secondary">Alla öppna affärer har en planerad uppföljning.</p>}
                    </CrmPanel>
                </div>
            ) : null}
        </CrmShell>
    );
}

export const CrmDashboard = CrmDashboardPage;
