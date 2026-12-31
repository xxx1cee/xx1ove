import { describe, expect, it } from 'vitest';
import { mergeCollaborativeEntity } from '../cloudSyncService';
import type { JournalEvent } from '../../types/models';

describe('mergeCollaborativeEntity', () => {
  it('merges concurrent likes and comments from both partners without data loss', () => {
    const local: JournalEvent = {
      id: 'evt_1',
      title: '周末爬山',
      startDate: '2026-12-31',
      endDate: '2026-12-31',
      summary: '山顶看云海',
      content: '',
      mediaIds: [],
      createdBy: { userId: 'u_a', nickname: '小汤' },
      updatedBy: { userId: 'u_a', nickname: '小汤' },
      likes: [{ userId: 'u_a', nickname: '小汤', createdAt: 100 }],
      comments: [
        { id: 'c_1', userId: 'u_a', nickname: '小汤', text: '照片超好看', createdAt: 110 },
      ],
      createdAt: 100,
      updatedAt: 120,
    };

    const incoming: JournalEvent = {
      ...local,
      summary: '山顶看橘子色云海',
      updatedBy: { userId: 'u_b', nickname: '小甜' },
      likes: [{ userId: 'u_b', nickname: '小甜', createdAt: 130 }],
      comments: [
        { id: 'c_2', userId: 'u_b', nickname: '小甜', text: '下次还要一起去！', createdAt: 135 },
      ],
      updatedAt: 140,
    };

    const merged = mergeCollaborativeEntity(local, incoming, 'u_b');
    expect(merged.summary).toBe('山顶看橘子色云海');
    expect(merged.createdBy?.nickname).toBe('小汤');
    expect(merged.updatedBy?.nickname).toBe('小甜');
    expect(merged.likes?.map((l) => l.userId)).toEqual(['u_a', 'u_b']);
    expect(merged.comments?.map((c) => c.id)).toEqual(['c_1', 'c_2']);
  });
});
