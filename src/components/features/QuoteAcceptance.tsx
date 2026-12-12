import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../store/AuthContext';
import { notifyAction } from '../../services/notificationService';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { buildPlannerQuotePath } from '../../navigation/routes';
import type { AcceptedRevision, QuoteReference, QuoteRevision } from '../../types/contracts';

interface Props extends QuoteReference {
    onClose: () => void;
    onConfirm: (choice: AcceptedRevision, showPlannerAction?: () => void) => void;
    correcting?: boolean;
    historical?: boolean;
}

export function PlannerLink({ quoteId, ownerUid }: QuoteReference) {
    return <Link className="mt-2 inline-flex text-sm font-semibold text-action underline underline-offset-4"
        to={buildPlannerQuotePath({ ownerUid, quoteId })}>Visa i planeringen</Link>;
}

export function QuoteAcceptance({ ownerUid, quoteId, onConfirm, onClose, correcting, historical }: Props) {
    const navigate = useNavigate();
    const { canViewEverything } = useAuth();
    const [label, setLabel] = useState('');
    const [internal, setInternal] = useState(false);
    const showPlannerAction = canViewEverything && internal && !historical && !correcting ? () => {
        notifyAction({
            message: 'Offerten är vunnen. ' + label,
            actionLabel: 'Öppna i planeringen',
            onAction: () => { navigate(buildPlannerQuotePath({ ownerUid, quoteId })); }
        });
    } : undefined;
    const [revisions, setRevisions] = useState<QuoteRevision[]>([]);
    const [accepted, setAccepted] = useState<AcceptedRevision>();
    const [selected, setSelected] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        let active = true;
        const load = async () => {
            const { quoteRepository } = await import('../../services/quoteRepositoryClient');
            const input = { userId: ownerUid, quoteId };
            const [latest, rows] = await Promise.all([
                quoteRepository.getQuoteLatestRevision(input),
                quoteRepository.getQuoteRevisions({ ...input, limit: 0 })
            ]);
            if (!active) return;
            if (!latest || !rows.length) throw new Error();
            const { metadata } = latest;
            setLabel([metadata.quoteNumber, metadata.company || metadata.customerName, metadata.reference].filter(Boolean).join(' · '));
            setInternal(metadata.confirmedInternal === true);
            setAccepted(metadata.acceptedRevision);
            setRevisions(rows);
            setSelected(metadata.acceptedRevision?.revisionId || (historical ? '' : rows[0].revisionId));
        };
        void load().catch(() => {
            if (active) setError('Kunde inte läsa sparade versioner. Kontrollera offerten i historiken.');
        });
        return () => { active = false; };
    }, [quoteId, ownerUid, historical]);

    const current = revisions.find(r => r.revisionId === selected);
    const locked = Boolean(accepted && !correcting);
    const describe = (r: QuoteRevision) => [
        'v' + r.version, new Date(r.savedAtMs).toLocaleDateString('sv-SE'),
        Number(r.summary?.finalTotalSek || 0).toLocaleString('sv-SE') + ' kr', r.changeNote
    ].filter(Boolean).join(' · ');
    const previous = revisions.find(r => r.revisionId === accepted?.revisionId);
    return <Modal title={correcting ? 'Ändra godkänd version' : historical ? 'Bekräfta godkänd version' : 'Markera som vunnen'}
        description={label} onClose={onClose} maxWidthClassName="max-w-lg"
        footer={<div className="flex flex-wrap justify-end gap-3">
            <Button onClick={onClose}>Avbryt</Button>
            <Button variant="primary" disabled={!current || (correcting && selected === accepted?.revisionId)}
                onClick={() => current && onConfirm({ revisionId: current.revisionId, version: current.version }, showPlannerAction)}>
                {correcting ? 'Bekräfta ändring' : 'Bekräfta version'}
            </Button>
        </div>}>
        <div className="space-y-3 p-5 text-sm text-text">
            {error ? <p role="alert">{error}</p> : !revisions.length ? <p role="status">Läser versioner…</p> : <>
                {correcting && previous && <p>Nuvarande version · {describe(previous)}</p>}
                <label className="block font-semibold">Godkänd offertversion
                    <select className="mt-2 w-full rounded-control border border-border bg-input p-3 font-normal" value={selected}
                        onChange={event => setSelected(event.target.value)} disabled={locked}>
                        <option value="" disabled>Välj version</option>
                        {revisions.map(row => <option key={row.revisionId} value={row.revisionId}>{describe(row)}</option>)}
                    </select>
                </label>
                <p className="text-text-muted">{correcting
                    ? 'Projektets offert och PDF uppdateras. Tidigare versioner och planeringen finns kvar.'
                    : locked ? 'Offerten har redan en godkänd version. En administratör kan ändra den i historiken.'
                    : 'Välj den version kunden godkände. När du bekräftar kan offerten arkiveras men inte raderas.'}</p>
            </>}
        </div>
    </Modal>;
}
