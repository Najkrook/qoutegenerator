import type {
    AccessUser,
    CrmSynchronizationIssue,
    CustomerInfo,
    FirestoreDocRef,
    CreateQuoteInput,
    AcceptedRevision,
    GetQuoteRevisionByVersionInput,
    GetAllUsersQuotesInput,
    GetQuoteLatestRevisionInput,
    GetQuoteRevisionsInput,
    GetUserQuotesInput,
    QuoteFilters,
    QuoteLatestRevisionResult,
    QuoteMetadata,
    QuoteRepository,
    QuoteRepositoryDeps,
    QuoteRevision,
    QuoteRevisionSaveInput,
    QuoteStatus,
    RawPersistedCustomerInfo,
    RawQuoteMetadataDoc,
    RawQuoteRevisionDoc,
    RawQuoteSummary,
    RepositoryQuoteStatePayload,
    RepositoryQuoteSummaryPayload,
    UnknownRecord,
    UpdateQuoteCrmSynchronizationIssueInput,
    UpdateQuoteCrmSynchronizationIssueResult,
    UpdateQuoteStatusInput
} from '../types/contracts';
import { stripPrivateQuoteStateData } from '../utils/quoteStateSanitization';
import { normalizeQuoteCommercialSnapshot } from './quoteCommercialSnapshot';

export const QUOTE_STATUS_VALUES: QuoteStatus[] = ['draft', 'sent', 'won', 'lost', 'archived'];

const EMPTY_SUMMARY: RawQuoteSummary = {
    finalTotalSek: 0,
    grossTotalSek: 0,
    totalDiscountSek: 0
};

const QUOTE_COUNTER_COLLECTION = 'quote_counters';
const QUOTE_NUMBER_TIME_ZONE = 'Europe/Stockholm';

interface QuoteSearchSource extends UnknownRecord {
    customerName?: unknown;
    company?: unknown;
    reference?: unknown;
    customerReference?: unknown;
    status?: unknown;
}

interface QuoteCounterDoc extends UnknownRecord {
    lastSequence?: unknown;
    updatedAtMs?: unknown;
}

interface BuildQuoteMetadataInput {
    quoteId: string;
    ownerUid: string;
    customerInfo?: Partial<CustomerInfo> | unknown;
    summary?: Partial<RawQuoteSummary> | unknown;
    status?: QuoteStatus | string;
    nowMs: number;
    user?: AccessUser | null;
    latestVersion: number;
    latestRevisionId: string;
    existing?: Partial<QuoteMetadata> | unknown;
    retailerName?: string | null;
    quoteNumber?: string | null;
    quoteDateKey?: string | null;
    quoteSequence?: number | null;
    crmDealId?: string | null;
    crmSynchronizationIssue?: CrmSynchronizationIssue | null;
    latestSaveIntentId?: string | null;
}

type RevisionSaveContext = QuoteRevisionSaveInput & { retailerName?: string | null };
type NormalizedRevisionRecord = Omit<QuoteRevision, 'revisionId'>;

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

function isObject(value: unknown): value is UnknownRecord {
    return value != null && typeof value === 'object' && !Array.isArray(value);
}

function toRecord<T extends UnknownRecord = UnknownRecord>(value: unknown): T {
    return (isObject(value) ? value : {}) as T;
}

export function sanitizeQuoteRevisionState(value: unknown): RepositoryQuoteStatePayload {
    if (!isObject(value)) return {};
    return clone(stripPrivateQuoteStateData(value)) as RepositoryQuoteStatePayload;
}

function toStatePayload(value: unknown): RepositoryQuoteStatePayload {
    return sanitizeQuoteRevisionState(value);
}

function toSummaryPayload(value: unknown): RepositoryQuoteSummaryPayload {
    return isObject(value) ? clone(value) as RepositoryQuoteSummaryPayload : { ...EMPTY_SUMMARY };
}

function toNumber(value: unknown, fallback: number): number;
function toNumber(value: unknown, fallback: null): number | null;
function toNumber(value: unknown, fallback: number | null = 0): number | null {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function formatQuoteDateKey(nowMs: number): string {
    const formatter = new Intl.DateTimeFormat('sv-SE', {
        timeZone: QUOTE_NUMBER_TIME_ZONE,
        year: '2-digit',
        month: '2-digit',
        day: '2-digit'
    });
    const parts = formatter.formatToParts(new Date(nowMs));
    const year = parts.find((part) => part.type === 'year')?.value || '00';
    const month = parts.find((part) => part.type === 'month')?.value || '00';
    const day = parts.find((part) => part.type === 'day')?.value || '00';
    return `${year}${month}${day}`;
}

function buildQuoteNumber(dateKey: string, quoteSequence: number): string {
    return `BRIXX - ${dateKey}-${String(quoteSequence).padStart(3, '0')}`;
}

function normalizeSaveIntentId(value: unknown): string {
    return String(value || '').trim().replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120);
}

function buildSaveIntentRevisionId(saveIntentId: unknown): string | null {
    const normalized = normalizeSaveIntentId(saveIntentId);
    return normalized ? `intent_${normalized}` : null;
}

function buildSaveIntentQuoteId(saveIntentId: unknown): string | null {
    const normalized = normalizeSaveIntentId(saveIntentId);
    return normalized ? `quote_${normalized}` : null;
}

function normalizeQuoteSequence(value: unknown): number | null {
    const parsed = toNumber(value, null);
    return parsed != null && parsed >= 0 ? parsed : null;
}

function getNextQuoteSequence(counter: QuoteCounterDoc | unknown): number {
    const current = Math.max(100, toNumber(toRecord<QuoteCounterDoc>(counter).lastSequence, 100) || 100);
    return current + 1;
}

export function normalizeQuoteStatus(status: unknown): QuoteStatus {
    const normalized = String(status || '').toLowerCase();
    return QUOTE_STATUS_VALUES.includes(normalized as QuoteStatus) ? (normalized as QuoteStatus) : 'draft';
}

