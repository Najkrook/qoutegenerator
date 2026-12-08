import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { crmRepository, matchesCrmSearch } from '../../services/crmRepository';
import { useAuth } from '../../store/AuthContext';
import type { CrmActivity, CrmContact, CrmCustomerDirectory, CrmDeal } from '../../types/crm';
import {
    CompanyFormModal,
    ContactFormModal,
    type CompanyFormValues,
    type ContactFormValues
} from './crmForms';
import { getCrmActor, useCrmLoader } from './crmHooks';
import {
    CRM_PATHS,
    CrmPanel,
    CrmShell,
    DuplicateReviewDialog,
    type DuplicateReviewMatch,
    EmptyState,
    ErrorState,
    LoadingState,
    StageBadge,
    TagChips,
    formatCrmDate,
    formatCurrencySek,
    inputClass,
    isOpenDeal,
    primaryButtonClass,
    secondaryButtonClass
} from './crmShared';

interface CustomerDirectoryData extends CrmCustomerDirectory {
    openTasks: CrmActivity[] | null;
}

interface CustomerNextTask {
    task: CrmActivity;
    dealId?: string;
}

const EMPTY_DIRECTORY: CustomerDirectoryData = { companies: [], contacts: [], deals: [], openTasks: [] };
const VISIBLE_RESULTS_LIMIT = 250;
const resultCardClass = 'min-w-0 rounded-xl border border-panel-border bg-black/5 p-4 [overflow-wrap:anywhere] transition-colors hover:border-primary/40 hover:bg-white/5';
const recordLinkClass = 'rounded-sm text-text-primary underline decoration-text-secondary/60 underline-offset-4 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

type DuplicateReview =
    | { kind: 'company'; input: CompanyFormValues; matches: DuplicateReviewMatch[] }
    | { kind: 'contact'; input: ContactFormValues; matches: DuplicateReviewMatch[] };

function CustomerContact({ contacts }: { contacts: CrmContact[] }) {
    const contact = contacts[0];
    if (!contact) return <p className="text-sm text-text-secondary">Ingen kontakt</p>;

    const details = contacts.length > 1 ? `+${contacts.length - 1} ytterligare` : contact.email || contact.phone;
    return (
        <Link to={CRM_PATHS.contact(contact.id)} className={`${recordLinkClass} flex min-h-11 w-fit max-w-full flex-col justify-center py-1 text-sm lg:min-h-0 lg:py-0`}>
            <span className="block">{contact.name}</span>
            {details ? <span className="mt-1 block text-xs text-text-secondary no-underline">{details}</span> : null}
        </Link>
    );
}

function CustomerFollowUp({ next, available }: { next?: CustomerNextTask; available: boolean }) {
    if (!available) return <p className="text-sm text-text-secondary">Kunde inte läsa uppföljningen</p>;
    if (!next) return <p className="text-sm text-text-secondary">Ingen uppföljning planerad</p>;

    const details = (
        <>
            <span className="block text-sm font-medium text-text-primary">{next.task.subject || 'Uppföljning'}</span>
            <span className="mt-1 block text-xs text-text-secondary">
                {next.task.dueAtMs ? formatCrmDate(next.task.dueAtMs, true) : 'Datum saknas'}
            </span>
        </>
    );

    return next.dealId ? (
        <Link to={CRM_PATHS.deal(next.dealId)} className={`${recordLinkClass} flex min-h-11 w-fit max-w-full flex-col justify-center lg:min-h-0`}>
            {details}
        </Link>
    ) : <p>{details}</p>;
}

