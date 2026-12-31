import { describe, expect, it } from 'vitest';
import {
  DEFAULT_JOURNAL_ID,
  normalizeSettings,
  resolveJournalId,
} from '../db';

describe('normalizeSettings & multi-journal compatibility', () => {
  it('migrates legacy settings without journals or anniversary colors seamlessly', () => {
    const normalized = normalizeSettings({
      coupleTitle: '我们的秘密手账',
      loveStartDate: '2025-05-20',
      anniversaries: [
        {
          id: 'a1',
          label: '相恋纪念日',
          date: '2025-05-20',
          monthDay: '05-20',
          mode: 'memorial',
          icon: '💕',
        },
        {
          id: 'a2',
          label: '她的生日',
          date: '2026-12-14',
          monthDay: '12-14',
          mode: 'countdown',
          icon: '🎂',
        },
      ],
    });

    expect(normalized.journals).toHaveLength(1);
    expect(normalized.journals[0].id).toBe(DEFAULT_JOURNAL_ID);
    expect(normalized.journals[0].name).toBe('我们的秘密手账');
    expect(normalized.activeJournalId).toBe(DEFAULT_JOURNAL_ID);
    expect(normalized.anniversaries[0].color).toBe('peach');
    expect(normalized.anniversaries[1].color).toBe('butter');
  });

  it('keeps activeJournalId valid and syncs coupleTitle with active journal name', () => {
    const normalized = normalizeSettings({
      journals: [
        { id: DEFAULT_JOURNAL_ID, name: '主手账', icon: 'bear', coverColor: 'butter', createdAt: 1 },
        { id: 'book_trip', name: '旅行日记', icon: 'plane', coverColor: 'sky', createdAt: 2 },
      ],
      activeJournalId: 'book_trip',
    });

    expect(normalized.activeJournalId).toBe('book_trip');
    expect(normalized.coupleTitle).toBe('旅行日记');
    expect(resolveJournalId(undefined)).toBe(DEFAULT_JOURNAL_ID);
    expect(resolveJournalId('book_trip')).toBe('book_trip');
  });
});
