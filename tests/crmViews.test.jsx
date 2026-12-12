// @vitest-environment jsdom

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

vi.mock('../src/services/quoteRepositoryClient', () => ({ quoteRepository: {
    getQuoteLatestRevision: async () => ({ metadata: { quoteNumber: '2026-100' } }),
    getQuoteRevisions: async () => [2, 1].map(version => ({ version, revisionId: 'r' + version, savedAtMs: Date.now() }))
} }));

const repositoryMocks = vi.hoisted(() => ({
    getCompany: vi.fn(),
    getContact: vi.fn(),
    getDeal: vi.fn(),
    getMember: vi.fn(),
    listCustomerDirectory: vi.fn(),
    listCompanies: vi.fn(),
    listContacts: vi.fn(),
    listDeals: vi.fn(),
    listActivities: vi.fn(),
    listOpenTasks: vi.fn(),
    listDealActivities: vi.fn(),
    listMembers: vi.fn(),
    createMember: vi.fn(),
    findCompanyDuplicates: vi.fn(),
    findContactDuplicates: vi.fn(),
    createCompany: vi.fn(),
    updateCompany: vi.fn(),
    archiveCompany: vi.fn(),
    createContact: vi.fn(),
    updateContact: vi.fn(),
    archiveContact: vi.fn(),
    createDeal: vi.fn(),
    updateDeal: vi.fn(),
    archiveDeal: vi.fn(),
    createActivity: vi.fn(),
    completeActivity: vi.fn(),
    rescheduleActivity: vi.fn(),
    changeDealStage: vi.fn()
}));

vi.mock('../src/services/crmRepository', async (importOriginal) => ({
    ...await importOriginal(),
    crmRepository: repositoryMocks
}));

const workflowMocks = vi.hoisted(() => ({
    changeCrmDealStageWithQuote: vi.fn()
}));

vi.mock('../src/services/crmQuoteWorkflow', () => workflowMocks);

const notificationMocks = vi.hoisted(() => ({
    confirmAction: vi.fn(async () => true),
    notifySuccess: vi.fn(),
    notifyError: vi.fn()
}));

vi.mock('../src/services/notificationService', () => notificationMocks);

import { AuthContext } from '../src/store/AuthContext';
import {
    CrmCompanyDetailPage,
    CrmActivitiesPage,
    CrmCustomersPage,
    CrmDashboardPage,
    CrmDealDetailPage,
    CrmPipelinePage,
    buildCrmDashboardSummary,
    getQuickRescheduleAt
} from '../src/views/crm';
import { formatCrmDate } from '../src/views/crm/crmShared';

const NOW = new Date('2026-07-23T10:00:00+02:00').getTime();

