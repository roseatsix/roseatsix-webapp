import { describe, expect, it } from 'vitest';
import { entryRating, normCategory, type JournalCategory, type JournalEntry } from './types';

const base: JournalCategory = { name: 'Work', colour: '#3F7FE0', icon: 'briefcase', prompts: [], order: 0, archived: false };

describe('typed prompts', () => {
  it('reads legacy inputs and scale prompts as typed prompts, after the text prompts', () => {
    const c = normCategory('w', {
      ...base,
      prompts: [
        { id: 'p2', question: 'Next?', order: 1 },
        { id: 'p1', question: 'Done?', order: 0 },
        { id: 's', question: 'Energy', order: 2, kind: 'scale' }
      ],
      inputs: [
        { id: 'r', type: 'rating', label: 'Rating' },
        { id: 'k', type: 'number', label: 'Distance', unit: 'km' },
        { id: 'off', type: 'yesno', label: 'Gym', off: true }
      ]
    });
    expect(c.prompts.map((p) => [p.id, p.type ?? 'text', p.order])).toEqual([['p1', 'text', 0], ['p2', 'text', 1], ['s', 'rating', 2], ['r', 'rating', 3], ['k', 'number', 4]]);
    expect(c.prompts[4].unit).toBe('km');
    expect(c.inputs.map((i) => [i.id, i.label])).toEqual([['s', 'Energy'], ['r', 'Rating'], ['k', 'Distance']]);
  });

  it('finds the rating of an entry from a rating prompt', () => {
    const c = normCategory('w', { ...base, prompts: [{ id: 'p1', question: 'Done?', order: 0 }, { id: 'rate', question: 'How was it?', order: 1, type: 'rating' }] });
    const e = { timestamp: 0, categoryId: 'w', text: '', promptAnswers: [], values: { rate: 4 }, mood: null, taskId: null, tags: [], links: [] } as unknown as JournalEntry;
    expect(entryRating(e, c)).toBe(4);
  });
});
