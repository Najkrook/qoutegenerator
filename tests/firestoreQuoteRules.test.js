import fs from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import {
    assertFails,
    assertSucceeds,
    initializeTestEnvironment
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

const projectId = 'quote-generator-quote-rules-test';
const describeQuoteRules = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
let testEnv;

function quoteMetadata(overrides = {}) {
    return {
        ownerUid: 'owner-uid',
        originType: 'internal',
        crmDealId: null,
        latestSaveIntentId: 'intent-1',
        crmSynchronizationIssue: null,
        ...overrides
    };
}

function revision(overrides = {}) {
    return {
        quoteId: 'quote-1',
        version: 1,
        savedAtMs: 1,
        savedBy: 'owner@example.com',
        savedByUid: 'owner-uid',
        state: { customerInfo: { name: 'Testkund' } },
        summary: { finalTotalSek: 1000, grossTotalSek: 1000, totalDiscountSek: 0 },
        changeNote: '',
        saveIntentId: 'intent-1',
        ...overrides
    };
}

function commercialSnapshot(overrides = {}) {
    return {
        schemaVersion: 1,
        presentation: {
            exportLanguage: 'sv',
            pdfThemeId: 'brixx',
            allowedPdfThemeIds: ['brixx']
        },
        effectiveQuoteDate: '2026-05-21',
        productRows: [{
            model: 'BaHaMa Jumbrella',
            size: '3x3',
            unitPrice: 1000,
            qty: 1,
            gross: 1000,
            discountPct: 0,
            discountSek: 0,
            net: 1000,
            isAddon: false,
            isCustom: false,
            priceUponRequest: false,
            line: 'BaHaMa'
        }],
        productTotals: {
            includesVat: true,
            grossTotalSek: 1000,
            totalDiscountSek: 0,
            finalTotalSek: 1000,
            globalDiscountAmt: 0,
            globalDiscountPct: 0,
            vatBasisSek: 1000,
            vatAmountSek: 250,
            totalWithVatSek: 1250
        },
        contractingWork: null,
        visibility: { contractingWork: 'absent', discountReferences: 'visible' },
        ...overrides
    };
}

function crmIssue(overrides = {}) {
    return {
        code: 'unavailable',
        dealId: 'deal-1',
        saveIntentId: 'intent-1',
        revisionId: 'intent_intent-1',
        quoteVersion: 1,
        firstFailedAtMs: 1,
        lastAttemptAtMs: 1,
        attemptCount: 1,
        nextRetryAtMs: 1501,
        requiresRelink: false,
        conflictingDealId: null,
        conflictingQuoteOwnerUid: null,
        conflictingQuoteId: null,
        diagnosticCode: 'unavailable',
        ...overrides
    };
}

describeQuoteRules('Quote Save Firestore rules', () => {
    beforeAll(async () => {
        testEnv = await initializeTestEnvironment({
            projectId,
            firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') }
        });
        await testEnv.clearFirestore();
        await testEnv.withSecurityRulesDisabled(async (context) => {
            const db = context.firestore();
            await Promise.all([
                setDoc(doc(db, 'user_roles', 'admin-uid'), { role: 'admin' }),
                setDoc(doc(db, 'user_roles', 'owner-uid'), { role: 'quote_only' })
            ]);
        });
    });

    it('keeps old projects readable and limits board changes to admins and valid assignments', async () => {
        const path = 'planner_projects/board';
        const ref = doc(testEnv.authenticatedContext('admin-uid').firestore(), path);
        const other = doc(testEnv.authenticatedContext('owner-uid').firestore(), path);
        await assertSucceeds(setDoc(ref, { week: '', done: false, title: 'Leverans' }));
        await assertFails(updateDoc(other, { projectType: 'Service' }));
        await assertFails(updateDoc(ref, { booking: 'confirmed' }));
        await assertSucceeds(updateDoc(ref, {
            week: '2027-W01', status: 'scheduled', booking: 'confirmed', date: '2027-01-05',
            projectType: 'Leverans', assignees: ['erik@brixx.se'], responsible: 'erik@brixx.se',
            checklist: [{ text: 'Packat', done: true }], city: 'Lund', product: 'Glas', ranks: { week: 0.5 }
        }));
        for (const patch of [{ responsible: 'johan@brixx.se' }, { booking: 'bad' }, { date: 'invalid' },
            { ranks: { week: 'x' } }, { checklist: {} }, { projectType: 'bad' }, { sourceQuote: { quoteId: 'other' } }]) {
            await assertFails(updateDoc(ref, patch));
        }
        await assertSucceeds(deleteDoc(ref));
    });

    afterAll(async () => {
        await testEnv?.cleanup();
    });

    it('revokes access to existing quotes and revisions after reassignment to sketch only', async () => {
        const uid = 'reassigned';
        const owner = testEnv.authenticatedContext(uid).firestore();
        const admin = testEnv.authenticatedContext('admin-uid').firestore();
        const role = doc(admin, 'user_roles', uid);
        const path = 'users/reassigned/quotes/quote-1';
        const ref = doc(owner, path);
        const saved = doc(ref, 'revisions', 'v1');
        await setDoc(role, { role: 'quote_only' });
        await setDoc(ref, quoteMetadata({ ownerUid: uid, status: 'sent' }));
        await setDoc(saved, revision({ savedByUid: uid, saveIntentId: null }));
        await updateDoc(ref, { status: 'won', acceptedRevision: { revisionId: 'v1', version: 1 } });
        await updateDoc(ref, { status: 'lost', reviewAtMs: 1 });
        await setDoc(role, { role: 'sketch_only' });
        await assertFails(updateDoc(ref, { status: 'won' }));
        await assertFails(updateDoc(ref, { status: 'archived' }));
        await assertFails(getDoc(ref));
        await assertFails(getDoc(saved));
        await assertFails(setDoc(doc(ref, 'revisions', 'v2'), revision({ version: 2, savedByUid: uid, saveIntentId: null })));
        await assertSucceeds(updateDoc(doc(admin, path), { status: 'won' }));
    });

    it('pins real owner revisions, protects all versions and reserves corrections and planning for admins', async () => {
        const owner = testEnv.authenticatedContext('owner-uid').firestore();
        const admin = testEnv.authenticatedContext('admin-uid').firestore();
        const path = 'users/owner-uid/quotes/accepted';
        const ref = doc(owner, path);
        const first = { revisionId: 'v1', version: 1 };
        const second = { revisionId: 'v2', version: 2 };
        await setDoc(ref, quoteMetadata({ status: 'sent' }));
        for (const choice of [first, second]) {
            await setDoc(doc(owner, path, 'revisions', choice.revisionId), revision({ quoteId: 'accepted', version: choice.version, saveIntentId: null }));
        }
        await assertFails(updateDoc(ref, { status: 'won' }));
        await assertFails(updateDoc(ref, { status: 'won', acceptedRevision: { ...second, version: 1 } }));
        await assertFails(updateDoc(ref, { status: 'won', acceptedRevision: { ...second, revisionId: 'absent' } }));
        await assertSucceeds(updateDoc(ref, { status: 'won', acceptedRevision: first }));
        await assertFails(updateDoc(ref, { acceptedRevision: second, previousAccepted: [first] }));
        await assertFails(updateDoc(ref, { planningDismissed: true }));
        await assertFails(updateDoc(ref, { acceptedRevision: null, status: 'sent' }));
        await assertFails(updateDoc(ref, { latestVersion: 3, status: 'sent', reviewAtMs: 42 }));
        await assertSucceeds(updateDoc(doc(admin, path), { acceptedRevision: second, previousAccepted: [first] }));
        const project = { sourceQuote: { ownerUid: 'owner-uid', quoteId: 'accepted' }, status: 'unscheduled', done: false, week: '' };
        const projectPath = 'planner_projects/quote_9_owner-uid_accepted';
        await assertFails(setDoc(doc(owner, projectPath), project));
        await assertFails(setDoc(doc(admin, 'planner_projects/wrong'), project));
        await assertSucceeds(setDoc(doc(admin, projectPath), project));
        await assertFails(updateDoc(doc(admin, projectPath), { status: 'invoice' }));
        await assertSucceeds(updateDoc(doc(admin, projectPath), { status: 'invoice', done: true }));
        await assertFails(updateDoc(doc(admin, projectPath), { status: 'invoiced', done: false }));
        await assertSucceeds(updateDoc(doc(admin, projectPath), { status: 'invoiced', done: true }));
        await assertSucceeds(updateDoc(doc(admin, projectPath), { status: 'active', done: false }));
        await assertFails(deleteDoc(doc(admin, projectPath)));
        await assertSucceeds(updateDoc(ref, { status: 'lost', reviewAtMs: 100 }));
        await assertSucceeds(updateDoc(ref, { status: 'archived' }));
        for (const db of [owner, admin]) {
            await assertFails(deleteDoc(doc(db, path)));
            await assertFails(deleteDoc(doc(db, path, 'revisions', 'v1')));
            await assertFails(deleteDoc(doc(db, path, 'revisions', 'v2')));
        }
    });

    it('allows owner creation only when path owner and additive metadata agree', async () => {
        const db = testEnv.authenticatedContext('owner-uid').firestore();
        await assertSucceeds(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1'),
            quoteMetadata()
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-bad-owner'),
            quoteMetadata({ ownerUid: 'someone-else' })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-bad-origin'),
            quoteMetadata({ originType: 'unknown-origin' })
        ));
    });

    it('keeps Quote Owner and Quote Origin stable', async () => {
        const db = testEnv.authenticatedContext('admin-uid').firestore();
        const quoteRef = doc(db, 'users', 'owner-uid', 'quotes', 'quote-1');
        await assertFails(updateDoc(quoteRef, { ownerUid: 'admin-uid' }));
        await assertFails(updateDoc(quoteRef, { originType: 'retailer' }));
    });

    it('accepts contractor service revisions and rejects unsupported provider IDs and name types', async () => {
        const db = testEnv.authenticatedContext('owner-uid').firestore();
        const revisionsPath = 'users/owner-uid/quotes/quote-1/revisions';
        const service = { id: 'stabil-marksruv', workPackage: 'Marksruv', scope: '', unit: 'st', quantity: 2 };
        const work = {
            enabled: true, provider: 'stabil-entreprenad', projectName: '',
            rows: [{ ...service, unitPriceExVatSek: 1500, priceExVatSek: 3000 }],
            margin: { enabled: true, percent: 15 }, ata: { enabled: false, percent: 15 }
        };
        const snapshotWork = {
            projectName: '', providerName: 'Stabil Entreprenad',
            rows: [{ ...service, priceExVatSek: 3450 }],
            baseTotalSek: 3450, ataEnabled: false, ataPercent: 15,
            allowanceSek: 0, lowerIndicativeSek: 3450, upperIndicativeSek: 3450
        };
        const serviceRevision = (intent, contractingWork, commercialWork) => revision({
            saveIntentId: intent,
            state: { contractingWork },
            commercialSnapshot: commercialSnapshot({
                contractingWork: commercialWork,
                visibility: { contractingWork: 'visible', discountReferences: 'visible' }
            })
        });

        await assertSucceeds(setDoc(doc(db, revisionsPath, 'intent_services'), serviceRevision('services', work, snapshotWork)));
        await assertFails(setDoc(doc(db, revisionsPath, 'intent_bad-provider'),
            serviceRevision('bad-provider', { ...work, provider: 'unknown' }, snapshotWork)));
        await assertFails(setDoc(doc(db, revisionsPath, 'intent_bad-provider-name'),
            serviceRevision('bad-provider-name', work, { ...snapshotWork, providerName: 10 })));
    });

    it('accepts a valid durable CRM issue and rejects malformed issue metadata', async () => {
        const db = testEnv.authenticatedContext('admin-uid').firestore();
        const quoteRef = doc(db, 'users', 'owner-uid', 'quotes', 'quote-1');
        await assertSucceeds(updateDoc(quoteRef, {
            crmSynchronizationIssue: crmIssue({
                code: 'pending',
                firstFailedAtMs: 0,
                lastAttemptAtMs: 0,
                attemptCount: 0,
                nextRetryAtMs: null,
                diagnosticCode: 'pending'
            })
        }));
        await assertSucceeds(updateDoc(quoteRef, { crmSynchronizationIssue: crmIssue() }));
        await assertFails(updateDoc(quoteRef, {
            crmSynchronizationIssue: crmIssue({ attemptCount: 'one' })
        }));
    });

    it.each([true, false])('allows the sustainability setting on a saved revision (%s)', async (includeSustainabilityBlock) => {
        const db = testEnv.authenticatedContext('owner-uid').firestore();
        await assertSucceeds(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', `intent_sustainability-${includeSustainabilityBlock}`),
            revision({ state: { includeSustainabilityBlock }, saveIntentId: `sustainability-${includeSustainabilityBlock}` })
        ));
    });

    it('rejects a non-boolean sustainability setting', async () => {
        const db = testEnv.authenticatedContext('owner-uid').firestore();
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_sustainability-invalid'),
            revision({ state: { includeSustainabilityBlock: 'false' }, saveIntentId: 'sustainability-invalid' })
        ));
    });

    it('allows one immutable Save Intent revision and rejects revision state routing data', async () => {
        const db = testEnv.authenticatedContext('owner-uid').firestore();
        const revisionRef = doc(
            db,
            'users',
            'owner-uid',
            'quotes',
            'quote-1',
            'revisions',
            'intent_intent-1'
        );
        await assertSucceeds(setDoc(revisionRef, revision()));
        await assertFails(updateDoc(revisionRef, { changeNote: 'mutated' }));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_bad'),
            revision({ state: { crmDealId: 'deal-1' }, saveIntentId: 'bad' })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_private'),
            revision({ state: { internalMargins: { BaHaMa: 55 } }, saveIntentId: 'private' })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_nested'),
            revision({
                state: { customerInfo: { name: 'Testkund', internalMargins: { BaHaMa: 55 } } },
                saveIntentId: 'nested'
            })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_envelope'),
            revision({ crmRouting: { dealId: 'deal-1' }, saveIntentId: 'envelope' })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_contracting'),
            revision({
                state: { contractingWork: { internalMargins: { BaHaMa: 55 } } },
                saveIntentId: 'contracting'
            })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_other'),
            revision({ saveIntentId: 'same-intent' })
        ));
    });

    it('accepts the versioned commercial snapshot envelope and rejects unknown fixed nested fields', async () => {
        const db = testEnv.authenticatedContext('owner-uid').firestore();
        await assertSucceeds(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_snapshot'),
            revision({ commercialSnapshot: commercialSnapshot(), saveIntentId: 'snapshot' })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_bad-snapshot'),
            revision({
                commercialSnapshot: commercialSnapshot({ marginAnalysis: { profit: 999999 } }),
                saveIntentId: 'bad-snapshot'
            })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_bad-totals'),
            revision({
                commercialSnapshot: commercialSnapshot({
                    productTotals: {
                        ...commercialSnapshot().productTotals,
                        marginAnalysis: { profit: 999999 }
                    }
                }),
                saveIntentId: 'bad-totals'
            })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_bad-theme'),
            revision({
                commercialSnapshot: commercialSnapshot({
                    presentation: {
                        ...commercialSnapshot().presentation,
                        allowedPdfThemeIds: ['brixx'],
                        internalThemePolicy: true
                    }
                }),
                saveIntentId: 'bad-theme'
            })
        ));
        await assertFails(setDoc(
            doc(db, 'users', 'owner-uid', 'quotes', 'quote-1', 'revisions', 'intent_bad-work'),
            revision({
                commercialSnapshot: commercialSnapshot({
                    contractingWork: {
                        projectName: 'Projekt',
                        rows: [],
                        baseTotalSek: 0,
                        ataEnabled: false,
                        ataPercent: 15,
                        allowanceSek: 0,
                        lowerIndicativeSek: 0,
                        upperIndicativeSek: 0,
                        internalMargins: { BaHaMa: 55 }
                    }
                }),
                saveIntentId: 'bad-work'
            })
        ));
    });
});
