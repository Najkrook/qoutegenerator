import { describe, expect, it } from 'vitest';
import {
    boardFields, bookingAfterEdit, dateWeek, moveFields, orderedMoves, shiftWeek, templateFor, workTasks, unfinishedOnCompletion
} from '../src/services/plannerBoard';

const johan = 'johan@brixx.se';
const erik = 'erik@brixx.se';
const project = {
    id: 'a', week: '2027-W01', date: '2027-01-05', contractor: 'Stabil', booking: 'confirmed',
    status: 'waiting', done: false, responsible: johan, assignees: [johan, erik], createdAt: 12,
    sourceQuote: { ownerUid: 'seller', quoteId: 'won' }, reviewedAtMs: 200
};

describe('Planner board', () => {
    it('uses the first saved assignee but respects explicit unassignment', () => {
        expect(boardFields({ assignees: [erik, johan] })).toMatchObject({ responsible: erik, assignees: [erik, johan] });
        expect(boardFields({ assignees: [erik], responsible: '' }).responsible).toBe('');
        expect(boardFields({})).toMatchObject({ responsible: '', booking: 'unbooked', checklist: [] });
    });

    it('changes the lead without duplicating participants or touching quote review', () => {
        expect(moveFields(project, 'responsible', erik)).toEqual({ responsible: erik, assignees: [erik] });
        expect(moveFields(project, 'responsible', '')).toEqual({ responsible: '', assignees: [erik] });
        expect(moveFields(project, 'responsible', 'info@brixx.se').assignees).toEqual(['info@brixx.se', erik]);
    });

    it('keeps confirmations for notes and participants but resets on rescheduling', () => {
        expect(bookingAfterEdit(project, { ...project, notes: 'Ring', assignees: [] })).toBe('confirmed');
        expect(bookingAfterEdit(project, { ...project, date: '2027-01-06' })).toBe('tentative');
        expect(moveFields(project, 'contractor', 'Tavi')).toEqual({ contractor: 'Tavi', booking: 'tentative' });
        expect(moveFields(project, 'week', '2027-W02')).toEqual({
            week: '2027-W02', date: '', status: 'waiting', done: false, booking: 'tentative'
        });
        expect(moveFields(project, 'week', '')).toMatchObject({ status: 'waiting', booking: 'unbooked', date: '' });
        expect(moveFields(project, 'week', project.week)).toEqual({});
    });

    it('keeps the legacy done and scheduled flags consistent', () => {
        expect(moveFields(project, 'status', 'invoice')).toMatchObject({ done: true });
        expect(moveFields(project, 'status', 'unscheduled')).toMatchObject({ week: '', date: '', booking: 'unbooked' });
        expect(moveFields({ ...project, status: 'scheduled' }, 'week', '').status).toBe('unscheduled');
    });

    it('orders even tied cards without changing other groups', () => {
        const list = ['b','c'].map(id => ({ ...project, id, ranks: { status: 11 } }));
        const changes = orderedMoves(project, 'week', project.week, list, 'c');
        expect(changes.map(c => c.project.id)).toEqual(['b','a','c']);
        expect(changes.map(c => c.updates.ranks.week)).toEqual([0,1024,2048]);
        expect(changes[0].updates.ranks.status).toBe(11);
    });

    it('keeps invoice history out of the work count and warns only on entry into completed states', () => {
        const task = { text: 'Montera', done: false };
        const checklist = [task, { text: 'Fakturerat', done: true }, { text: 'Fakturerat', done: false }];
        expect(templateFor('Montage').map(item => item.text)).not.toContain('Fakturerat');
        expect(workTasks(checklist)).toEqual([task]);
        for (const status of ['invoice', 'invoiced', 'closed']) {
            const updates = { status, checklist };
            expect(unfinishedOnCompletion(project, updates)).toEqual([task]);
            expect(unfinishedOnCompletion({ ...project, status: 'invoice' }, updates)).toEqual([]);
            expect(unfinishedOnCompletion({ ...project, status }, updates, true)).toEqual([task]);
            expect(unfinishedOnCompletion({ ...project, checklist }, { status, checklist: checklist.slice(1) })).toEqual([]);
            expect(moveFields(project, 'status', status).done).toBe(true);
        }
        expect(unfinishedOnCompletion(project, { status: 'waiting', checklist })).toEqual([]);
        expect(checklist).toHaveLength(3);
    });

    it('handles ISO year boundaries and independent checklist copies', () => {
        expect(dateWeek('2027-01-01')).toBe('2026-W53');
        expect(shiftWeek('2026-W53',1)).toBe('2027-W01');
        const items = templateFor('Service');
        items[0].done = true;
        expect(templateFor('Service')[0].done).toBe(false);
    });
});