export function normalizeCrmSynchronizationIssue(value: unknown): CrmSynchronizationIssue | null {
    if (!isObject(value)) return null;

    const code = String(value.code || 'unknown');
    const normalizedCode: CrmSynchronizationIssue['code'] = (
        code === 'pending'
        || code === 'conflict'
        || code === 'deal-not-found'
        || code === 'unauthorized'
        || code === 'timeout'
        || code === 'unavailable'
    ) ? code : 'unknown';
    const dealId = String(value.dealId || '').trim();
    if (!dealId) return null;

    return {
        code: normalizedCode,
        dealId,
        saveIntentId: String(value.saveIntentId || ''),
        revisionId: String(value.revisionId || ''),
        quoteVersion: Math.max(1, toNumber(value.quoteVersion, 1) || 1),
        firstFailedAtMs: Math.max(0, toNumber(value.firstFailedAtMs, 0) || 0),
        lastAttemptAtMs: Math.max(0, toNumber(value.lastAttemptAtMs, 0) || 0),
        attemptCount: Math.max(0, toNumber(value.attemptCount, 0) || 0),
        nextRetryAtMs: toNumber(value.nextRetryAtMs, null),
        requiresRelink: value.requiresRelink === true,
        conflictingDealId: value.conflictingDealId ? String(value.conflictingDealId) : null,
        conflictingQuoteOwnerUid: value.conflictingQuoteOwnerUid
            ? String(value.conflictingQuoteOwnerUid)
            : null,
        conflictingQuoteId: value.conflictingQuoteId ? String(value.conflictingQuoteId) : null,
        diagnosticCode: String(value.diagnosticCode || '')
    };
}

export function buildQuoteSearchText({
    customerName = '',
    company = '',
    reference = '',
    customerReference = '',
    status = 'draft'
}: QuoteSearchSource = {}): string {
    return [customerName, company, reference, customerReference, normalizeQuoteStatus(status)]
        .map((value) => String(value || '').trim().toLowerCase())
        .filter(Boolean)
        .join(' ');
}

export function readAcceptance(raw: unknown): AcceptedRevision | undefined {
    const { revisionId, version } = toRecord(raw);
    if (typeof revisionId !== 'string' || !revisionId || revisionId.includes('/') || !Number.isInteger(version) || Number(version) < 1) return;
    return { revisionId, version: Number(version) };
}

export function lifecyclePatch(current: Partial<QuoteMetadata>, status: QuoteStatus, acceptance: AcceptedRevision | undefined, now: number) {
    const existing = current.acceptedRevision;
    if (status === 'won') {
        const selected = readAcceptance(acceptance);
        if (!selected || (existing && (existing.revisionId !== selected.revisionId || existing.version !== selected.version))) {
            throw new Error('Bekräfta den godkända offertversionen.');
        }
        return { acceptedRevision: selected };
    }
    if (existing && current.status !== status && ['sent', 'draft', 'lost'].includes(status)) {
        return { reviewAtMs: Math.max(now, (current.reviewAtMs || 0) + 1) };
    }
    return {};
}

export function normalizeQuoteMetadata(quoteId: string, raw: RawQuoteMetadataDoc | unknown = {}): QuoteMetadata {
    const safeRaw = toRecord<RawQuoteMetadataDoc>(raw);
    const fallbackState = toRecord(safeRaw.state);
    const fallbackCustomer = toRecord<RawPersistedCustomerInfo>(fallbackState.customerInfo);
    const quoteNumber = safeRaw.quoteNumber ? String(safeRaw.quoteNumber) : null;
    const quoteDateKey = safeRaw.quoteDateKey ? String(safeRaw.quoteDateKey) : null;
    const quoteSequence = normalizeQuoteSequence(safeRaw.quoteSequence);
    const customerName = String(safeRaw.customerName || fallbackCustomer.company || fallbackCustomer.name || 'Okand kund');
    const company = String(safeRaw.company || fallbackCustomer.company || '');
    const reference = String(safeRaw.reference || fallbackCustomer.reference || '-');
    const customerReference = String(safeRaw.customerReference || fallbackCustomer.customerReference || '');
    const totalSek = toNumber(safeRaw.totalSek, toNumber(toRecord<RawQuoteSummary>(safeRaw.summary).finalTotalSek, 0)) || 0;
    const timestampMs = toNumber(Date.parse(String(safeRaw.timestamp || '')), 0) || 0;
    const createdAtMs = toNumber(safeRaw.createdAtMs, timestampMs || Date.now()) || 0;
    const updatedAtMs = toNumber(safeRaw.updatedAtMs, timestampMs || createdAtMs) || createdAtMs;
    const latestVersion = Math.max(1, toNumber(safeRaw.latestVersion, safeRaw.state ? 1 : 0) || 0);
    const status = normalizeQuoteStatus(safeRaw.status);
    const latestRevisionId = String(safeRaw.latestRevisionId || '');
    const latestChangeNote = String(safeRaw.latestChangeNote || fallbackState.changeNote || '');
    const originType = String(safeRaw.originType || fallbackState.originType || 'internal') === 'retailer'
        ? 'retailer'
        : 'internal';
    const crmDealId = safeRaw.crmDealId ? String(safeRaw.crmDealId) : null;
    const crmSynchronizationIssue = normalizeCrmSynchronizationIssue(safeRaw.crmSynchronizationIssue);

    return {
        quoteId,
        ownerUid: safeRaw.ownerUid ? String(safeRaw.ownerUid) : undefined,
        quoteNumber,
        quoteDateKey,
        quoteSequence,
        customerName,
        company,
        reference,
        customerReference,
        status,
        acceptedRevision: readAcceptance(safeRaw.acceptedRevision),
        previousAccepted: Array.isArray(safeRaw.previousAccepted) ? safeRaw.previousAccepted.map(readAcceptance).filter(Boolean) : [],
        planningDismissed: safeRaw.planningDismissed === true,
        confirmedInternal: safeRaw.originType === 'internal' && !safeRaw.retailerName && fallbackState.originType !== 'retailer',
        reviewAtMs: Number(safeRaw.reviewAtMs) || 0,
        createdAtMs,
        updatedAtMs,
        savedBy: String(safeRaw.savedBy || ''),
        savedByUid: String(safeRaw.savedByUid || ''),
        latestVersion,
        latestRevisionId,
        latestChangeNote,
        originType,
        crmDealId,
        crmSynchronizationIssue,
        latestSaveIntentId: safeRaw.latestSaveIntentId ? String(safeRaw.latestSaveIntentId) : null,
        totalSek,
        retailerName: safeRaw.retailerName != null ? String(safeRaw.retailerName) : null,
        searchText: String(
            safeRaw.searchText ||
            buildQuoteSearchText({ customerName, company, reference, customerReference, status })
        ),
        state: safeRaw.state ?? null,
        summary: safeRaw.summary ?? null
    };
}

