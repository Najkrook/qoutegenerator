import { describe, expect, it } from 'vitest';
import { normalizeQuoteMetadata } from '../src/services/quoteRepository';
import { needsPlanning, projectIdFor, projectStatus } from '../src/services/projectPlanning';
import { buildPlannerWeekSummaries, getWeekCompletionTone } from '../src/views/Planner';

function createPlannerProject(overrides = {}) {
    return {
        id: 'project-1',
        title: 'Projekt',
        done: false,
        contractor: '',
        priority: 'Normal',
        createdAt: 1710000000000,
        createdBy: 'admin@example.com',
        week: '2026-W17',
        address: '',
        phone: '',
        notes: '',
        ...overrides
    };
}

describe('planner week summaries', () => {
    it('shows old weeks only when they contain data, while keeping current and future weeks visible', () => {
        const summaries = buildPlannerWeekSummaries([
            createPlannerProject({ id: 'past-1', week: '2026-W15' }),
            createPlannerProject({ id: 'future-1', week: '2026-W21' })
        ], new Date('2026-04-22T12:00:00.000Z'));

        expect(summaries.some((summary) => summary.week === '2026-W15')).toBe(true);
        expect(summaries.some((summary) => summary.week === '2026-W16')).toBe(false);
        expect(summaries.some((summary) => summary.week === '2026-W17')).toBe(true);
        expect(summaries.some((summary) => summary.week === '2026-W25')).toBe(true);
    });

    it('keeps unscheduled work outside weeks and shows cancelled weeks without counting cancellations', () => {
        const rows = ['invoice', 'invoiced', 'closed', 'cancelled'].map(status => createPlannerProject({ status }));
        rows.push(createPlannerProject({ week: '', status: 'waiting' }));
        rows.push(createPlannerProject({ week: '2025-W50', status: 'cancelled' }));
        const summaries = buildPlannerWeekSummaries(rows, new Date('2026-04-22T12:00:00Z'));
        expect(summaries.find(s => s.week === '2026-W17')).toMatchObject({ doneCount: 3, totalCount: 3, completionRatio: 1 });
        expect(summaries.find(s => s.week === '2025-W50')).toMatchObject({ totalCount: 0 });
        expect(summaries.some(s => !s.week)).toBe(false);
        expect(projectStatus({ done: true })).toBe('closed');
        expect(projectStatus({ done: false, week: '2026-W01' })).toBe('scheduled');
        expect(projectStatus({ done: false })).toBe('unscheduled');
    });

    it('admits only newly confirmed internal sales to the queue and isolates owners', () => {
        const data = { status: 'won', originType: 'internal', acceptedRevision: { revisionId: 'r1', version: 1 } };
        expect(needsPlanning(normalizeQuoteMetadata('q1', data))).toBe(true);
        for (const patch of [{ status: 'lost' }, { originType: 'retailer' }, { originType: undefined },
            { retailerName: 'Retailer' }, { planningDismissed: true }, { acceptedRevision: null }]) {
            expect(needsPlanning(normalizeQuoteMetadata('q1', { ...data, ...patch }))).toBe(false);
        }
        expect(projectIdFor({ ownerUid: 'a_b', quoteId: 'c' })).not.toBe(projectIdFor({ ownerUid: 'a', quoteId: 'b_c' }));
    });

    it('builds per-week counts and completion ratios for badge summaries', () => {
        const summaries = buildPlannerWeekSummaries([
            createPlannerProject({ id: 'green-1', week: '2026-W15', done: true }),
            createPlannerProject({ id: 'green-2', week: '2026-W15', done: true }),
            createPlannerProject({ id: 'green-3', week: '2026-W15', done: true }),
            ...Array.from({ length: 10 }, (_, index) => createPlannerProject({
                id: `yellow-${index}`,
                week: '2026-W18',
                done: index < 4
            })),
            ...Array.from({ length: 10 }, (_, index) => createPlannerProject({
                id: `red-${index}`,
                week: '2026-W19',
                done: index < 3
            }))
        ], new Date('2026-04-22T12:00:00.000Z'));

        const greenWeek = summaries.find((summary) => summary.week === '2026-W15');
        const yellowWeek = summaries.find((summary) => summary.week === '2026-W18');
        const redWeek = summaries.find((summary) => summary.week === '2026-W19');

        expect(greenWeek).toMatchObject({ totalCount: 3, doneCount: 3, completionRatio: 1 });
        expect(yellowWeek).toMatchObject({ totalCount: 10, doneCount: 4, completionRatio: 0.4 });
        expect(redWeek).toMatchObject({ totalCount: 10, doneCount: 3, completionRatio: 0.3 });
    });

    it('returns the expected tone for week badge thresholds', () => {
        expect(getWeekCompletionTone({ totalCount: 0, completionRatio: 0 })).toBeNull();
        expect(getWeekCompletionTone({ totalCount: 3, completionRatio: 1 })).toBe('success');
        expect(getWeekCompletionTone({ totalCount: 10, completionRatio: 0.4 })).toBe('warning');
        expect(getWeekCompletionTone({ totalCount: 10, completionRatio: 0.3 })).toBe('danger');
        expect(getWeekCompletionTone({ totalCount: 10, completionRatio: 0 })).toBe('danger');
    });
});
