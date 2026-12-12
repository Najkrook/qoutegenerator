import { useLayoutEffect, useRef, useState, type DragEvent } from 'react';
import {
    IconHammer, IconTruck, IconTool, IconMapPin, IconRulerMeasure, IconBuildingWarehouse, IconBriefcase,
    IconCalendarWeek, IconLayoutKanban, IconInbox, IconPlus, IconAdjustmentsHorizontal, IconSearch,
    IconFlag3, IconListCheck, IconUsers, IconChevronLeft, IconChevronRight, IconX, IconGripVertical, IconTrash, IconArrowUp, IconArrowDown
} from '@tabler/icons-react';
import { Button } from '../components/ui/Button';
import type { PlannerGroup, PlannerProject, QuoteMetadata } from '../types/contracts';
import { projectStatuses } from '../services/projectPlanning';
import {
    bookings, CONTRACTOR_OPTIONS, getISOWeekString, getPlannerAssigneeLabel, orderedMoves,
    PLANNER_ASSIGNEE_OPTIONS, projectTypes, rankOf, shiftWeek, weekRange, workTasks
} from '../services/plannerBoard';

const types = {
    Montage: [IconHammer, 'bg-blue-100 text-blue-800'],
    Leverans: [IconTruck, 'bg-emerald-100 text-emerald-900'],
    Service: [IconTool, 'bg-orange-100 text-orange-900'],
    Platsbesök: [IconMapPin, 'bg-purple-100 text-purple-900'],
    Mätning: [IconRulerMeasure, 'bg-amber-100 text-amber-900'],
    Hämtning: [IconBuildingWarehouse, 'bg-cyan-100 text-cyan-900'],
    Internt: [IconBriefcase, 'bg-slate-100 text-slate-800']
} as const;

const groups = {
    week: 'Veckoplanering', status: 'Projektstatus', contractor: 'Etablerare', responsible: 'Ansvarig', projectType: 'Projekttyp'
};
const choices = {
    status: projectStatuses,
    contractor: Object.fromEntries(CONTRACTOR_OPTIONS.map(v => [v, v || 'Ingen etablerare'])),
    responsible: { '': 'Ej tilldelad', ...Object.fromEntries(PLANNER_ASSIGNEE_OPTIONS.map(o => [o.email, o.label])) },
    projectType: { '': 'Ej angiven', ...Object.fromEntries(projectTypes.map(v => [v, v])) },
    booking: bookings
};
const control = 'min-h-10 rounded-control border border-control-border bg-input px-3 text-sm text-text';
const line = 'flex flex-wrap items-center gap-2';
const marker = 'ring-2 ring-action';

interface BoardProps {
    projects: PlannerProject[];
    quotes: Map<string, QuoteMetadata> | null;
    weeks: string[];
    week: string;
    navigate: (week: string) => void;
    add: (group: PlannerGroup, value: string) => void;
    open: (project: PlannerProject) => void;
    remove: (project: PlannerProject) => void;
    invoice: (project: PlannerProject) => void;
    move: (changes: ReturnType<typeof orderedMoves>) => void;
}

export function needsReview(project: PlannerProject, quote?: QuoteMetadata) {
    return (quote?.reviewAtMs || 0) > (project.reviewedAtMs || 0);
}