function buildRevisionData({
    quoteId,
    version,
    nowMs,
    user,
    state,
    summary,
    commercialSnapshot = null,
    changeNote = '',
    saveIntentId = null
}: QuoteRevisionSaveInput & { version: number; nowMs: number }): NormalizedRevisionRecord {
    const safeSummary = toRecord<RawQuoteSummary>(summary);

    return {
        quoteId,
        version,
        savedAtMs: nowMs,
        savedBy: String(user?.email || ''),
        savedByUid: String(user?.uid || ''),
        state: toStatePayload(state),
        summary: {
            finalTotalSek: toNumber(safeSummary.finalTotalSek, 0) || 0,
            grossTotalSek: toNumber(safeSummary.grossTotalSek, 0) || 0,
            totalDiscountSek: toNumber(safeSummary.totalDiscountSek, 0) || 0
        },
        commercialSnapshot: normalizeQuoteCommercialSnapshot(commercialSnapshot),
        changeNote: String(changeNote || ''),
        saveIntentId: saveIntentId ? String(saveIntentId) : null
    };
}

function buildQuoteMetadata({
    quoteId,
    ownerUid,
    customerInfo = {},
    summary = {},
    status = 'draft',
    nowMs,
    user,
    latestVersion,
    latestRevisionId,
    existing = {},
    retailerName = null,
    quoteNumber,
    quoteDateKey,
    quoteSequence,
    latestChangeNote = '',
    originType = 'internal',
    crmDealId,
    crmSynchronizationIssue,
    latestSaveIntentId
}: BuildQuoteMetadataInput & { latestChangeNote?: string; originType?: string }): QuoteMetadata {
    const safeCustomerInfo = toRecord<RawPersistedCustomerInfo>(customerInfo);
    const safeSummary = toRecord<RawQuoteSummary>(summary);
    const existingMetadata = toRecord<Partial<QuoteMetadata>>(existing);
    const normalizedStatus = normalizeQuoteStatus(existingMetadata.acceptedRevision || existingMetadata.status === 'won'
        ? existingMetadata.status
        : status === 'won' ? existingMetadata.status : status || existingMetadata.status);
    const company = String(safeCustomerInfo.company || existingMetadata.company || '');
    const customerName = String(company || safeCustomerInfo.name || existingMetadata.customerName || existingMetadata.company || 'Okand kund');
    const normalizedQuoteNumber = quoteNumber !== undefined
        ? (quoteNumber ? String(quoteNumber) : null)
        : (existingMetadata.quoteNumber ? String(existingMetadata.quoteNumber) : null);
    const normalizedQuoteDateKey = quoteDateKey !== undefined
        ? (quoteDateKey ? String(quoteDateKey) : null)
        : (existingMetadata.quoteDateKey ? String(existingMetadata.quoteDateKey) : null);
    const normalizedQuoteSequence = quoteSequence !== undefined
        ? normalizeQuoteSequence(quoteSequence)
        : normalizeQuoteSequence(existingMetadata.quoteSequence);
    const reference = String(safeCustomerInfo.reference || existingMetadata.reference || '-');
    const customerReference = String(safeCustomerInfo.customerReference || existingMetadata.customerReference || '');
    const normalizedCrmDealId = crmDealId !== undefined
        ? (crmDealId ? String(crmDealId) : null)
        : (existingMetadata.crmDealId ? String(existingMetadata.crmDealId) : null);

    return {
        quoteId,
        acceptedRevision: existingMetadata.acceptedRevision,
        ownerUid: String(existingMetadata.ownerUid || ownerUid),
        quoteNumber: normalizedQuoteNumber,
        quoteDateKey: normalizedQuoteDateKey,
        quoteSequence: normalizedQuoteSequence,
        customerName,
        company,
        reference,
        customerReference,
        status: normalizedStatus,
        createdAtMs: toNumber(existingMetadata.createdAtMs, nowMs) || nowMs,
        updatedAtMs: nowMs,
        savedBy: String(user?.email || existingMetadata.savedBy || ''),
        savedByUid: String(user?.uid || existingMetadata.savedByUid || ''),
        latestVersion: Math.max(1, toNumber(latestVersion, 1) || 1),
        latestRevisionId: String(latestRevisionId || existingMetadata.latestRevisionId || ''),
        latestChangeNote: String(latestChangeNote || existingMetadata.latestChangeNote || ''),
        originType: String(existingMetadata.originType || originType || 'internal') === 'retailer' ? 'retailer' : 'internal',
        crmDealId: normalizedCrmDealId,
        crmSynchronizationIssue: crmSynchronizationIssue !== undefined
            ? crmSynchronizationIssue
            : (existingMetadata.crmSynchronizationIssue || null),
        latestSaveIntentId: latestSaveIntentId !== undefined
            ? (latestSaveIntentId ? String(latestSaveIntentId) : null)
            : (existingMetadata.latestSaveIntentId || null),
        totalSek: toNumber(safeSummary.finalTotalSek, existingMetadata.totalSek || 0) || 0,
        retailerName: retailerName != null ? String(retailerName) : (existingMetadata.retailerName || null),
        searchText: buildQuoteSearchText({
            customerName,
            company,
            reference,
            customerReference,
            status: normalizedStatus
        })
    };
}

