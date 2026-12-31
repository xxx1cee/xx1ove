import { describe, expect, it } from 'vitest';
import type { LovePlan } from '../../types/models';
import { buildEventDraftFromPlan, getPlanStats } from '../planToEvent';

describe('planToEvent', () => {
  const samplePlan: LovePlan = {
    id: 'plan_1',
    title: '元旦去爬山',
    targetStartDate: '2026-12-29',
    targetEndDate: '2026-12-31',
    location: '黄山',
    description: '带上保温杯和羽绒服',
    status: 'planning',
    items: [
      {
        id: '1',
        text: '看日出',
        done: true,
        rating: 5,
        expectation: 'exceeded',
        note: '云海超美',
        photoMediaId: 'img_sunrise',
      },
      { id: '2', text: '吃山顶火锅', done: true, rating: 4, expectation: 'met' },
      { id: '3', text: '看星空', done: false, rating: 0, expectation: 'regret' },
    ],
    overallFeedback: '超级难忘的一趟跨年旅行！',
    createdAt: 1,
    updatedAt: 1,
  };

  it('calculates completion count and average rating accurately', () => {
    const stats = getPlanStats(samplePlan);
    expect(stats.total).toBe(3);
    expect(stats.done).toBe(2);
    expect(stats.ratedCount).toBe(2);
    expect(stats.avgRating).toBe(4.5);
  });

  it('builds a clean event draft without dumping ugly checklist text into event content', () => {
    const draft = buildEventDraftFromPlan(samplePlan);
    expect(draft.title).toBe('元旦去爬山');
    expect(draft.startDate).toBe('2026-12-29');
    expect(draft.endDate).toBe('2026-12-31');
    expect(draft.location).toBe('黄山');
    expect(draft.sourcePlanId).toBe('plan_1');
    expect(draft.summary).toBe('超级难忘的一趟跨年旅行！');
    expect(draft.content).toBe('');
    expect(draft.mediaIds).toEqual(['img_sunrise']);
    expect(draft.photoNotes.img_sunrise).toBe('云海超美');
  });
});
