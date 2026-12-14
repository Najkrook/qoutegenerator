import { hydrateQuoteState } from '../store/quoteStateSchema';
import { db, doc, getDoc, runTransaction } from './firebase';
import { normalizeQuoteMetadata, normalizeQuoteRevision } from './quoteRepository';
import type { CrmActor } from '../types/crm';
import type { AcceptedRevision, PlannerProject, ProjectStatus, QuoteMetadata, QuoteReference } from '../types/contracts';

export const projectStatuses: Record<ProjectStatus, string> = {
    unscheduled: 'Ej planerad',
    scheduled: 'Planerad',
    waiting: 'Väntar på material',
    active: 'Pågående',
    invoice: 'Klart för fakturering',
    invoiced: 'Fakturerat',
    closed: 'Avslutad',
    cancelled: 'Avbruten'
};

export function projectStatus(project: Pick<PlannerProject, 'status' | 'done' | 'week'>): ProjectStatus {
    if (Object.hasOwn(projectStatuses, project.status)) return project.status;
    return project.done ? 'closed' : project.week ? 'scheduled' : 'unscheduled';
}

export function projectComplete(status: ProjectStatus) {
    return status === 'invoice' || status === 'invoiced' || status === 'closed';
}

export function projectIdFor({ ownerUid, quoteId }: QuoteReference) {
    return `quote_${ownerUid.length}_${ownerUid}_${quoteId}`;
}

export function sameRevision(a?: AcceptedRevision, b?: AcceptedRevision) {
    return a?.revisionId === b?.revisionId && a?.version === b?.version;
}

export function needsPlanning(quote: QuoteMetadata) {
    return quote.confirmedInternal && quote.status === 'won' && !!quote.acceptedRevision && !quote.planningDismissed;
}

function sourceRef({ ownerUid, quoteId }: QuoteReference) {
    if (!ownerUid || !quoteId || ownerUid.includes('/') || quoteId.includes('/')) throw new Error('Ogiltig offertlänk.');
    return doc(db, 'users', ownerUid, 'quotes', quoteId);
}

export async function changeAcceptance(source: QuoteReference, before: AcceptedRevision | undefined, choice: AcceptedRevision, actor: CrmActor) {
    const ref = sourceRef(source);
    return runTransaction(db, async tx => {
        const snap = await tx.get(ref);
        const quote = normalizeQuoteMetadata(source.quoteId, snap.data());
        if (!snap.exists() || quote.status !== 'won' || !sameRevision(quote.acceptedRevision, before)) {
            throw new Error('Offerten har ändrats. Läs in den igen.');
        }
        const patch = {
            acceptedRevision: choice,
            ...(before ? { previousAccepted: [...quote.previousAccepted, before] } : { planningDismissed: true })
        };
        if (quote.crmDealId) {
            const { acceptedDealFields, buildUpdateAudit, CRM_COLLECTIONS } = await import('./crmRepository');
            const dealRef = doc(db, CRM_COLLECTIONS.deals, quote.crmDealId);
            const deal = (await tx.get(dealRef)).data();
            if (deal?.quoteId !== source.quoteId || deal.quoteOwnerUid !== source.ownerUid) {
                throw new Error('Offertkopplingen har ändrats.');
            }
            const revision = await tx.get(doc(ref, 'revisions', choice.revisionId));
            tx.update(dealRef, {
                ...acceptedDealFields(source.quoteId, choice, revision.data()),
                ...buildUpdateAudit(actor, Date.now())
            });
        }
        tx.update(ref, patch);
        return { ...quote, ...patch, ownerUid: source.ownerUid };
    });
}

export async function loadProjectRevision(source: QuoteReference, accepted: AcceptedRevision) {
    const snap = await getDoc(doc(sourceRef(source), 'revisions', accepted.revisionId));
    const data = snap.data();
    if (!data?.state || data.quoteId !== source.quoteId || data.version !== accepted.version) {
        throw new Error('Den godkända versionen saknas.');
    }
    return normalizeQuoteRevision(source.quoteId, accepted.revisionId, data);
}

export async function prepareProject(source: QuoteReference, quote: QuoteMetadata, createdBy: string): Promise<PlannerProject> {
    if (!quote.confirmedInternal || !quote.acceptedRevision || quote.status !== 'won') throw new Error('Offerten kan inte planeras.');
    const state = hydrateQuoteState((await loadProjectRevision(source, quote.acceptedRevision)).state);
    const customer = state.customerInfo;
    const work = state.contractingWork;
    const contractor = work?.enabled ? work.provider : '';
    const draft: PlannerProject = {
        id: projectIdFor(source),
        sourceQuote: source,
        title: [customer.company || customer.name, customer.reference].filter(Boolean).join(' – ') || quote.quoteNumber || 'Projekt',
        contact: String(customer.name || ''),
        email: String(customer.email || ''),
        address: '',
        phone: '',
        contractor: contractor === 'stabil-entreprenad' ? 'Stabil' : contractor === 'tavi-co' ? 'Tavi' : '',
        status: 'unscheduled',
        createdAt: Date.now(),
        createdBy,
        done: false,
        priority: 'Normal',
        assignees: [],
        week: '',
        notes: '',
        reviewedAtMs: quote.reviewAtMs || 0
    };
    if (quote.crmDealId) {
        const { crmRepository } = await import('./crmRepository');
        const deal = await crmRepository.getDeal(quote.crmDealId);
        if (deal?.quoteId === source.quoteId && deal.quoteOwnerUid === source.ownerUid) {
            const [company, contact] = await Promise.all([
                deal.companyId ? crmRepository.getCompany(deal.companyId) : null,
                deal.primaryContactId ? crmRepository.getContact(deal.primaryContactId) : null
            ]);
            draft.contact ||= contact?.name || '';
            draft.email ||= contact?.email || company?.email || '';
            draft.phone = contact?.phone || company?.phone || '';
            const address = company?.address;
            if (address) draft.address = [address.street, address.postalCode, address.city].filter(Boolean).join(' ');
        }
    }
    return draft;
}

export async function dismissPlanning(source: QuoteReference, expected: AcceptedRevision) {
    const ref = sourceRef(source);
    await runTransaction(db, async tx => {
        const snap = await tx.get(ref);
        const project = await tx.get(doc(db, 'planner_projects', projectIdFor(source)));
        const current = normalizeQuoteMetadata(source.quoteId, snap.data());
        if (project.exists() || !needsPlanning(current) || !sameRevision(expected, current.acceptedRevision)) {
            throw new Error('Offerten har ändrats.');
        }
        tx.update(ref, { planningDismissed: true });
    });
}

export async function createLinkedProject(project: PlannerProject, expected: AcceptedRevision) {
    const { id, ...fields } = project;
    const ref = doc(db, 'planner_projects', id);
    const quoteRef = sourceRef(project.sourceQuote);
    return runTransaction(db, async tx => {
        const existing = await tx.get(ref);
        if (existing.exists()) return existing;
        const snap = await tx.get(quoteRef);
        const current = normalizeQuoteMetadata(quoteRef.id, snap.data());
        if (current.status !== 'won' || !current.confirmedInternal || !sameRevision(expected, current.acceptedRevision)) {
            throw new Error('Offerten har ändrats. Läs in den igen.');
        }
        tx.set(ref, fields);
        return null;
    });
}