function buildRevisionWriteDoc(revision: NormalizedRevisionRecord): RawQuoteRevisionDoc {
    return {
        quoteId: revision.quoteId,
        version: revision.version,
        savedAtMs: revision.savedAtMs,
        savedBy: revision.savedBy,
        savedByUid: revision.savedByUid,
        state: revision.state,
        summary: revision.summary,
        commercialSnapshot: revision.commercialSnapshot,
        changeNote: revision.changeNote,
        saveIntentId: revision.saveIntentId || null
    };
}

function buildMetadataWriteDoc(metadata: QuoteMetadata): RawQuoteMetadataDoc {
    return {
        ownerUid: metadata.ownerUid || null,
        quoteNumber: metadata.quoteNumber,
        quoteDateKey: metadata.quoteDateKey,
        quoteSequence: metadata.quoteSequence,
        customerName: metadata.customerName,
        company: metadata.company,
        reference: metadata.reference,
        customerReference: metadata.customerReference,
        status: metadata.status,
        createdAtMs: metadata.createdAtMs,
        updatedAtMs: metadata.updatedAtMs,
        savedBy: metadata.savedBy,
        savedByUid: metadata.savedByUid,
        latestVersion: metadata.latestVersion,
        latestRevisionId: metadata.latestRevisionId,
        totalSek: metadata.totalSek,
        retailerName: metadata.retailerName,
        searchText: metadata.searchText,
        crmDealId: metadata.crmDealId || null,
        crmSynchronizationIssue: metadata.crmSynchronizationIssue || null,
        latestSaveIntentId: metadata.latestSaveIntentId || null,
        originType: metadata.originType || 'internal'
    };
}

function bindCrmIssueToRevision(
    issue: CrmSynchronizationIssue | null | undefined,
    revisionId: string,
    quoteVersion: number
): CrmSynchronizationIssue | null | undefined {
    if (issue == null) return issue;
    return { ...issue, revisionId, quoteVersion };
}

export function normalizeQuoteRevision(
    quoteId: string,
    revisionId: string,
    raw: RawQuoteRevisionDoc | unknown = {},
    fallback: Partial<QuoteMetadata> = {}
): QuoteRevision {
    const safeRaw = toRecord<RawQuoteRevisionDoc>(raw);
    const safeFallback = toRecord<Partial<QuoteMetadata>>(fallback);

    return {
        revisionId,
        quoteId,
        version: Math.max(1, toNumber(safeRaw.version, safeFallback.latestVersion || 1) || 1),
        savedAtMs: toNumber(safeRaw.savedAtMs, toNumber(safeRaw.createdAt, safeFallback.updatedAtMs || Date.now())) || Date.now(),
        savedBy: String(safeRaw.savedBy || safeFallback.savedBy || ''),
        savedByUid: String(safeRaw.savedByUid || safeFallback.savedByUid || ''),
        state: safeRaw.state ? toStatePayload(safeRaw.state) : toStatePayload(safeFallback.state),
        summary: safeRaw.summary ? toSummaryPayload(safeRaw.summary) : toSummaryPayload(safeFallback.summary || {
            finalTotalSek: safeFallback.totalSek || 0,
            grossTotalSek: 0,
            totalDiscountSek: 0
        }),
        commercialSnapshot: normalizeQuoteCommercialSnapshot(safeRaw.commercialSnapshot),
        changeNote: String(safeRaw.changeNote || ''),
        saveIntentId: safeRaw.saveIntentId ? String(safeRaw.saveIntentId) : null
    };
}

type QuoteFilterableRow = Pick<QuoteMetadata, 'status' | 'searchText' | 'customerName' | 'reference' | 'customerReference'> & Partial<Pick<QuoteMetadata, 'updatedAtMs' | 'originType' | 'company' | 'quoteNumber'>>;

export function applyQuoteFilters<T extends QuoteFilterableRow>(quotes: T[] = [], { status = '', search = '', dateFilter = '', originFilter = '' }: QuoteFilters = {}): T[] {
    const normalizedStatus = String(status || '').trim().toLowerCase();
    const normalizedSearch = String(search || '').trim().toLowerCase();
    const now = Date.now();
    const yearFormat = dateFilter === 'thisyear'
        ? new Intl.DateTimeFormat('sv-SE', { timeZone: QUOTE_NUMBER_TIME_ZONE, year: 'numeric' })
        : null;
    const currentYear = yearFormat?.format(now);

    return quotes.filter((quote) => {
        if (normalizedStatus && quote.status !== normalizedStatus) return false;
        
        if (dateFilter) {
            const updatedAt = quote.updatedAtMs || 0;
            const diffMs = now - updatedAt;
            const diffDays = diffMs / (1000 * 60 * 60 * 24);
            if (dateFilter === '7days' && diffDays > 7) return false;
            if (dateFilter === '30days' && diffDays > 30) return false;
            if (yearFormat && yearFormat.format(updatedAt) !== currentYear) return false;
        }

        if (originFilter && quote.originType !== originFilter) {
            return false;
        }

        if (!normalizedSearch) return true;
        const haystack = `${quote.searchText || ''} ${quote.company || ''} ${quote.quoteNumber || ''} ${quote.customerName || ''} ${quote.reference || ''} ${quote.customerReference || ''}`.toLowerCase();
        return haystack.includes(normalizedSearch);
    });
}