export function CrmCustomersPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [search, setSearch] = useState('');
    const deferredSearch = useDeferredValue(search.trim());
    const [companyFormOpen, setCompanyFormOpen] = useState(false);
    const [contactFormOpen, setContactFormOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [mutationError, setMutationError] = useState('');
    const [duplicateReview, setDuplicateReview] = useState<DuplicateReview | null>(null);

    const load = useCallback(async (): Promise<CustomerDirectoryData> => {
        const [directory, openTasks] = await Promise.all([
            crmRepository.listCustomerDirectory(),
            crmRepository.listOpenTasks().catch((taskError) => {
                console.error('Failed to load customer follow-ups:', taskError);
                return null;
            })
        ]);
        return { ...directory, openTasks };
    }, []);
    const { data, loading, error, reload } = useCrmLoader(
        load,
        EMPTY_DIRECTORY,
        'Kunde inte ladda kunderna.'
    );

    const contactsByCompany = useMemo(() => {
        const grouped = new Map<string, CrmContact[]>();
        for (const contact of data.contacts) {
            if (contact.archived || !contact.companyId) continue;
            const current = grouped.get(contact.companyId) || [];
            current.push(contact);
            grouped.set(contact.companyId, current);
        }
        return grouped;
    }, [data.contacts]);

    const dealsByCompany = useMemo(() => {
        const grouped = new Map<string, CrmDeal[]>();
        for (const deal of data.deals) {
            if (deal.archived || !deal.companyId) continue;
            const current = grouped.get(deal.companyId) || [];
            current.push(deal);
            grouped.set(deal.companyId, current);
        }
        return grouped;
    }, [data.deals]);

    const privateContacts = useMemo(
        () => data.contacts.filter((contact) => !contact.archived && !contact.companyId),
        [data.contacts]
    );
    const companiesById = useMemo(
        () => new Map(data.companies.map((company) => [company.id, company])),
        [data.companies]
    );
    const nextTask = useMemo(() => {
        const byCompany = new Map<string, CustomerNextTask>();
        const byPrivateContact = new Map<string, CustomerNextTask>();
        const dealsById = new Map(data.deals.map((deal) => [deal.id, deal]));
        const contactsById = new Map(data.contacts.map((contact) => [contact.id, contact]));

        for (const task of data.openTasks || []) {
            const deal = task.dealId ? dealsById.get(task.dealId) : undefined;
            const contact = contactsById.get(task.contactId || '') || contactsById.get(deal?.primaryContactId || '');
            const companyId = [task.companyId, deal?.companyId, contact?.companyId]
                .find((id) => id && companiesById.has(id));
            const privateContactId = contact && !contact.companyId ? contact.id : null;
            const customerId = companyId || privateContactId;
            if (!customerId) continue;

            const target = companyId ? byCompany : byPrivateContact;
            const current = target.get(customerId);
            if (!current || (task.dueAtMs || Infinity) < (current.task.dueAtMs || Infinity)) {
                target.set(customerId, {
                    task,
                    dealId: companyId && (!deal?.companyId || deal.companyId === companyId) ? deal?.id : undefined
                });
            }
        }

        return { byCompany, byPrivateContact };
    }, [companiesById, data.contacts, data.deals, data.openTasks]);
    const { companies, contacts, deals } = useMemo<CrmCustomerDirectory>(() => {
        if (!deferredSearch) {
            return { companies: data.companies, contacts: privateContacts, deals: [] };
        }

        return {
            companies: data.companies.filter((company) => matchesCrmSearch(company, deferredSearch)),
            contacts: data.contacts.filter((contact) => matchesCrmSearch(contact, deferredSearch)),
            deals: data.deals.filter((deal) => matchesCrmSearch(deal, deferredSearch))
        };
    }, [data, deferredSearch, privateContacts]);
    const searchHasResults = companies.length + contacts.length + deals.length > 0;
    const companyRows = companies.slice(0, VISIBLE_RESULTS_LIMIT).map((company) => ({
        company,
        contacts: contactsByCompany.get(company.id) || [],
        openDeals: (dealsByCompany.get(company.id) || []).filter(isOpenDeal),
        next: nextTask.byCompany.get(company.id)
    }));
    const followUpsAvailable = data.openTasks !== null;

    const handleCreateCompany = async (input: CompanyFormValues, createAnyway = false): Promise<void> => {
        setSaving(true);
        setMutationError('');
        try {
            if (!createAnyway) {
                const matches = await crmRepository.findCompanyDuplicates({
                    name: input.name,
                    orgNumber: input.orgNumber
                });
                if (matches.length > 0) {
                    setDuplicateReview({
                        kind: 'company',
                        input,
                        matches: matches.map((company) => ({
                            id: company.id,
                            label: company.name,
                            details: [company.orgNumber, company.email].filter(Boolean).join(' · '),
                            archived: company.archived
                        }))
                    });
                    return;
                }
            }
            await crmRepository.createCompany({ actor: getCrmActor(user), ...input });
            setDuplicateReview(null);
            setCompanyFormOpen(false);
            reload();
        } catch (createError) {
            console.error('Failed to create CRM company:', createError);
            setMutationError('Kunde inte skapa kunden. Kontrollera uppgifterna och försök igen.');
        } finally {
            setSaving(false);
        }
    };

    const handleCreateContact = async (input: ContactFormValues, createAnyway = false): Promise<void> => {
        setSaving(true);
        setMutationError('');
        try {
            if (!createAnyway) {
                const matches = await crmRepository.findContactDuplicates({
                    companyId: input.companyId,
                    name: input.name,
                    email: input.email
                });
                if (matches.length > 0) {
                    setDuplicateReview({
                        kind: 'contact',
                        input,
                        matches: matches.map((contact) => ({
                            id: contact.id,
                            label: contact.name,
                            details: [contact.email, contact.phone].filter(Boolean).join(' · '),
                            archived: contact.archived
                        }))
                    });
                    return;
                }
            }
            await crmRepository.createContact({ actor: getCrmActor(user), ...input });
            setDuplicateReview(null);
            setContactFormOpen(false);
            reload();
        } catch (createError) {
            console.error('Failed to create CRM contact:', createError);
            setMutationError('Kunde inte skapa kontakten. Kontrollera uppgifterna och försök igen.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <CrmShell
            title="Kunder och kontakter"
            description="Kundkort med kontakter, affärer och nästa uppföljning."
            actions={(
                <>
                    <button type="button" className={secondaryButtonClass} onClick={() => setContactFormOpen(true)}>
                        Lägg till kontakt
                    </button>
                    <button type="button" className={primaryButtonClass} onClick={() => setCompanyFormOpen(true)}>
                        Lägg till kund
                    </button>
                </>
            )}
        >
            <CrmPanel>
                <label htmlFor="crm-customer-search" className="sr-only">Sök kunder, kontakter eller affärer</label>
                <input
                    id="crm-customer-search"
                    type="search"
                    className={inputClass}
                    placeholder="Sök kund, kontakt, mejladress eller affär..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                />
                <p className="mt-2 text-xs text-text-secondary">
                    Sökningen matchar företag, kontakter, affärer och taggar.
                </p>
            </CrmPanel>

            {loading ? <LoadingState label="Laddar kunder..." /> : null}
            {!loading && error ? <ErrorState message={error} onRetry={reload} /> : null}
            {!loading && !error ? (
                <>
                    {deferredSearch && !searchHasResults ? (
                        <CrmPanel>
                            <EmptyState
                                title="Inga sökresultat"
                                description="Prova ett annat namn, en mejladress eller en tagg."
                            />
                        </CrmPanel>
                    ) : null}

                    {!deferredSearch || companies.length > 0 ? (
                        <CrmPanel
                            title="Företag"
                            description={companies.length > VISIBLE_RESULTS_LIMIT
                                ? `Visar ${VISIBLE_RESULTS_LIMIT} av ${companies.length} företag`
                                : `${companies.length} aktiva kundkort`}
                        >
                            {companies.length === 0 ? (
                                <EmptyState
                                    title="Inga företag registrerade"
                                    description="Lägg till den första kunden för att börja bygga CRM-registret."
                                    action={(
                                        <button type="button" className={primaryButtonClass} onClick={() => setCompanyFormOpen(true)}>
                                            Lägg till första kunden
                                        </button>
                                    )}
                                />
                            ) : (
                                <div className="min-w-0 lg:overflow-x-auto">
                                    <ul role="list" aria-label="Företag" className="divide-y divide-panel-border [overflow-wrap:anywhere] lg:hidden">
                                        {companyRows.map(({ company, contacts, next }) => (
                                            <li key={company.id} className="min-w-0 pb-4 pt-3 first:pt-0 last:pb-0">
                                                <Link to={CRM_PATHS.company(company.id)} className={`${recordLinkClass} flex min-h-11 w-fit max-w-full items-center py-1 text-base font-semibold`}>
                                                    {company.name}
                                                </Link>
                                                <dl className="mt-2 space-y-3">
                                                    <div>
                                                        <dt className="text-xs font-semibold text-text-secondary">Kontakt</dt>
                                                        <dd className="mt-1"><CustomerContact contacts={contacts} /></dd>
                                                    </div>
                                                    <div>
                                                        <dt className="text-xs font-semibold text-text-secondary">Nästa uppföljning</dt>
                                                        <dd className="mt-1"><CustomerFollowUp next={next} available={followUpsAvailable} /></dd>
                                                    </div>
                                                </dl>
                                            </li>
                                        ))}
                                    </ul>
                                    <table className="hidden w-full min-w-[860px] border-collapse text-left text-sm lg:table">
                                        <thead>
                                            <tr className="border-b border-panel-border text-xs uppercase tracking-[0.06em] text-text-secondary">
                                                <th className="px-3 py-3 font-bold">Kund</th>
                                                <th className="px-3 py-3 font-bold">Kontakt</th>
                                                <th className="px-3 py-3 font-bold">Öppna affärer</th>
                                                <th className="px-3 py-3 text-right font-bold">Pipelinevärde</th>
                                                <th className="px-3 py-3 font-bold">Nästa uppföljning</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {companyRows.map(({ company, contacts, openDeals, next }) => (
                                                <tr key={company.id} className="border-b border-panel-border/70 last:border-b-0 hover:bg-white/5">
                                                    <td className="px-3 py-4 [overflow-wrap:anywhere]">
                                                        <Link to={CRM_PATHS.company(company.id)} className="font-semibold text-text-primary hover:text-primary">
                                                            {company.name}
                                                        </Link>
                                                        <p className="mt-1 text-xs text-text-secondary">
                                                            {company.orgNumber || company.email || 'Inga kompletterande uppgifter'}
                                                        </p>
                                                        <TagChips tags={company.tags} className="mt-2" />
                                                    </td>
                                                    <td className="px-3 py-4 [overflow-wrap:anywhere]">
                                                        <CustomerContact contacts={contacts} />
                                                    </td>
                                                    <td className="px-3 py-4">
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {openDeals.length === 0 ? (
                                                                <span className="text-text-secondary">0</span>
                                                            ) : openDeals.slice(0, 2).map((deal) => (
                                                                <StageBadge key={deal.id} stage={deal.stage} />
                                                            ))}
                                                            {openDeals.length > 2 ? (
                                                                <span className="text-xs text-text-secondary">+{openDeals.length - 2}</span>
                                                            ) : null}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-4 text-right font-semibold text-text-primary">
                                                        {formatCurrencySek(openDeals.reduce((sum, deal) => sum + deal.valueSek, 0))}
                                                    </td>
                                                    <td className="px-3 py-4 [overflow-wrap:anywhere]">
                                                        <CustomerFollowUp next={next} available={followUpsAvailable} />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CrmPanel>
                    ) : null}

                    {contacts.length > 0 ? (
                        <CrmPanel
                            title={deferredSearch ? 'Kontakter' : 'Fristående kontakter'}
                            description={contacts.length > VISIBLE_RESULTS_LIMIT
                                ? `Visar ${VISIBLE_RESULTS_LIMIT} av ${contacts.length} kontakter`
                                : deferredSearch ? undefined : 'Privatkunder och kontakter utan kopplat företag.'}
                        >
                            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                {contacts.slice(0, VISIBLE_RESULTS_LIMIT).map((contact) => {
                                    const company = companiesById.get(contact.companyId || '');
                                    const details = [company?.name, contact.email || contact.phone].filter(Boolean).join(' · ');
                                    return (
                                        <Link key={contact.id} to={CRM_PATHS.contact(contact.id)} className={resultCardClass}>
                                            <p className="break-words font-semibold text-text-primary">{contact.name}</p>
                                            <p className="mt-1 break-words text-sm text-text-secondary">{details || 'Kontaktuppgifter saknas'}</p>
                                            <TagChips tags={contact.tags} className="mt-3" />
                                            {!contact.companyId ? (
                                                <div className="mt-3 border-t border-panel-border pt-3">
                                                    <p className="mb-1 text-xs font-semibold text-text-secondary">Nästa uppföljning</p>
                                                    <CustomerFollowUp next={nextTask.byPrivateContact.get(contact.id)} available={followUpsAvailable} />
                                                </div>
                                            ) : null}
                                        </Link>
                                    );
                                })}
                            </div>
                        </CrmPanel>
                    ) : null}

                    {deals.length > 0 ? (
                        <CrmPanel
                            title="Affärer"
                            description={deals.length > VISIBLE_RESULTS_LIMIT
                                ? `Visar ${VISIBLE_RESULTS_LIMIT} av ${deals.length} affärer`
                                : undefined}
                        >
                            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                {deals.slice(0, VISIBLE_RESULTS_LIMIT).map((deal) => {
                                    const company = companiesById.get(deal.companyId || '');
                                    return (
                                        <Link key={deal.id} to={CRM_PATHS.deal(deal.id)} className={resultCardClass}>
                                            <p className="break-words font-semibold text-text-primary">{deal.title}</p>
                                            {company ? <p className="mt-1 break-words text-sm text-text-secondary">{company.name}</p> : null}
                                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                                <StageBadge stage={deal.stage} />
                                                <span className="text-sm text-text-secondary">{formatCurrencySek(deal.valueSek)}</span>
                                            </div>
                                            <TagChips tags={deal.tags} className="mt-3" />
                                        </Link>
                                    );
                                })}
                            </div>
                        </CrmPanel>
                    ) : null}
                </>
            ) : null}

            <CompanyFormModal
                open={companyFormOpen}
                saving={saving}
                error={mutationError}
                onClose={() => {
                    if (!saving) {
                        setCompanyFormOpen(false);
                        setDuplicateReview(null);
                        setMutationError('');
                    }
                }}
                onSubmit={handleCreateCompany}
            />
            <ContactFormModal
                open={contactFormOpen}
                saving={saving}
                error={mutationError}
                companies={data.companies}
                onClose={() => {
                    if (!saving) {
                        setContactFormOpen(false);
                        setDuplicateReview(null);
                        setMutationError('');
                    }
                }}
                onSubmit={handleCreateContact}
            />
            <DuplicateReviewDialog
                open={Boolean(duplicateReview)}
                entityLabel={duplicateReview?.kind === 'company' ? 'kund' : 'kontakt'}
                matches={duplicateReview?.matches || []}
                saving={saving}
                onCancel={() => setDuplicateReview(null)}
                onOpenExisting={(match) => {
                    const kind = duplicateReview?.kind;
                    setDuplicateReview(null);
                    setCompanyFormOpen(false);
                    setContactFormOpen(false);
                    if (kind === 'company') {
                        navigate(CRM_PATHS.company(match.id));
                    } else {
                        navigate(CRM_PATHS.contact(match.id));
                    }
                }}
                onCreateAnyway={() => {
                    if (!duplicateReview) return;
                    if (duplicateReview.kind === 'company') {
                        void handleCreateCompany(duplicateReview.input, true);
                    } else {
                        void handleCreateContact(duplicateReview.input, true);
                    }
                }}
            />
        </CrmShell>
    );
}

export const CrmCustomers = CrmCustomersPage;
