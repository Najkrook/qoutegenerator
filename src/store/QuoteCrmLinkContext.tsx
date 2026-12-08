import React, { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { useLocation } from 'react-router-dom';
import { getQuoteRouteStepFromPath, readQuoteRouteContext } from '../navigation/routes';
import type { QuoteCrmLinkMetadata } from '../services/quoteRepositoryClient';
import type { QuoteReference } from '../types/contracts';
import { useAuth } from './AuthContext';
import { useQuote } from './QuoteContext';

type LinkStatus = 'pending-save' | 'pending-sync' | 'linked' | 'needs-repair' | 'checking' | 'unavailable';

interface QuoteCrmLink {
    dealId: string;
    status: LinkStatus;
    quote: QuoteReference | null;
    requiresRelink?: boolean;
}

interface LinkSnapshot extends QuoteReference {
    metadata: QuoteCrmLinkMetadata | null;
}

const QuoteCrmLinkContext = createContext<QuoteCrmLink | null>(null);

export function useQuoteCrmLink(): QuoteCrmLink | null {
    return useContext(QuoteCrmLinkContext);
}

export function QuoteCrmLinkProvider({ children }: PropsWithChildren) {
    const { user, canViewEverything } = useAuth();
    const { state, detachedFromSourceQuote } = useQuote();
    const location = useLocation();
    const routeStep = getQuoteRouteStepFromPath(location.pathname);
    const params = new URLSearchParams(location.search);
    const routeContext = readQuoteRouteContext(params);
    const startingFromDeal = routeStep === 'product-lines' && params.get('start') === '1';
    const actorUid = user?.uid || null;
    const showCrmLink = canViewEverything && actorUid && routeStep && !startingFromDeal && !detachedFromSourceQuote;
    const quoteId = showCrmLink ? state.activeQuoteId : null;
    const ownerUid = showCrmLink ? routeContext.quoteOwnerUid || actorUid : null;
    const requestedDealId = showCrmLink ? routeContext.crmDealId : null;
    const [snapshot, setSnapshot] = useState<LinkSnapshot | null>(null);

    useEffect(() => {
        if (!ownerUid || !quoteId) return;
        setSnapshot(null);
        let cancelled = false;
        const quote = { ownerUid, quoteId };
        const receive = (metadata: QuoteCrmLinkMetadata | null) => {
            if (!cancelled) setSnapshot({ ...quote, metadata });
        };
        const receiveError = (error: unknown) => {
            if (cancelled) return;
            console.error('Failed to read the quote CRM link:', error);
            receive(null);
        };
        let unsubscribe: (() => void) | undefined;
        void import('../services/quoteRepositoryClient').then(({ subscribeQuoteCrmLink }) => {
            if (!cancelled) unsubscribe = subscribeQuoteCrmLink(quote, receive, receiveError);
        }).catch(receiveError);
        return () => {
            cancelled = true;
            unsubscribe?.();
        };
    }, [ownerUid, quoteId]);

    const quote = ownerUid && quoteId ? { ownerUid, quoteId } : null;
    const currentSnapshot = snapshot && snapshot.ownerUid === ownerUid && snapshot.quoteId === quoteId ? snapshot : null;
    const metadata = currentSnapshot?.metadata;
    const issue = metadata?.crmSynchronizationIssue;
    const dealId = issue?.dealId || metadata?.crmDealId || requestedDealId;
    let link: QuoteCrmLink | null = null;
    if (dealId) {
        if (issue) {
            link = {
                dealId,
                quote,
                status: issue.code === 'pending' ? 'pending-sync' : 'needs-repair',
                requiresRelink: issue.requiresRelink
            };
        } else if (metadata?.crmDealId) {
            link = { dealId, quote, status: 'linked' };
        } else if (!quote || metadata) {
            link = { dealId, quote, status: 'pending-save' };
        } else {
            link = { dealId, quote, status: currentSnapshot ? 'unavailable' : 'checking' };
        }
    }

    return <QuoteCrmLinkContext.Provider value={link}>{children}</QuoteCrmLinkContext.Provider>;
}
