import {
    db,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    collection,
    collectionGroup,
    getDocs,
    onSnapshot,
    query,
    orderBy,
    limit,
    writeBatch,
    runTransaction
} from './firebase';
import { createQuoteRepository, normalizeCrmSynchronizationIssue } from './quoteRepository';
import type { CrmSynchronizationIssue, QuoteReference } from '../types/contracts';

export const quoteRepository = createQuoteRepository({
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
});

export interface QuoteCrmLinkMetadata {
    crmDealId: string | null;
    crmSynchronizationIssue: CrmSynchronizationIssue | null;
}

export function subscribeQuoteCrmLink(
    { ownerUid, quoteId }: QuoteReference,
    onChange: (metadata: QuoteCrmLinkMetadata | null) => void,
    onError: (error: Error) => void
): () => void {
    return onSnapshot(doc(db, 'users', ownerUid, 'quotes', quoteId), { includeMetadataChanges: true }, (snapshot) => {
        if (snapshot.metadata?.hasPendingWrites) return;
        const data = snapshot.data();
        onChange(data ? {
            crmDealId: typeof data.crmDealId === 'string' ? data.crmDealId.trim() || null : null,
            crmSynchronizationIssue: normalizeCrmSynchronizationIssue(data.crmSynchronizationIssue)
        } : null);
    }, onError);
}