export function sortQuotes<T extends Pick<QuoteMetadata, 'updatedAtMs' | 'totalSek'>>(quotes: T[], sortBy?: string): T[] {
    const sorted = [...quotes];
    sorted.sort((a, b) => {
        if (sortBy === 'oldest') return (a.updatedAtMs || 0) - (b.updatedAtMs || 0);
        if (sortBy === 'highest-value') return (b.totalSek || 0) - (a.totalSek || 0);
        if (sortBy === 'lowest-value') return (a.totalSek || 0) - (b.totalSek || 0);
        // default to newest
        return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
    });
    return sorted;
}

export function createQuoteRepository(deps: QuoteRepositoryDeps = {} as QuoteRepositoryDeps): QuoteRepository {
    const {
        db,
        doc,
        getDoc,
        setDoc,
        updateDoc,
        deleteDoc,
        collection,
        collectionGroup,
        getDocs,
        query,
        orderBy,
        limit,
        writeBatch,
        runTransaction
    } = deps || {};

    if (!db || !doc || !getDoc || !setDoc || !collection || !getDocs || !query || !orderBy || !limit) {
        throw new Error('quoteRepository requires Firestore dependencies.');
    }

    const quoteDocRef = (userId: string, quoteId: string): FirestoreDocRef => doc(db, 'users', userId, 'quotes', quoteId);
    const revisionsCollectionRef = (userId: string, quoteId: string) =>
        collection(db, 'users', userId, 'quotes', quoteId, 'revisions');

    const saveRevisionFallback = async ({
        user,
        ownerUid,
        quoteId,
        state,
        summary,
        commercialSnapshot = null,
        customerInfo = {},
        status = 'draft',
        changeNote,
        retailerName = null,
        originType,
        crmDealId,
        crmSynchronizationIssue,
        saveIntentId
    }: RevisionSaveContext): Promise<{ metadata: QuoteMetadata; revision: QuoteRevision }> => {
        const quoteOwnerUid = String(ownerUid || user.uid);
        const quoteRef = quoteDocRef(quoteOwnerUid, quoteId);
        const nowMs = Date.now();
        const quoteSnap = await getDoc(quoteRef);
        const existing = quoteSnap.exists()
            ? normalizeQuoteMetadata(quoteId, quoteSnap.data())
            : undefined;
        if (!existing) throw new Error('Quote not found.');

        const version = Math.max(1, (toNumber(existing?.latestVersion, 0) || 0) + 1);
        const revisionId = buildSaveIntentRevisionId(saveIntentId)
            || `v${String(version).padStart(4, '0')}_${nowMs}`;
        const revisionRef = doc(db, 'users', quoteOwnerUid, 'quotes', quoteId, 'revisions', revisionId);
        if (saveIntentId) {
            const existingRevisionSnap = await getDoc(revisionRef);
            if (existingRevisionSnap.exists()) {
                return {
                    metadata: existing,
                    revision: normalizeQuoteRevision(
                        quoteId,
                        revisionId,
                        existingRevisionSnap.data() || {},
                        existing
                    )
                };
            }
        }
        const revisionData = buildRevisionData({
            quoteId,
            version,
            nowMs,
            user,
            state,
            summary,
            commercialSnapshot,
            changeNote,
            saveIntentId
        });
        const metadata = buildQuoteMetadata({
            quoteId,
            ownerUid: quoteOwnerUid,
            customerInfo,
            summary,
            status,
            nowMs,
            user,
            latestVersion: version,
            latestRevisionId: revisionId,
            existing,
            retailerName,
            latestChangeNote: changeNote,
            originType: originType || existing?.originType,
            crmDealId,
            crmSynchronizationIssue: bindCrmIssueToRevision(crmSynchronizationIssue, revisionId, version),
            latestSaveIntentId: saveIntentId
        });
        const revisionWriteDoc = buildRevisionWriteDoc(revisionData);
        const metadataWriteDoc = buildMetadataWriteDoc(metadata);

        await setDoc(revisionRef, revisionWriteDoc);
        await setDoc(quoteRef, metadataWriteDoc, { merge: true });

        return { metadata, revision: { revisionId, ...revisionData } };
    };

    async function saveQuoteRevision({
        user,
        ownerUid,
        quoteId,
        state,
        summary,
        commercialSnapshot = null,
        customerInfo = {},
        status = 'draft',
        changeNote = '',
        retailerName = null,
        originType,
        crmDealId,
        crmSynchronizationIssue,
        saveIntentId
    }: QuoteRevisionSaveInput): Promise<{ metadata: QuoteMetadata; revision: QuoteRevision }> {
        if (!user?.uid) throw new Error('Missing authenticated user.');
        if (!quoteId) throw new Error('quoteId is required.');

        const revisionInput: RevisionSaveContext = {
            user,
            ownerUid,
            quoteId,
            state,
            summary,
            commercialSnapshot,
            customerInfo,
            status,
            changeNote,
            retailerName,
            originType,
            crmDealId,
            crmSynchronizationIssue,
            saveIntentId
        };

        if (typeof runTransaction !== 'function') {
            return saveRevisionFallback(revisionInput);
        }

        const quoteOwnerUid = String(ownerUid || user.uid);
        const quoteRef = quoteDocRef(quoteOwnerUid, quoteId);

        return runTransaction<{ metadata: QuoteMetadata; revision: QuoteRevision }>(db, async (transaction) => {
            const nowMs = Date.now();
            const snap = await transaction.get(quoteRef);
            const existing = snap.exists()
                ? normalizeQuoteMetadata(quoteId, snap.data())
                : undefined;
            if (!existing) throw new Error('Quote not found.');

            const version = Math.max(1, (toNumber(existing?.latestVersion, 0) || 0) + 1);
            const revisionId = buildSaveIntentRevisionId(saveIntentId)
                || `v${String(version).padStart(4, '0')}_${nowMs}`;
            const revisionRef = doc(db, 'users', quoteOwnerUid, 'quotes', quoteId, 'revisions', revisionId);
            if (saveIntentId) {
                const existingRevisionSnap = await transaction.get(revisionRef);
                if (existingRevisionSnap.exists()) {
                    return {
                        metadata: existing,
                        revision: normalizeQuoteRevision(
                            quoteId,
                            revisionId,
                            existingRevisionSnap.data() || {},
                            existing
                        )
                    };
                }
            }

            const revisionData = buildRevisionData({
                quoteId,
                version,
                nowMs,
                user,
                state,
                summary,
                commercialSnapshot,
                changeNote,
                saveIntentId
            });
            const metadata = buildQuoteMetadata({
                quoteId,
                ownerUid: quoteOwnerUid,
                customerInfo,
                summary,
                status,
                nowMs,
                user,
                latestVersion: version,
                latestRevisionId: revisionId,
                existing,
                retailerName,
                latestChangeNote: changeNote,
                originType: originType || existing?.originType,
                crmDealId,
                crmSynchronizationIssue: bindCrmIssueToRevision(crmSynchronizationIssue, revisionId, version),
                latestSaveIntentId: saveIntentId
            });
            const revisionWriteDoc = buildRevisionWriteDoc(revisionData);
            const metadataWriteDoc = buildMetadataWriteDoc(metadata);

            transaction.set(revisionRef, revisionWriteDoc);
            transaction.set(quoteRef, metadataWriteDoc, { merge: true });

            return { metadata, revision: { revisionId, ...revisionData } };
        });
    }

    async function createQuote({
        user,
        ownerUid,
        state,
        summary,
        commercialSnapshot = null,
        customerInfo = {},
        status = 'draft',
        changeNote = 'Initial save',
        retailerName = null,
        originType,
        crmDealId,
        crmSynchronizationIssue,
        saveIntentId
    }: CreateQuoteInput): Promise<{ quoteId: string; metadata: QuoteMetadata; revision: QuoteRevision }> {
        if (!user?.uid) throw new Error('Missing authenticated user.');
        const quoteOwnerUid = String(ownerUid || user.uid);
        const quoteId = buildSaveIntentQuoteId(saveIntentId)
            || `quote_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const quoteRef = quoteDocRef(quoteOwnerUid, quoteId);
        const nowMs = Date.now();
        const dateKey = formatQuoteDateKey(nowMs);
        const counterRef = doc(db, QUOTE_COUNTER_COLLECTION, dateKey);

        const buildCreatePayload = (quoteSequence: number) => {
            const quoteNumber = buildQuoteNumber(dateKey, quoteSequence);
            const revisionId = buildSaveIntentRevisionId(saveIntentId) || `v0001_${nowMs}`;
            const revisionRef = doc(db, 'users', quoteOwnerUid, 'quotes', quoteId, 'revisions', revisionId);
            const revisionData = buildRevisionData({
                quoteId,
                version: 1,
                nowMs,
                user,
                state,
                summary,
                commercialSnapshot,
                changeNote,
                saveIntentId
            });
            const metadata = buildQuoteMetadata({
                quoteId,
                ownerUid: quoteOwnerUid,
                customerInfo,
                summary,
                status,
                nowMs,
                user,
                latestVersion: 1,
                latestRevisionId: revisionId,
                quoteNumber,
                quoteDateKey: dateKey,
                quoteSequence,
                retailerName,
                latestChangeNote: changeNote,
                originType,
                crmDealId,
                crmSynchronizationIssue: bindCrmIssueToRevision(crmSynchronizationIssue, revisionId, 1),
                latestSaveIntentId: saveIntentId
            });

            return {
                quoteNumber,
                revisionId,
                revisionRef,
                revisionData,
                metadata,
                metadataWriteDoc: buildMetadataWriteDoc(metadata),
                revisionWriteDoc: buildRevisionWriteDoc(revisionData)
            };
        };

        if (typeof runTransaction !== 'function') {
            const existingQuoteSnap = await getDoc(quoteRef);
            if (existingQuoteSnap.exists()) {
                const metadata = normalizeQuoteMetadata(quoteId, existingQuoteSnap.data() || {});
                if (!saveIntentId || metadata.latestSaveIntentId !== saveIntentId || !metadata.latestRevisionId) {
                    throw new Error('Quote save intent collision.');
                }
                const revisionRef = doc(
                    db,
                    'users',
                    quoteOwnerUid,
                    'quotes',
                    quoteId,
                    'revisions',
                    metadata.latestRevisionId
                );
                const revisionSnap = await getDoc(revisionRef);
                if (!revisionSnap.exists()) throw new Error('Quote save intent is missing its revision.');
                return {
                    quoteId,
                    metadata,
                    revision: normalizeQuoteRevision(
                        quoteId,
                        metadata.latestRevisionId,
                        revisionSnap.data() || {},
                        metadata
                    )
                };
            }
            const counterSnap = await getDoc(counterRef);
            const quoteSequence = getNextQuoteSequence(counterSnap.exists() ? counterSnap.data() : {});
            const payload = buildCreatePayload(quoteSequence);

            await setDoc(counterRef, {
                lastSequence: quoteSequence,
                updatedAtMs: nowMs
            }, { merge: true });
            await setDoc(payload.revisionRef, payload.revisionWriteDoc);
            await setDoc(quoteRef, payload.metadataWriteDoc, { merge: true });

            return {
                quoteId,
                metadata: payload.metadata,
                revision: { revisionId: payload.revisionId, ...payload.revisionData }
            };
        }

        return runTransaction<{ quoteId: string; metadata: QuoteMetadata; revision: QuoteRevision }>(db, async (transaction) => {
            const existingQuoteSnap = await transaction.get(quoteRef);
            if (existingQuoteSnap.exists()) {
                const metadata = normalizeQuoteMetadata(quoteId, existingQuoteSnap.data() || {});
                if (!saveIntentId || metadata.latestSaveIntentId !== saveIntentId || !metadata.latestRevisionId) {
                    throw new Error('Quote save intent collision.');
                }
                const revisionRef = doc(
                    db,
                    'users',
                    quoteOwnerUid,
                    'quotes',
                    quoteId,
                    'revisions',
                    metadata.latestRevisionId
                );
                const revisionSnap = await transaction.get(revisionRef);
                if (!revisionSnap.exists()) throw new Error('Quote save intent is missing its revision.');
                return {
                    quoteId,
                    metadata,
                    revision: normalizeQuoteRevision(
                        quoteId,
                        metadata.latestRevisionId,
                        revisionSnap.data() || {},
                        metadata
                    )
                };
            }
            const counterSnap = await transaction.get(counterRef);
            const quoteSequence = getNextQuoteSequence(counterSnap.exists() ? counterSnap.data() : {});
            const payload = buildCreatePayload(quoteSequence);

            transaction.set(counterRef, {
                lastSequence: quoteSequence,
                updatedAtMs: nowMs
            }, { merge: true });
            transaction.set(payload.revisionRef, payload.revisionWriteDoc);
            transaction.set(quoteRef, payload.metadataWriteDoc, { merge: true });

            return {
                quoteId,
                metadata: payload.metadata,
                revision: { revisionId: payload.revisionId, ...payload.revisionData }
            };
        });
    }

    async function getUserQuotes({ userId, status = '', search = '' }: GetUserQuotesInput): Promise<QuoteMetadata[]> {
        if (!userId) return [];
        const quotesRef = collection(db, 'users', userId, 'quotes');
        let snap;
        try {
            snap = await getDocs(query(quotesRef, orderBy('updatedAtMs', 'desc')));
        } catch {
            snap = await getDocs(query(quotesRef, orderBy('timestamp', 'desc')));
        }

        const mapped = snap.docs.map((docSnap) =>
            ({ ...normalizeQuoteMetadata(docSnap.id || '', docSnap.data() || {}), ownerUid: userId })
        );

        const filtered = applyQuoteFilters<QuoteMetadata>(mapped, { status, search });
        filtered.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        return filtered;
    }

    async function getAllUsersQuotes({ status = '', search = '' }: GetAllUsersQuotesInput = {}): Promise<Array<QuoteMetadata & { ownerUid: string }>> {
        if (typeof collectionGroup !== 'function') {
            throw new Error('collectionGroup is required for cross-user quote queries.');
        }
        const quotesGroup = collectionGroup(db, 'quotes');
        const snap = await getDocs(quotesGroup);

        const mapped = snap.docs.map((docSnap) => {
            const ownerUid = docSnap.ref?.parent?.parent?.id || 'unknown';
            const meta = normalizeQuoteMetadata(docSnap.id || '', docSnap.data() || {});
            return { ...meta, ownerUid };
        });

        const filtered = applyQuoteFilters<QuoteMetadata & { ownerUid: string }>(mapped, { status, search });
        filtered.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        return filtered;
    }

    async function getQuoteRevisions({ userId, quoteId, limit: limitRows = 5 }: GetQuoteRevisionsInput): Promise<QuoteRevision[]> {
        if (!userId || !quoteId) return [];
        const maxRows = Math.max(1, Math.min(100, toNumber(limitRows, 5) || 5));
        const revisionsRef = revisionsCollectionRef(userId, quoteId);
        let snap;

        try {
            snap = limitRows === 0 ? await getDocs(revisionsRef) : await getDocs(query(revisionsRef, orderBy('version', 'desc'), limit(maxRows)));
        } catch (error) {
            if (limitRows === 0) throw error;
            snap = await getDocs(query(revisionsRef, orderBy('savedAtMs', 'desc'), limit(maxRows)));
        }

        const rows = snap.docs.map((docSnap) =>
            normalizeQuoteRevision(quoteId, docSnap.id || '', docSnap.data() || {})
        );

        rows.sort((a, b) => b.version - a.version);
        return rows;
    }

    async function getQuoteLatestRevision({ userId, quoteId }: GetQuoteLatestRevisionInput): Promise<QuoteLatestRevisionResult | null> {
        if (!userId || !quoteId) return null;
        const quoteRef = quoteDocRef(userId, quoteId);
        const quoteSnap = await getDoc(quoteRef);
        if (!quoteSnap.exists()) return null;

        const metadata = {
            ...normalizeQuoteMetadata(quoteId, quoteSnap.data() || {}),
            ownerUid: userId
        };

        if (metadata.latestRevisionId) {
            const revisionRef = doc(
                db,
                'users',
                userId,
                'quotes',
                quoteId,
                'revisions',
                metadata.latestRevisionId
            );
            const revisionSnap = await getDoc(revisionRef);
            if (revisionSnap.exists()) {
                return {
                    metadata,
                    revision: normalizeQuoteRevision(
                        quoteId,
                        revisionSnap.id || metadata.latestRevisionId,
                        revisionSnap.data() || {},
                        metadata
                    )
                };
            }
        }

        const rows = await getQuoteRevisions({ userId, quoteId, limit: 1 });
        if (rows.length > 0) return { metadata, revision: rows[0] };

        if (metadata.state) {
            return {
                metadata,
                revision: {
                    revisionId: 'legacy',
                    quoteId,
                    version: metadata.latestVersion || 1,
                    savedAtMs: metadata.updatedAtMs || metadata.createdAtMs || Date.now(),
                    savedBy: metadata.savedBy || '',
                    savedByUid: metadata.savedByUid || '',
                    state: toStatePayload(metadata.state),
                    summary: toSummaryPayload(metadata.summary || {
                        finalTotalSek: metadata.totalSek || 0,
                        grossTotalSek: 0,
                        totalDiscountSek: 0
                    }),
                    commercialSnapshot: null,
                    changeNote: 'Legacy snapshot'
                }
            };
        }

        return { metadata, revision: null };
    }

    async function getQuoteRevisionByVersion({
        userId,
        quoteId,
        version
    }: GetQuoteRevisionByVersionInput): Promise<QuoteRevision | null> {
        if (!userId || !quoteId) return null;

        const revisionsRef = revisionsCollectionRef(userId, quoteId);
        let snap;

        try {
            snap = await getDocs(query(revisionsRef, orderBy('version', 'desc')));
        } catch {
            snap = await getDocs(query(revisionsRef, orderBy('savedAtMs', 'desc')));
        }

        const match = snap.docs.find((docSnap) => {
            const raw = toRecord<RawQuoteRevisionDoc>(docSnap.data() || {});
            return Math.max(1, toNumber(raw.version, 0) || 0) === Math.max(1, toNumber(version, 1) || 1);
        });

        if (!match) {
            return null;
        }

        return normalizeQuoteRevision(quoteId, match.id || '', match.data() || {});
    }

    async function updateQuoteStatus({ userId, quoteId, status, acceptance }: UpdateQuoteStatusInput): Promise<QuoteMetadata> {
        if (!userId || !quoteId) throw new Error('userId and quoteId are required.');
        const quoteRef = quoteDocRef(userId, quoteId);
        const patch = (raw: unknown) => {
            const existing = normalizeQuoteMetadata(quoteId, raw);
            const next = normalizeQuoteStatus(status);
            const updatedAtMs = Date.now();
            const updates = {
                ...lifecyclePatch(existing, next, acceptance, updatedAtMs),
                status: next,
                updatedAtMs,
                searchText: buildQuoteSearchText({ ...existing, status: next })
            };
            return { updates, metadata: { ...existing, ...updates } };
        };
        if (typeof runTransaction === 'function') {
            return runTransaction<QuoteMetadata>(db, async transaction => {
                const snap = await transaction.get(quoteRef);
                if (!snap.exists()) throw new Error('Quote not found.');
                const result = patch(snap.data());
                transaction.set(quoteRef, result.updates, { merge: true });
                return result.metadata;
            });
        }
        const snap = await getDoc(quoteRef);
        if (!snap.exists()) throw new Error('Quote not found.');
        const result = patch(snap.data());
        if (updateDoc) await updateDoc(quoteRef, result.updates);
        else await setDoc(quoteRef, result.updates, { merge: true });
        return result.metadata;
    }

    async function updateQuoteCrmSynchronizationIssue({
        ownerUid,
        quoteId,
        issue,
        expectedSaveIntentId
    }: UpdateQuoteCrmSynchronizationIssueInput): Promise<UpdateQuoteCrmSynchronizationIssueResult> {
        if (!ownerUid || !quoteId) throw new Error('ownerUid and quoteId are required.');
        const quoteRef = quoteDocRef(ownerUid, quoteId);

        const applyUpdate = async (
            reader: (ref: FirestoreDocRef) => Promise<{ exists(): boolean; data(): UnknownRecord | undefined }>,
            writer: (ref: FirestoreDocRef, payload: UnknownRecord, options?: { merge?: boolean }) => void | Promise<unknown>
        ): Promise<UpdateQuoteCrmSynchronizationIssueResult> => {
            const snap = await reader(quoteRef);
            if (!snap.exists()) throw new Error('Quote not found.');
            const existing = normalizeQuoteMetadata(quoteId, snap.data() || {});
            if (
                expectedSaveIntentId
                && existing.latestSaveIntentId
                && existing.latestSaveIntentId !== expectedSaveIntentId
            ) {
                return { applied: false, metadata: existing };
            }

            await writer(quoteRef, { crmSynchronizationIssue: issue || null }, { merge: true });
            return {
                applied: true,
                metadata: {
                    ...existing,
                    crmSynchronizationIssue: issue || null
                }
            };
        };

        if (typeof runTransaction === 'function') {
            return runTransaction(db, (transaction) => applyUpdate(
                (ref) => transaction.get(ref),
                (ref, payload, options) => transaction.set(ref, payload, options)
            ));
        }

        return applyUpdate(
            (ref) => getDoc(ref),
            (ref, payload, options) => setDoc(ref, payload, options)
        );
    }

    async function deleteQuote({ userId, quoteId }: { userId: string; quoteId: string }): Promise<void> {
        if (!userId || !quoteId) throw new Error('userId and quoteId are required.');
        const quoteRef = quoteDocRef(userId, quoteId);
        const revisionsRef = revisionsCollectionRef(userId, quoteId);
        const quote = await getDoc(quoteRef);
        if (quote.exists() && toRecord(quote.data()).acceptedRevision) throw new Error('Arkivera den godkända offerten i stället.');
        const revisionsSnap = await getDocs(revisionsRef);

        if (typeof writeBatch === 'function') {
            const batch = writeBatch(db);
            revisionsSnap.forEach?.((docSnap) => {
                if (docSnap.ref) {
                    batch.delete(docSnap.ref);
                }
            });
            batch.delete(quoteRef);
            await batch.commit();
            return;
        }

        if (typeof deleteDoc === 'function') {
            for (const docSnap of revisionsSnap.docs) {
                if (docSnap.ref) {
                    await deleteDoc(docSnap.ref);
                }
            }
            await deleteDoc(quoteRef);
            return;
        }

        await setDoc(quoteRef, { deletedAtMs: Date.now() }, { merge: true });
    }

    return {
        createQuote,
        saveQuoteRevision,
        getUserQuotes,
        getQuoteLatestRevision,
        getQuoteRevisionByVersion,
        getQuoteRevisions,
        updateQuoteCrmSynchronizationIssue,
        deleteQuote,
        updateQuoteStatus,
        getAllUsersQuotes
    };
}