function Card({ project: p, quote, weekly, open, remove, invoice }: Pick<BoardProps,'open'|'remove'|'invoice'> & {
    project: PlannerProject; quote?: QuoteMetadata; weekly: boolean
}) {
    const [Type, color] = types[p.projectType || 'Internt'];
    const warning = needsReview(p, quote);
    const tasks = workTasks(p.checklist);
    const complete = tasks.filter(item => item.done).length;
    const owner = getPlannerAssigneeLabel(p.responsible);
    const participants = p.assignees.filter(email => email !== p.responsible);
    return <>
        <button type="button" className="block w-full cursor-grab p-3.5 text-left active:cursor-grabbing" onClick={() => open(p)}>
            <span className={line}>
                <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold ${color}`}><Type size={15}/>{p.projectType || 'Ej angiven'}</span>
                {p.priority !== 'Normal' && <span className={`inline-flex items-center gap-1 ${p.priority === 'Hög' ? 'text-danger-text' : ''}`}><IconFlag3 size={15}/>{p.priority}</span>}
                <IconGripVertical size={17} className="ml-auto opacity-60"/>
            </span>
            <strong className="mt-2 block text-base leading-snug text-text">{p.title}</strong>
            {(p.city || p.address) && <span className="mt-1 flex items-center gap-1"><IconMapPin className="shrink-0" size={15}/>{p.city || p.address}</span>}
            {p.product && <span className="mt-1 block text-sm">{p.product}</span>}
            {quote && <span className="mt-1 block">{quote.quoteNumber} {quote.acceptedRevision && '· Godkänd v' + quote.acceptedRevision.version}</span>}
            {warning && <span className="mt-2 block font-semibold text-warning-text">Offertstatus ändrad · Granska bokningen</span>}
            <span className={line + ' mt-3 font-medium'}>
                <span className={p.status === 'waiting' ? 'text-warning-text' : p.done ? 'text-success-text' : 'text-text'}>{projectStatuses[p.status]}</span>
                <span className="inline-flex items-center gap-1.5">
                    <span className={`size-2 rounded-full ${p.booking === 'confirmed' ? 'bg-success-solid' : p.booking === 'tentative' ? 'bg-warning-solid' : 'bg-slate-400'}`}/>
                    {bookings[p.booking]}
                </span>
            </span>
            {(!weekly || p.date) && <span className="mt-2 flex items-center gap-1"><IconCalendarWeek size={15}/>{p.date || p.week || 'Ej planerad'}</span>}
            <span className={line + ' mt-3 border-t border-border pt-2'}>
                {p.contractor && <span className="inline-flex gap-1"><IconUsers size={16}/>{p.contractor}</span>}
                {!!tasks.length && <span className="inline-flex gap-1"><IconListCheck size={16}/>{complete}/{tasks.length}</span>}
                <span className="ml-auto rounded-full bg-action-soft px-2 py-1 font-semibold text-action-soft-text" title={p.assignees.map(getPlannerAssigneeLabel).join(', ')}>
                    {owner || 'Ej tilldelad'}{participants.length ? ' +' + participants.length : ''}
                </span>
            </span>
        </button>
        {(!p.sourceQuote || (!warning && !p.done && p.status !== 'cancelled')) &&
            <div className="flex items-center justify-between border-t border-border px-1">
                {!warning && !p.done && p.status !== 'cancelled' && <Button size="sm" variant="ghost" onClick={() => invoice(p)}>Klar för fakturering</Button>}
                {!p.sourceQuote && <Button size="sm" className="ml-auto" variant="ghost" onClick={() => remove(p)}><IconTrash size={15}/><span className="sr-only">Ta bort {p.title}</span></Button>}
            </div>}
    </>;
}

export function PlannerBoard(props: BoardProps) {
    const { projects, quotes, weeks, week, navigate, move, add } = props;
    const [group, setGroup] = useState<PlannerGroup>('week');
    const [query, search] = useState('');
    const [expanded, toggle] = useState(false);
    const [filters, setFilters] = useState<Record<string, string>>({});
    const [target, aim] = useState<{value: string; before?: string}>();
    const board = useRef<HTMLDivElement>(null);
    const drag = useRef<PlannerProject>(null);
    const weekly = group === 'week';
    const current = getISOWeekString();
    const count = Object.values(filters).filter(v => v !== '*').length;
    const visible = projects.filter(p => Object.entries(filters).every(([key,v]) => v === '*' || p[key] === v)
        && [p.title,p.product,p.contact,p.city,p.address,p.email,p.phone,p.contractor,p.projectType,quotes?.get(p.id)?.quoteNumber,
            ...p.assignees.map(getPlannerAssigneeLabel)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a,b) => rankOf(a,group) - rankOf(b,group) || a.id.localeCompare(b.id));
    const weekValues = Array.from({length: 9}, (_,i) => shiftWeek(week,i));
    const columns = weekly ? ['',...weekValues] : Object.keys(choices[group]).filter(value =>
        group !== 'projectType' || value || projects.some(p => !p.projectType));
    const outside = weekly && (count || query) ? visible.filter(p => !columns.includes(p.week)) : [];
    useLayoutEffect(() => {
        const container = board.current;
        if (!container || !query.trim()) return;
        const column = container.querySelector<HTMLElement>('[data-card]')?.closest<HTMLElement>('[data-column]');
        if (!column) return;
        const frame = container.getBoundingClientRect();
        const match = column.getBoundingClientRect();
        if (match.left < frame.left || match.right > frame.right) container.scrollLeft += match.left - frame.left;
    }, [query, filters, group]);

    function jump(value: string) {
        navigate(value);
        const el = board.current;
        const second = el?.children[1] as HTMLElement;
        if (el && second) el.scrollLeft = el.clientWidth < 590 ? second.offsetLeft - (el.children[0] as HTMLElement).offsetLeft : 0;
    }
    function position(event: DragEvent<HTMLElement>) {
        return Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-card]')).find(el => {
            const rect = el.getBoundingClientRect();
            return el.dataset.card !== drag.current?.id && event.clientY < rect.top + rect.height / 2;
        })?.dataset.card;
    }
    return <>
        <div className={line + ' my-4'}>
            <label className="relative min-w-36 flex-1 sm:max-w-72"><IconSearch size={17} className="absolute left-3 top-3 text-text-muted"/>
                <input type="search" aria-label="Sök projekt" className={control + ' w-full pl-9'} placeholder="Sök projekt..." value={query} onChange={e => search(e.target.value)}/>
            </label>
            <Button className="gap-2" aria-expanded={expanded} onClick={() => toggle(!expanded)}><IconAdjustmentsHorizontal size={17}/>Filter {count || ''}</Button>
            <label className="relative"><IconLayoutKanban className="absolute left-3 top-3 text-text-muted" size={17}/>
                <select aria-label="Gruppera efter" className={control + ' pl-9'} value={group} onChange={e => { setGroup(e.target.value as PlannerGroup); board.current.scrollLeft = 0; }}>
                    {Object.entries(groups).map(([key,title]) => <option key={key} value={key}>{title}</option>)}
                </select>
            </label>
            {(count > 0 || query) && <Button variant="ghost" onClick={() => { search(''); setFilters({}); }}><IconX size={15}/>Rensa</Button>}
            {weekly && <div className="ml-auto flex flex-wrap items-center gap-1">
                <Button aria-label="Föregående vecka" className="px-2" onClick={() => jump(shiftWeek(week,-1))}><IconChevronLeft size={17}/></Button>
                <Button className="gap-1" onClick={() => jump(current)}><IconCalendarWeek size={17}/>Denna vecka</Button>
                <Button aria-label="Nästa vecka" className="px-2" onClick={() => jump(shiftWeek(week,1))}><IconChevronRight size={17}/></Button>
                <select aria-label="Gå till vecka" className={control} value={week} onChange={e => jump(e.target.value)}>
                    {Array.from(new Set([...weeks, ...weekValues])).sort().map(w => <option key={w}>{w}</option>)}
                </select>
            </div>}
        </div>
        {expanded && <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            {Object.entries(choices).map(([key,values]) => <label key={key} className="text-xs font-medium text-text-muted">{key === 'booking' ? 'Bokningsstatus' : groups[key]}
                <select className={control + ' mt-1 w-full'} value={filters[key] ?? '*'} onChange={e => setFilters({...filters, [key]:e.target.value})}>
                    <option value="*">Alla</option>{Object.entries(values).map(([v,label]) => <option key={v} value={v}>{label}</option>)}
                </select>
            </label>)}
        </div>}
        {!!outside.length && <div className={line + ' mb-3 text-sm'}>Övriga veckor
            {outside.map(p => <Button size="sm" key={p.id} onClick={() => jump(p.week)}>{p.title} · {p.week}</Button>)}
        </div>}
        {!visible.length && (count > 0 || query) && <p className="mb-4 text-sm text-text-muted">Inga projekt matchar sökningen.</p>}
        <div ref={board} className="flex min-h-96 snap-x gap-4 overflow-x-auto pb-5">
            {columns.map(value => {
                const list = visible.filter(p => p[group] === value);
                const title = weekly ? value ? 'Vecka ' + Number(value.slice(-2)) : 'Ej planerade' : choices[group][value];
                const over = target?.value === value;
                const now = value === current;
                const active = list.filter(p => p.status !== 'cancelled');
                const completed = active.filter(p => p.done).length;
                return <section key={group + value} data-column={value} aria-label={title}
                    className={`w-[min(88%,320px)] min-w-0 shrink-0 snap-start rounded-panel border px-3 pb-3 sm:w-[max(282px,calc((100%_-_48px)/4))] ${now ? 'border-action/30 bg-action-soft' : 'border-border bg-surface-raised'} ${over ? marker : ''}`}
                    onDragOver={e => {
                        if (!drag.current) return;
                        e.preventDefault();
                        const before = position(e);
                        if (!over || target?.before !== before) aim({value,before});
                        const el = board.current;
                        const rect = el.getBoundingClientRect();
                        if (e.clientX > rect.right - 32) el.scrollLeft += 24;
                        if (e.clientX < rect.left + 32) el.scrollLeft -= 24;
                    }}
                    onDrop={e => {
                        e.preventDefault();
                        if (!drag.current) return;
                        move(orderedMoves(drag.current, group, value, list, position(e)));
                        drag.current = null;
                        aim(undefined);
                        if (filters[group] !== undefined) setFilters({...filters,[group]:'*'});
                    }}>
                    <div className="flex items-center justify-between gap-2 py-4">
                        <div>
                            <h2 className={line + ' m-0 text-base font-semibold ' + (now ? 'text-action-soft-text' : 'text-text')}>
                                {weekly && !value && <IconInbox size={18}/>}{title}
                                <span className="rounded-full bg-surface px-2 py-0.5 text-xs">{list.length}</span>
                            </h2>
                            {weekly && <p className="mt-1 text-xs text-text-muted">{value ? weekRange(value) + (now ? ' · Denna vecka' : '') : 'Saknar vecka'}</p>}
                            {weekly && value && !!active.length && <p className="mt-1 text-xs text-text-muted">
                                {completed} av {active.length} klara denna vecka
                            </p>}
                        </div>
                        <Button size="sm" variant="ghost" aria-label={'Nytt projekt i ' + title} onClick={() => add(group,value)}><IconPlus size={18}/></Button>
                    </div>
                    {list.map((p, index) => <article key={p.id} data-card={p.id} draggable
                        className={`relative mb-3 rounded-panel border border-border bg-surface text-xs text-text-muted shadow-sm transition-colors [overflow-wrap:anywhere] hover:border-action/60 ${over && target.before === p.id ? 'before:absolute before:-top-2 before:h-1 before:w-full before:bg-action' : ''}`}
                        onDragStart={e => { drag.current = p; e.dataTransfer.setData('text/plain',p.id); e.dataTransfer.effectAllowed = 'move'; }}
                        onDragEnd={() => { drag.current = null; aim(undefined); }}>
                        <Card {...props} project={p} quote={quotes?.get(p.id)} weekly={weekly}/>
                        {list.length > 1 && <div className="flex justify-end gap-1 border-t border-border px-1 md:sr-only md:focus-within:not-sr-only pointer-coarse:not-sr-only">
                            <Button size="sm" variant="ghost" disabled={!index} aria-label={'Flytta upp ' + p.title}
                                onClick={() => move(orderedMoves(p,group,value,list,list[index-1].id))}><IconArrowUp size={16}/></Button>
                            <Button size="sm" variant="ghost" disabled={index === list.length - 1} aria-label={'Flytta ned ' + p.title}
                                onClick={() => move(orderedMoves(p,group,value,list,list[index+2]?.id))}><IconArrowDown size={16}/></Button>
                        </div>}
                    </article>)}
                    <Button size="sm" className={'w-full gap-1 border-dashed ' + (over && !target.before ? marker : '')} onClick={() => add(group,value)}><IconPlus size={16}/>Lägg till projekt</Button>
                </section>;
            })}
        </div>
    </>;
}
