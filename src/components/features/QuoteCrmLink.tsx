import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { getCrmDealPath } from '../../navigation/routes';
import { confirmAction, notifyError, notifyInfo, notifySuccess } from '../../services/notificationService';
import { useAuth } from '../../store/AuthContext';
import { useQuoteCrmLink } from '../../store/QuoteCrmLinkContext';
import type { QuoteReference } from '../../types/contracts';
import { Button } from '../ui/Button';
import { StatusChip } from '../ui/StatusChip';

const STATUS_LABELS = {
    'pending-save': { label: 'Kopplas till CRM när du sparar', tone: 'neutral' },
    'pending-sync': { label: 'CRM-länk väntar på synkronisering', tone: 'neutral' },
    linked: { label: 'Kopplad till CRM', tone: 'success' },
    'needs-repair': { label: 'CRM-länken behöver repareras', tone: 'warning' },
    checking: { label: 'Kontrollerar CRM-länken', tone: 'neutral' },
    unavailable: { label: 'CRM-länken kunde inte kontrolleras', tone: 'warning' }
} as const;

export function QuoteCrmLinkIndicator() {
    const link = useQuoteCrmLink();
    const status = link ? STATUS_LABELS[link.status] : null;

    return (
        <span aria-live="polite" className={status ? 'inline-flex' : 'sr-only'}>
            {status ? <StatusChip tone={status.tone}>{status.label}</StatusChip> : null}
        </span>
    );
}

function RepairQuoteCrmLinkButton({
    quote,
    requiresRelink,
    disabled,
    onRepairingChange
}: {
    quote: QuoteReference;
    requiresRelink: boolean;
    disabled: boolean;
    onRepairingChange: (repairing: boolean) => void;
}) {
    const { user, canViewEverything } = useAuth();
    const [repairing, setRepairing] = useState(false);

    const repair = async () => {
        if (!user?.uid || !canViewEverything || repairing || disabled) return;
        setRepairing(true);
        onRepairingChange(true);
        try {
            if (requiresRelink && !await confirmAction({
                title: 'Koppla om CRM-länken?',
                message: 'Affären eller offerten är redan kopplad. En omkoppling lossar den tidigare länken och kopplar den här offerten i stället.',
                confirmText: 'Koppla om',
                cancelText: 'Avbryt',
                tone: 'danger'
            })) return;

            const { quoteSave } = await import('../../services/quoteSaveService');
            const outcome = await quoteSave.repairCrm({
                actor: user,
                quote,
                canManageAllQuotes: true,
                ...(requiresRelink ? { relink: true } : {})
            });
            if (outcome.status === 'repaired' || outcome.status === 'no-repair-needed') {
                notifySuccess('CRM-länken är reparerad.');
            } else if (outcome.status === 'needs-relink') {
                notifyInfo('Välj Koppla om CRM-länken för att byta den befintliga kopplingen.');
            } else if (outcome.status === 'repair-pending') {
                notifyInfo('CRM-länken väntar på synkronisering.');
            } else {
                notifyError('Kunde inte reparera CRM-länken.');
            }
        } catch (error) {
            console.error('Failed to repair CRM link:', error);
            notifyError('Kunde inte reparera CRM-länken.');
        } finally {
            setRepairing(false);
            onRepairingChange(false);
        }
    };

    return (
        <Button size="sm" disabled={disabled || repairing} onClick={() => void repair()}>
            {repairing ? 'Reparerar CRM-länken…' : requiresRelink ? 'Koppla om CRM-länken' : 'Försök reparera CRM-länken igen'}
        </Button>
    );
}

export function QuoteCrmLinkActions({ saving, onRepairingChange }: {
    saving: boolean;
    onRepairingChange: (repairing: boolean) => void;
}) {
    const link = useQuoteCrmLink();
    if (!link?.quote) return null;

    return (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3">
            <Link
                to={getCrmDealPath(link.dealId)}
                className="inline-flex min-h-9 items-center rounded-control border border-control-border bg-surface-raised px-3 py-2 text-xs font-semibold text-text transition-colors hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
                Tillbaka till affären
            </Link>
            {link.status === 'needs-repair' || link.status === 'pending-sync' ? (
                <RepairQuoteCrmLinkButton
                    key={link.quote.ownerUid + '/' + link.quote.quoteId}
                    quote={link.quote}
                    requiresRelink={Boolean(link.requiresRelink)}
                    disabled={saving}
                    onRepairingChange={onRepairingChange}
                />
            ) : null}
        </div>
    );
}