function toLocalDateTimeInputValue(value) {
    const date = new Date(value);
    const pad = (part) => String(part).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const companies = [{
    id: 'company-1',
    name: 'Acme Utemiljö',
    normalizedName: 'acme utemiljö',
    orgNumber: '556000-0000',
    email: 'info@acme.se',
    phone: '070-123 45 67',
    website: 'https://acme.se',
    address: { street: 'Storgatan 1', postalCode: '111 11', city: 'Stockholm', country: 'Sverige' },
    tags: ['Prioriterad'],
    notes: '',
    searchText: 'acme utemiljo',
    searchPrefixes: [],
    archived: false,
    archivedAtMs: null,
    archivedByUid: '',
    createdAtMs: NOW - 100000,
    updatedAtMs: NOW - 1000,
    createdByUid: 'admin-1',
    createdByName: 'Anna Admin',
    updatedByUid: 'admin-1',
    updatedByName: 'Anna Admin'
}];

const contacts = [{
    id: 'contact-1',
    name: 'Ada Andersson',
    normalizedName: 'ada andersson',
    firstName: 'Ada',
    lastName: 'Andersson',
    companyId: 'company-1',
    role: 'Inköpschef',
    email: 'ada@acme.se',
    normalizedEmail: 'ada@acme.se',
    phone: '070-987 65 43',
    tags: [],
    notes: '',
    searchText: 'ada andersson ada acme se',
    searchPrefixes: [],
    archived: false,
    archivedAtMs: null,
    archivedByUid: '',
    createdAtMs: NOW - 90000,
    updatedAtMs: NOW - 900,
    createdByUid: 'admin-1',
    createdByName: 'Anna Admin',
    updatedByUid: 'admin-1',
    updatedByName: 'Anna Admin'
}];

const deals = [
    {
        id: 'deal-1',
        title: 'Acme terrass',
        companyId: 'company-1',
        primaryContactId: 'contact-1',
        ownerId: 'admin-1',
        ownerName: 'Anna Admin',
        stage: 'lead',
        valueSek: 500000,
        expectedCloseAtMs: NOW + 86400000,
        lostReason: '',
        quoteOwnerUid: '',
        quoteId: '',
        quoteNumber: '',
        quoteRevisionId: '',
        quoteVersion: 0,
        lastActivityAtMs: NOW - 86400000,
        nextActivityAtMs: 0,
        tags: ['Uteservering'],
        searchText: 'acme terrass',
        searchPrefixes: [],
        archived: false,
        archivedAtMs: null,
        archivedByUid: '',
        createdAtMs: NOW - 80000,
        updatedAtMs: NOW - 800,
        createdByUid: 'admin-1',
        createdByName: 'Anna Admin',
        updatedByUid: 'admin-1',
        updatedByName: 'Anna Admin'
    },
    {
        id: 'deal-2',
        title: 'Acme parasoller',
        companyId: 'company-1',
        primaryContactId: 'contact-1',
        ownerId: 'admin-1',
        ownerName: 'Anna Admin',
        stage: 'quote',
        valueSek: 250000,
        expectedCloseAtMs: NOW + 172800000,
        lostReason: '',
        quoteOwnerUid: '',
        quoteId: 'quote-1',
        quoteNumber: '2026-100',
        quoteRevisionId: 'revision-1',
        quoteVersion: 1,
        lastActivityAtMs: NOW - 1000,
        nextActivityAtMs: NOW + 86400000,
        tags: ['Parasoll'],
        searchText: 'acme parasoller',
        searchPrefixes: [],
        archived: false,
        archivedAtMs: null,
        archivedByUid: '',
        createdAtMs: NOW - 70000,
        updatedAtMs: NOW - 700,
        createdByUid: 'admin-1',
        createdByName: 'Anna Admin',
        updatedByUid: 'admin-1',
        updatedByName: 'Anna Admin'
    },
    {
        id: 'deal-3',
        title: 'Acme entré',
        companyId: 'company-1',
        primaryContactId: 'contact-1',
        ownerId: 'admin-1',
        ownerName: 'Anna Admin',
        stage: 'won',
        valueSek: 100000,
        expectedCloseAtMs: NOW,
        lostReason: '',
        quoteOwnerUid: '',
        quoteId: '',
        quoteNumber: '',
        quoteRevisionId: '',
        quoteVersion: 0,
        lastActivityAtMs: NOW,
        nextActivityAtMs: 0,
        tags: [],
        searchText: 'acme entré',
        searchPrefixes: [],
        archived: false,
        archivedAtMs: null,
        archivedByUid: '',
        createdAtMs: NOW - 60000,
        updatedAtMs: NOW - 600,
        createdByUid: 'admin-1',
        createdByName: 'Anna Admin',
        updatedByUid: 'admin-1',
        updatedByName: 'Anna Admin'
    }
];

const activities = [
    {
        id: 'activity-overdue',
        type: 'task',
        status: 'open',
        subject: 'Ring om slutligt besked',
        notes: 'Stäm av leveransvecka.',
        companyId: 'company-1',
        contactId: 'contact-1',
        dealId: 'deal-1',
        dueAtMs: NOW - 86400000,
        occurredAtMs: NOW - 172800000,
        completedAtMs: 0,
        assignedToId: 'admin-1',
        assignedToName: 'Anna Admin',
        searchText: 'ring om slutligt besked',
        searchPrefixes: [],
        archived: false,
        archivedAtMs: null,
        archivedByUid: '',
        createdAtMs: NOW - 172800000,
        updatedAtMs: NOW - 172800000,
        createdByUid: 'admin-1',
        createdByName: 'Anna Admin',
        updatedByUid: 'admin-1',
        updatedByName: 'Anna Admin'
    },
    {
        id: 'activity-today',
        type: 'task',
        status: 'open',
        subject: 'Skicka färgprover',
        notes: '',
        companyId: 'company-1',
        contactId: 'contact-1',
        dealId: 'deal-2',
        dueAtMs: NOW + 3600000,
        occurredAtMs: NOW,
        completedAtMs: 0,
        assignedToId: 'admin-1',
        assignedToName: 'Anna Admin',
        searchText: 'skicka färgprover',
        searchPrefixes: [],
        archived: false,
        archivedAtMs: null,
        archivedByUid: '',
        createdAtMs: NOW,
        updatedAtMs: NOW,
        createdByUid: 'admin-1',
        createdByName: 'Anna Admin',
        updatedByUid: 'admin-1',
        updatedByName: 'Anna Admin'
    }
];

const members = [{
    id: 'admin-1',
    name: 'Anna Admin',
    email: 'admin@example.com',
    normalizedEmail: 'admin@example.com',
    phone: '',
    title: '',
    searchText: 'anna admin',
    searchPrefixes: [],
    archived: false,
    archivedAtMs: null,
    archivedByUid: '',
    createdAtMs: NOW,
    updatedAtMs: NOW,
    createdByUid: 'admin-1',
    createdByName: 'Anna Admin',
    updatedByUid: 'admin-1',
    updatedByName: 'Anna Admin'
}];

function page(items) {
    return { items, nextCursor: null };
}

function createAuthValue() {
    return {
        user: { uid: 'admin-1', email: 'admin@example.com' },
        loading: false,
        accessLevel: 'full',
        canViewEverything: true,
        canStartQuote: true,
        canAccessSketch: true,
        canAccessQuoteHistory: true,
        canExportSketchToQuote: true,
        login: vi.fn(),
        logout: vi.fn(),
        retailer: null,
        isRetailer: false
    };
}

function LocationProbe() {
    const location = useLocation();
    return <output data-testid="location">{location.pathname}{location.search}</output>;
}

function renderCrm(node, route = '/crm') {
    return render(
        <AuthContext.Provider value={createAuthValue()}>
            <MemoryRouter initialEntries={[route]}>
                {node}
                <LocationProbe />
            </MemoryRouter>
        </AuthContext.Provider>
    );
}

beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);

    repositoryMocks.getCompany.mockReset().mockResolvedValue(companies[0]);
    repositoryMocks.getContact.mockReset().mockResolvedValue(contacts[0]);
    repositoryMocks.getDeal.mockReset().mockResolvedValue(deals[0]);
    repositoryMocks.getMember.mockReset().mockResolvedValue(members[0]);
    repositoryMocks.listCustomerDirectory.mockReset().mockResolvedValue({ companies, contacts, deals });
    repositoryMocks.listCompanies.mockReset().mockResolvedValue(page(companies));
    repositoryMocks.listContacts.mockReset().mockResolvedValue(page(contacts));
    repositoryMocks.listDeals.mockReset().mockResolvedValue(page(deals));
    repositoryMocks.listActivities.mockReset().mockResolvedValue(page(activities));
    repositoryMocks.listOpenTasks.mockReset().mockResolvedValue(activities);
    repositoryMocks.listDealActivities.mockReset().mockImplementation(async (dealId) => (
        activities.filter((activity) => activity.dealId === dealId)
    ));
    repositoryMocks.listMembers.mockReset().mockResolvedValue(page(members));
    repositoryMocks.createMember.mockReset().mockResolvedValue(members[0]);
    repositoryMocks.findCompanyDuplicates.mockReset().mockResolvedValue([]);
    repositoryMocks.findContactDuplicates.mockReset().mockResolvedValue([]);
    repositoryMocks.createCompany.mockReset().mockResolvedValue(companies[0]);
    repositoryMocks.updateCompany.mockReset().mockResolvedValue(companies[0]);
    repositoryMocks.archiveCompany.mockReset().mockResolvedValue(undefined);
    repositoryMocks.createContact.mockReset().mockResolvedValue(contacts[0]);
    repositoryMocks.updateContact.mockReset().mockResolvedValue(contacts[0]);
    repositoryMocks.archiveContact.mockReset().mockResolvedValue(undefined);
    repositoryMocks.createDeal.mockReset().mockResolvedValue(deals[0]);
    repositoryMocks.updateDeal.mockReset().mockResolvedValue(deals[0]);
    repositoryMocks.archiveDeal.mockReset().mockResolvedValue(undefined);
    repositoryMocks.createActivity.mockReset().mockResolvedValue(activities[0]);
    repositoryMocks.completeActivity.mockReset().mockResolvedValue(activities[0]);
    repositoryMocks.rescheduleActivity.mockReset().mockResolvedValue(activities[0]);
    repositoryMocks.changeDealStage.mockReset().mockResolvedValue(deals[0]);
    workflowMocks.changeCrmDealStageWithQuote.mockReset().mockResolvedValue(deals[0]);
    notificationMocks.confirmAction.mockClear();
    notificationMocks.notifySuccess.mockClear();
    notificationMocks.notifyError.mockClear();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('CRM views', () => {
    it('groups follow-ups by local day and detects missing next steps from open dated tasks', () => {
        const todayStartsAt = new Date(NOW).setHours(0, 0, 0, 0);
        const tomorrow = new Date(todayStartsAt);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const missing = { ...deals[0], id: 'deal-missing', nextActivityAtMs: tomorrow.getTime() };
        const ignored = { ...activities[0], dealId: missing.id };
        const summary = buildCrmDashboardSummary(
            [...deals, missing, { ...missing, id: 'deal-archived', archived: true }],
            [
                ...activities,
                { ...activities[1], id: 'today-midnight', dueAtMs: todayStartsAt },
                { ...activities[0], id: 'tomorrow-midnight', dueAtMs: tomorrow.getTime() },
                { ...ignored, id: 'completed', status: 'completed' },
                { ...ignored, id: 'archived', archived: true },
                { ...ignored, id: 'note', type: 'note' },
                { ...ignored, id: 'undated', dueAtMs: null }
            ],
            NOW
        );

        expect(summary.overdueTasks.map((activity) => activity.id)).toEqual(['activity-overdue']);
        expect(summary.todayTasks.map((activity) => activity.id)).toEqual(['today-midnight', 'activity-today']);
        expect(summary.upcomingTasks.map((activity) => activity.id)).toEqual(['tomorrow-midnight', 'undated']);
        expect(summary.dealsWithoutFollowUp.map((deal) => deal.id)).toEqual([missing.id]);
    });

    it('shows the to-do groups with direct customer and deal links', async () => {
        const missing = { ...deals[0], id: 'deal-missing', title: 'Acme takskydd' };
        const upcoming = { ...activities[0], id: 'activity-upcoming', subject: 'Stäm av ritningen', dueAtMs: NOW + 86400000 };
        const undated = { ...upcoming, id: 'activity-undated', subject: 'Återkom om takskydd', dueAtMs: null, dealId: missing.id };
        repositoryMocks.listCustomerDirectory.mockResolvedValue({ companies, contacts, deals: [...deals, missing] });
        repositoryMocks.listOpenTasks.mockResolvedValue([
            { ...activities[0], companyId: 'company-missing', contactId: null }, activities[1], upcoming, undated
        ]);
        renderCrm(<CrmDashboardPage />);

        const overdue = within((await screen.findByRole('heading', { name: 'Försenat' })).closest('section'));
        const today = within(screen.getByRole('heading', { name: 'I dag' }).closest('section'));
        const future = within(screen.getByRole('heading', { name: 'Kommande' }).closest('section'));
        const missingStep = within(screen.getByRole('heading', { name: 'Affärer utan nästa steg' }).closest('section'));
        expect(screen.getByRole('heading', { name: 'Att göra' })).toBeTruthy();
        expect(overdue.getByText('Ring om slutligt besked')).toBeTruthy();
        expect(overdue.getByRole('link', { name: /Acme Utemiljö/ }).getAttribute('href')).toBe('/crm/customers/company-1');
        expect(overdue.getByRole('link', { name: /Acme terrass/ }).getAttribute('href')).toBe('/crm/deals/deal-1');
        expect(today.getByText('Skicka färgprover')).toBeTruthy();
        expect(future.getByText('Stäm av ritningen')).toBeTruthy();
        expect(future.getByText('Återkom om takskydd')).toBeTruthy();
        expect(future.getByText('Datum saknas')).toBeTruthy();
        expect(missingStep.getByRole('link', { name: /Acme takskydd/ }).getAttribute('href')).toBe('/crm/deals/deal-missing');
        expect(missingStep.getByRole('link', { name: /Acme Utemiljö/ }).getAttribute('href')).toBe('/crm/customers/company-1');
    });

    it('moves a rescheduled task between groups and reveals a missing next step when it is completed', async () => {
        const task = activities[0];
        const moved = { ...task, dueAtMs: getQuickRescheduleAt(task, 1, NOW) };
        repositoryMocks.listOpenTasks.mockResolvedValue([task, activities[1]]);
        repositoryMocks.rescheduleActivity.mockResolvedValue(moved);
        repositoryMocks.completeActivity.mockResolvedValue({ ...moved, status: 'completed' });
        renderCrm(<CrmDashboardPage />);

        const overdue = within((await screen.findByRole('heading', { name: 'Försenat' })).closest('section'));
        fireEvent.click(overdue.getByLabelText(`Flytta ${task.subject}`));
        fireEvent.click(overdue.getByRole('button', { name: 'Imorgon' }));

        const upcoming = within(screen.getByRole('heading', { name: 'Kommande' }).closest('section'));
        await upcoming.findByText(task.subject);
        expect(overdue.queryByText(task.subject)).toBeNull();
        fireEvent.click(upcoming.getByRole('button', { name: 'Markera som klar' }));

        const missingStep = within(screen.getByRole('heading', { name: 'Affärer utan nästa steg' }).closest('section'));
        expect(await missingStep.findByRole('link', { name: /Acme terrass/ })).toBeTruthy();
        expect(upcoming.queryByText(task.subject)).toBeNull();
        expect(repositoryMocks.listOpenTasks).toHaveBeenCalledTimes(1);
    });

    it('renders the responsive pipeline and sends a stage change through the repository', async () => {
        renderCrm(<CrmPipelinePage />, '/crm/pipeline');

        await waitFor(() => expect(screen.getByText('Acme terrass')).toBeTruthy());
        expect(screen.getByText('Uteservering')).toBeTruthy();
        expect(screen.getByText('Saknar nästa aktivitet')).toBeTruthy();
        expect(screen.getByRole('region', { name: 'Affärspipeline' })).toBeTruthy();

        fireEvent.change(screen.getByLabelText('Ändra fas för Acme terrass'), {
            target: { value: 'won' }
        });

        await waitFor(() => expect(workflowMocks.changeCrmDealStageWithQuote).toHaveBeenCalledWith({
            dealId: 'deal-1',
            stage: 'won',
            lostReason: undefined,
            actor: { uid: 'admin-1', email: 'admin@example.com' }
        }));
    });

    it('searches deal tags locally and submits comma-separated deal tags', async () => {
        renderCrm(<CrmPipelinePage />, '/crm/pipeline');

        await waitFor(() => expect(screen.getByText('Acme terrass')).toBeTruthy());
        fireEvent.change(screen.getByLabelText('Sök i pipeline'), { target: { value: 'Uteservering' } });
        expect(screen.getByText('Acme terrass')).toBeTruthy();
        expect(screen.queryByText('Acme parasoller')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Skapa affär' }));
        const dialog = screen.getByRole('dialog', { name: 'Skapa affär' });
        fireEvent.change(within(dialog).getByLabelText('Affärsnamn *'), { target: { value: 'Ny uteservering' } });
        fireEvent.change(within(dialog).getByLabelText('Taggar'), { target: { value: 'Uteservering, Viktig' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Skapa affär' }));

        await waitFor(() => expect(repositoryMocks.createDeal).toHaveBeenCalledWith(expect.objectContaining({
            actor: { uid: 'admin-1', email: 'admin@example.com' },
            title: 'Ny uteservering',
            tags: ['Uteservering', 'Viktig']
        })));
    });

    it('summarizes customer contacts, open deals and follow-up state', async () => {
        renderCrm(<CrmCustomersPage />, '/crm/customers');

        const table = within(await screen.findByRole('table'));
        expect(table.getByText('Ada Andersson')).toBeTruthy();
        expect(table.queryByText('+0 ytterligare')).toBeNull();
        expect(table.getByRole('columnheader', { name: 'Pipelinevärde' })).toBeTruthy();
        expect(table.getByRole('link', { name: 'Acme Utemiljö' }).getAttribute('href')).toBe('/crm/customers/company-1');
    });

    it('shows customer, contact and the next open follow-up in the stacked customer rows', async () => {
        const otherCompany = { ...companies[0], id: 'company-2', name: 'Bryggans Bistro' };
        const companyWithoutFollowUp = { ...companies[0], id: 'company-3', name: 'Ekbackens Café' };
        const otherDeal = { ...deals[0], id: 'deal-4', companyId: otherCompany.id, primaryContactId: null };
        const companyTask = {
            ...activities[0],
            id: 'activity-company',
            subject: 'Stäm av leveransen',
            contactId: null,
            dealId: null,
            dueAtMs: NOW
        };
        const dealTask = {
            ...activities[0],
            id: 'activity-deal',
            subject: 'Skicka nytt pris',
            companyId: null,
            contactId: null,
            dealId: otherDeal.id,
            dueAtMs: NOW + 86400000
        };
        repositoryMocks.listCustomerDirectory.mockResolvedValue({
            companies: [...companies, otherCompany, companyWithoutFollowUp],
            contacts,
            deals: [...deals, otherDeal]
        });
        repositoryMocks.listOpenTasks.mockResolvedValue([
            { ...activities[1], dueAtMs: NOW + 172800000 },
            dealTask,
            companyTask
        ]);

        renderCrm(<CrmCustomersPage />, '/crm/customers');

        const stacked = within(await screen.findByRole('list', { name: 'Företag' }));
        const customer = stacked.getByRole('link', { name: 'Acme Utemiljö' });
        const customerRow = within(customer.closest('li'));
        expect(customer.getAttribute('href')).toBe('/crm/customers/company-1');
        expect(customerRow.getByText('Ada Andersson').closest('a').getAttribute('href')).toBe('/crm/contacts/contact-1');
        expect(customerRow.getByText('Nästa uppföljning')).toBeTruthy();
        expect(customerRow.getByText(companyTask.subject)).toBeTruthy();
        expect(customerRow.getByText(formatCrmDate(companyTask.dueAtMs, true))).toBeTruthy();
        expect(customerRow.queryByText('Skicka färgprover')).toBeNull();

        const dealCustomerRow = within(stacked.getByRole('link', { name: otherCompany.name }).closest('li'));
        expect(dealCustomerRow.getByRole('link', { name: /Skicka nytt pris/ }).getAttribute('href')).toBe('/crm/deals/deal-4');
        expect(dealCustomerRow.getByText(formatCrmDate(dealTask.dueAtMs, true))).toBeTruthy();

        const missingFollowUpRow = within(stacked.getByRole('link', { name: companyWithoutFollowUp.name }).closest('li'));
        expect(missingFollowUpRow.getByText('Ingen kontakt')).toBeTruthy();
        expect(missingFollowUpRow.getByText('Ingen uppföljning planerad')).toBeTruthy();
    });

    it('links matching contacts and deals and preserves company summaries and picker choices', async () => {
        renderCrm(<CrmCustomersPage />, '/crm/customers');
        const search = await screen.findByRole('searchbox', { name: 'Sök kunder, kontakter eller affärer' });

        fireEvent.change(search, { target: { value: 'ada@acme.se' } });
        const contact = await screen.findByRole('link', { name: /Ada Andersson/ });
        expect(contact.getAttribute('href')).toBe('/crm/contacts/contact-1');
        expect(contact.textContent).toContain('Acme Utemiljö');

        fireEvent.change(search, { target: { value: 'parasoller' } });
        const deal = await screen.findByRole('link', { name: /Acme parasoller/ });
        expect(deal.getAttribute('href')).toBe('/crm/deals/deal-2');

        fireEvent.click(screen.getByRole('button', { name: 'Lägg till kontakt' }));
        const contactDialog = screen.getByRole('dialog', { name: 'Lägg till kontakt' });
        const companyPicker = within(contactDialog).getByRole('combobox', { name: 'Företag' });
        expect(within(companyPicker).getByRole('option', { name: 'Acme Utemiljö' })).toBeTruthy();
        fireEvent.click(within(contactDialog).getByRole('button', { name: 'Avbryt' }));

        fireEvent.change(search, { target: { value: 'utemiljo' } });
        const table = within(await screen.findByRole('table'));
        const company = table.getByRole('link', { name: 'Acme Utemiljö' });
        const row = company.closest('tr');
        expect(within(row).getByText('Ada Andersson')).toBeTruthy();
        expect(within(row).getByText(/750\s*000\s*kr/)).toBeTruthy();
        expect(repositoryMocks.listCustomerDirectory).toHaveBeenCalledTimes(1);
    });

    it('offers to create a quote with the deal preselected', async () => {
        renderCrm(
            <Routes><Route path="/crm/deals/:dealId" element={<CrmDealDetailPage />} /></Routes>,
            '/crm/deals/deal-1'
        );

        const createQuote = await screen.findByRole('link', { name: 'Skapa offert' });
        expect(createQuote.getAttribute('href')).toBe('/quote/new/product-lines?crmDealId=deal-1&start=1');
    });

    it('loads a deal by ID and changes its stage through the quote-aware control', async () => {
        const linkedDeal = { ...deals[1], quoteOwnerUid: 'admin-1' };
        repositoryMocks.getDeal.mockResolvedValue(linkedDeal);
        repositoryMocks.listDeals.mockResolvedValue(page([deals[0]]));
        workflowMocks.changeCrmDealStageWithQuote.mockResolvedValue({ ...linkedDeal, stage: 'won' });
        renderCrm(
            <Routes><Route path="/crm/deals/:dealId" element={<CrmDealDetailPage />} /></Routes>,
            '/crm/deals/deal-2'
        );

        const stage = await screen.findByRole('combobox', { name: 'Pipelinefas' });
        expect(stage.value).toBe('quote');
        fireEvent.click(screen.getByRole('button', { name: 'Redigera' }));
        const editDialog = screen.getByRole('dialog', { name: 'Redigera affär' });
        expect(within(editDialog).queryByRole('combobox', { name: 'Pipelinefas' })).toBeNull();
        fireEvent.click(within(editDialog).getByRole('button', { name: 'Avbryt' }));

        fireEvent.change(stage, { target: { value: 'won' } });
        await screen.findByRole('option', { name: /v2 ·/ });
        expect(workflowMocks.changeCrmDealStageWithQuote).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText('Godkänd offertversion'), { target: { value: 'r1' } });
        fireEvent.click(screen.getByRole('button', { name: 'Bekräfta version' }));
        await waitFor(() => expect(stage.value).toBe('won'));
        expect(workflowMocks.changeCrmDealStageWithQuote).toHaveBeenCalledWith(expect.objectContaining({
            dealId: 'deal-2', stage: 'won', acceptance: { version: 1, revisionId: 'r1' }
        }));
        expect(repositoryMocks.updateDeal).not.toHaveBeenCalled();
    });

    it('uses the earliest remaining open task for the deal date after rescheduling and completion', async () => {
        const [first, second] = [activities[0], { ...activities[1], dealId: 'deal-1' }];
        repositoryMocks.listDealActivities.mockResolvedValue([first, second]);
        const moved = { ...first, dueAtMs: getQuickRescheduleAt(first, 7, NOW) };
        repositoryMocks.rescheduleActivity.mockResolvedValue(moved);
        repositoryMocks.completeActivity.mockResolvedValue({ ...second, status: 'completed' });
        renderCrm(
            <Routes><Route path="/crm/deals/:dealId" element={<CrmDealDetailPage />} /></Routes>,
            '/crm/deals/deal-1'
        );

        const metric = (await screen.findByText('Nästa aktivitet')).parentElement;
        expect(within(metric).getByText(formatCrmDate(first.dueAtMs, true))).toBeTruthy();
        const firstTask = screen.getByText(first.subject).closest('article');
        fireEvent.click(within(firstTask).getByLabelText(`Flytta ${first.subject}`));
        fireEvent.click(within(firstTask).getByRole('button', { name: 'Nästa vecka' }));
        await waitFor(() => expect(within(metric).getByText(formatCrmDate(second.dueAtMs, true))).toBeTruthy());
        expect(within(firstTask).getByText(formatCrmDate(moved.dueAtMs, true))).toBeTruthy();

        const secondTask = screen.getByText(second.subject).closest('article');
        fireEvent.click(within(secondTask).getByRole('button', { name: 'Markera som klar' }));
        await waitFor(() => expect(within(metric).getByText(formatCrmDate(moved.dueAtMs, true))).toBeTruthy());
        expect(repositoryMocks.listDealActivities).toHaveBeenCalledTimes(1);
        expect(repositoryMocks.listDealActivities).toHaveBeenCalledWith('deal-1');
    });

    it('plans a dated follow-up from the deal with the customer and contact already attached', async () => {
        repositoryMocks.listDealActivities.mockResolvedValue([]);
        repositoryMocks.createActivity.mockImplementation(async (input) => ({
            ...activities[0], ...input, id: 'new-follow-up'
        }));
        renderCrm(
            <Routes><Route path="/crm/deals/:dealId" element={<CrmDealDetailPage />} /></Routes>,
            '/crm/deals/deal-1'
        );

        const plan = await screen.findByRole('button', { name: 'Planera uppföljning' });
        fireEvent.click(plan);
        const dialog = screen.getByRole('dialog', { name: 'Planera uppföljning' });
        expect(dialog.textContent).toContain('Acme terrass · Acme Utemiljö · Ada Andersson');
        fireEvent.change(within(dialog).getByLabelText('Rubrik *'), { target: { value: 'Ring om ritningen' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Imorgon' }));
        const dueDate = within(dialog).getByLabelText('Förfallotid *');
        const tomorrow = new Date(NOW);
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(9, 0, 0, 0);
        expect(dueDate.value).toBe(toLocalDateTimeInputValue(tomorrow.getTime()));
        fireEvent.click(within(dialog).getByRole('button', { name: 'Spara uppföljning' }));

        const task = (await screen.findByRole('heading', { name: 'Ring om ritningen' })).closest('article');
        expect(within(task).getByRole('button', { name: 'Markera som klar' })).toBeTruthy();
        expect(repositoryMocks.createActivity).toHaveBeenCalledOnce();
        expect(repositoryMocks.createActivity).toHaveBeenCalledWith(expect.objectContaining({
            type: 'task', status: 'open', companyId: 'company-1', contactId: 'contact-1', dealId: 'deal-1',
            subject: 'Ring om ritningen', dueAtMs: tomorrow.getTime()
        }));
        const metric = screen.getByText('Nästa aktivitet').parentElement;
        expect(within(metric).getByText(formatCrmDate(tomorrow.getTime(), true))).toBeTruthy();
        expect(screen.queryByRole('dialog', { name: 'Planera uppföljning' })).toBeNull();
    });

    it('warns about a duplicate company and supports cancel plus create anyway', async () => {
        repositoryMocks.findCompanyDuplicates.mockResolvedValue(companies);
        renderCrm(<CrmCustomersPage />, '/crm/customers');

        await screen.findByRole('table');
        fireEvent.click(screen.getByRole('button', { name: 'Lägg till kund' }));
        const companyDialog = screen.getByRole('dialog', { name: 'Lägg till kund' });
        fireEvent.change(within(companyDialog).getByLabelText('Företagsnamn *'), { target: { value: 'Acme Utemiljö' } });
        fireEvent.change(within(companyDialog).getByLabelText('Organisationsnummer'), { target: { value: '556000-0000' } });
        fireEvent.click(within(companyDialog).getByRole('button', { name: 'Skapa kund' }));

        const duplicateDialog = await screen.findByRole('dialog', { name: 'Möjlig dubblett' });
        expect(within(duplicateDialog).getByText('Acme Utemiljö')).toBeTruthy();
        fireEvent.click(within(duplicateDialog).getByRole('button', { name: 'Avbryt' }));
        expect(screen.queryByRole('dialog', { name: 'Möjlig dubblett' })).toBeNull();
        expect(repositoryMocks.createCompany).not.toHaveBeenCalled();

        fireEvent.click(within(companyDialog).getByRole('button', { name: 'Skapa kund' }));
        const secondReview = await screen.findByRole('dialog', { name: 'Möjlig dubblett' });
        fireEvent.click(within(secondReview).getByRole('button', { name: 'Skapa ändå' }));

        await waitFor(() => expect(repositoryMocks.createCompany).toHaveBeenCalledWith(expect.objectContaining({
            name: 'Acme Utemiljö',
            orgNumber: '556000-0000'
        })));
    });

    it('opens an existing company from the duplicate warning', async () => {
        repositoryMocks.findCompanyDuplicates.mockResolvedValue(companies);
        renderCrm(<CrmCustomersPage />, '/crm/customers');

        await screen.findByRole('table');
        fireEvent.click(screen.getByRole('button', { name: 'Lägg till kund' }));
        const companyDialog = screen.getByRole('dialog', { name: 'Lägg till kund' });
        fireEvent.change(within(companyDialog).getByLabelText('Företagsnamn *'), { target: { value: 'Acme Utemiljö' } });
        fireEvent.click(within(companyDialog).getByRole('button', { name: 'Skapa kund' }));

        const duplicateDialog = await screen.findByRole('dialog', { name: 'Möjlig dubblett' });
        fireEvent.click(within(duplicateDialog).getByRole('button', { name: 'Öppna befintlig' }));

        expect(screen.getByTestId('location').textContent).toBe('/crm/customers/company-1');
        expect(repositoryMocks.createCompany).not.toHaveBeenCalled();
    });

    it('checks contact duplicates and preserves contact tags when creating anyway', async () => {
        repositoryMocks.findContactDuplicates.mockResolvedValue(contacts);
        renderCrm(<CrmCustomersPage />, '/crm/customers');

        await screen.findByRole('table');
        fireEvent.click(screen.getByRole('button', { name: 'Lägg till kontakt' }));
        const contactDialog = screen.getByRole('dialog', { name: 'Lägg till kontakt' });
        fireEvent.change(within(contactDialog).getByLabelText('Namn *'), { target: { value: 'Ada Andersson' } });
        fireEvent.change(within(contactDialog).getByLabelText('Företag'), { target: { value: 'company-1' } });
        fireEvent.change(within(contactDialog).getByLabelText('E-post'), { target: { value: 'ada@acme.se' } });
        fireEvent.change(within(contactDialog).getByLabelText('Taggar'), { target: { value: 'Inköp, Prioriterad' } });
        fireEvent.click(within(contactDialog).getByRole('button', { name: 'Skapa kontakt' }));

        await waitFor(() => expect(repositoryMocks.findContactDuplicates).toHaveBeenCalledWith({
            companyId: 'company-1',
            name: 'Ada Andersson',
            email: 'ada@acme.se'
        }));
        const duplicateDialog = screen.getByRole('dialog', { name: 'Möjlig dubblett' });
        fireEvent.click(within(duplicateDialog).getByRole('button', { name: 'Skapa ändå' }));

        await waitFor(() => expect(repositoryMocks.createContact).toHaveBeenCalledWith(expect.objectContaining({
            name: 'Ada Andersson',
            companyId: 'company-1',
            tags: ['Inköp', 'Prioriterad']
        })));
    });

    it('renders a customer timeline and completes an open task', async () => {
        renderCrm(
            <Routes>
                <Route path="/crm/customers/:companyId" element={<CrmCompanyDetailPage />} />
            </Routes>,
            '/crm/customers/company-1'
        );

        await waitFor(() => expect(screen.getByText('Ring om slutligt besked')).toBeTruthy());
        expect(screen.getByText('Skicka färgprover')).toBeTruthy();

        const overdueArticle = screen.getByText('Ring om slutligt besked').closest('article');
        const completeButton = overdueArticle.querySelector('button');
        expect(completeButton).toBeTruthy();
        fireEvent.click(completeButton);

        await waitFor(() => expect(repositoryMocks.completeActivity).toHaveBeenCalledWith({
            activityId: 'activity-overdue',
            actor: { uid: 'admin-1', email: 'admin@example.com' }
        }));
    });

    it('moves an open task to tomorrow while preserving its local clock', async () => {
        const expectedDueAtMs = getQuickRescheduleAt(activities[0], 1, NOW);
        repositoryMocks.rescheduleActivity.mockResolvedValue({
            ...activities[0],
            dueAtMs: expectedDueAtMs
        });
        renderCrm(
            <Routes>
                <Route path="/crm/customers/:companyId" element={<CrmCompanyDetailPage />} />
            </Routes>,
            '/crm/customers/company-1'
        );

        await waitFor(() => expect(screen.getByText('Ring om slutligt besked')).toBeTruthy());
        const task = screen.getByText('Ring om slutligt besked').closest('article');
        fireEvent.click(within(task).getByLabelText('Flytta Ring om slutligt besked'));
        fireEvent.click(within(task).getByRole('button', { name: 'Imorgon' }));

        await waitFor(() => expect(repositoryMocks.rescheduleActivity).toHaveBeenCalledWith({
            activityId: 'activity-overdue',
            actor: { uid: 'admin-1', email: 'admin@example.com' },
            dueAtMs: expectedDueAtMs
        }));
        expect(notificationMocks.notifySuccess).toHaveBeenCalled();
    });

    it('moves seven calendar days and rejects a custom time in the past', async () => {
        const dueDate = new Date(activities[0].dueAtMs);
        const nextWeek = new Date(getQuickRescheduleAt(activities[0], 7, NOW));
        const expectedDate = new Date(NOW);
        expectedDate.setDate(expectedDate.getDate() + 7);
        expect(nextWeek.getFullYear()).toBe(expectedDate.getFullYear());
        expect(nextWeek.getMonth()).toBe(expectedDate.getMonth());
        expect(nextWeek.getDate()).toBe(expectedDate.getDate());
        expect(nextWeek.getHours()).toBe(dueDate.getHours());
        expect(nextWeek.getMinutes()).toBe(dueDate.getMinutes());

        renderCrm(
            <Routes>
                <Route path="/crm/customers/:companyId" element={<CrmCompanyDetailPage />} />
            </Routes>,
            '/crm/customers/company-1'
        );
        await waitFor(() => expect(screen.getByText('Ring om slutligt besked')).toBeTruthy());
        let task = screen.getByText('Ring om slutligt besked').closest('article');
        fireEvent.click(within(task).getByLabelText('Flytta Ring om slutligt besked'));
        fireEvent.click(within(task).getByRole('button', { name: 'Nästa vecka' }));
        await waitFor(() => expect(repositoryMocks.rescheduleActivity).toHaveBeenCalledWith({
            activityId: 'activity-overdue',
            actor: { uid: 'admin-1', email: 'admin@example.com' },
            dueAtMs: nextWeek.getTime()
        }));

        repositoryMocks.rescheduleActivity.mockClear();
        task = screen.getByText('Ring om slutligt besked').closest('article');
        fireEvent.click(within(task).getByLabelText('Flytta Ring om slutligt besked'));
        fireEvent.click(within(task).getByRole('button', { name: 'Välj datum' }));
        const customDialog = screen.getByRole('dialog', { name: 'Flytta uppgift' });
        fireEvent.change(within(customDialog).getByLabelText('Nytt datum och tid *'), {
            target: { value: toLocalDateTimeInputValue(NOW - 60 * 60 * 1000) }
        });
        fireEvent.submit(customDialog.querySelector('form'));

        await waitFor(() => expect(notificationMocks.notifyError).toHaveBeenCalledWith('Välj en giltig tidpunkt i framtiden.'));
        expect(repositoryMocks.rescheduleActivity).not.toHaveBeenCalled();
        expect(within(customDialog).getByRole('alert').textContent).toBe('Välj en giltig tidpunkt i framtiden.');
    });

    it('moves an open task to a valid custom date and time', async () => {
        const customValue = '2026-07-30T15:45';
        const dueAtMs = new Date(customValue).getTime();
        repositoryMocks.rescheduleActivity.mockResolvedValue({
            ...activities[0],
            dueAtMs
        });
        renderCrm(
            <Routes>
                <Route path="/crm/customers/:companyId" element={<CrmCompanyDetailPage />} />
            </Routes>,
            '/crm/customers/company-1'
        );

        await waitFor(() => expect(screen.getByText('Ring om slutligt besked')).toBeTruthy());
        const task = screen.getByText('Ring om slutligt besked').closest('article');
        fireEvent.click(within(task).getByLabelText('Flytta Ring om slutligt besked'));
        fireEvent.click(within(task).getByRole('button', { name: 'Välj datum' }));
        const customDialog = screen.getByRole('dialog', { name: 'Flytta uppgift' });
        fireEvent.change(within(customDialog).getByLabelText('Nytt datum och tid *'), {
            target: { value: customValue }
        });
        fireEvent.submit(customDialog.querySelector('form'));

        await waitFor(() => expect(repositoryMocks.rescheduleActivity).toHaveBeenCalledWith({
            activityId: 'activity-overdue',
            actor: { uid: 'admin-1', email: 'admin@example.com' },
            dueAtMs
        }));
        expect(notificationMocks.notifySuccess).toHaveBeenCalled();
    });

    it('creates logged activities as completed and tasks as open', async () => {
        renderCrm(<CrmActivitiesPage />, '/crm/activities');
        await waitFor(() => expect(screen.getByText('Aktivitetslista')).toBeTruthy());

        fireEvent.click(screen.getByRole('button', { name: 'Registrera aktivitet' }));
        let dialog = screen.getByRole('dialog', { name: 'Registrera aktivitet' });
        fireEvent.change(within(dialog).getByLabelText('Rubrik *'), { target: { value: 'Kund ringde' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Spara aktivitet' }));

        await waitFor(() => expect(repositoryMocks.createActivity).toHaveBeenCalledWith(expect.objectContaining({
            type: 'note',
            status: 'completed',
            subject: 'Kund ringde',
            dueAtMs: null,
            occurredAtMs: expect.any(Number),
            completedAtMs: expect.any(Number)
        })));
        const loggedActivity = repositoryMocks.createActivity.mock.calls[0][0];
        expect(loggedActivity.completedAtMs).toBe(loggedActivity.occurredAtMs);
        expect(loggedActivity.occurredAtMs).toBeGreaterThanOrEqual(NOW);
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Registrera aktivitet' })).toBeNull());

        repositoryMocks.createActivity.mockClear();
        fireEvent.click(screen.getByRole('button', { name: 'Registrera aktivitet' }));
        dialog = screen.getByRole('dialog', { name: 'Registrera aktivitet' });
        fireEvent.change(within(dialog).getByLabelText('Typ'), { target: { value: 'task' } });
        fireEvent.change(within(dialog).getByLabelText('Förfallotid *'), { target: { value: '2026-07-24T14:30' } });
        fireEvent.change(within(dialog).getByLabelText('Rubrik *'), { target: { value: 'Följ upp offert' } });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Spara aktivitet' }));

        await waitFor(() => expect(repositoryMocks.createActivity).toHaveBeenCalledWith(expect.objectContaining({
            type: 'task',
            status: 'open',
            subject: 'Följ upp offert',
            dueAtMs: new Date('2026-07-24T14:30').getTime(),
            occurredAtMs: expect.any(Number),
            completedAtMs: null
        })));
    });
});
