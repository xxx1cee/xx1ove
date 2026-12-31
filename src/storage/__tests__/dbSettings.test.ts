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

  it('supports hiding top banners (empty array), multi-banner up to 3, and tri-lingual language codes', () => {
    const anns = [
      { id: 'a1', label: '纪念1', date: '2025-01-01', monthDay: '01-01', mode: 'memorial' as const, icon: 'heart' },
      { id: 'a2', label: '纪念2', date: '2025-02-02', monthDay: '02-02', mode: 'memorial' as const, icon: 'cake' },
      { id: 'a3', label: '纪念3', date: '2025-03-03', monthDay: '03-03', mode: 'countdown' as const, icon: 'ring' },
      { id: 'a4', label: '纪念4', date: '2025-04-04', monthDay: '04-04', mode: 'countdown' as const, icon: 'gift' },
    ];

    const hidden = normalizeSettings({
      anniversaries: anns,
      featuredBannerIds: [],
      language: 'zh-TW',
    });
    expect(hidden.featuredBannerIds).toEqual([]);
    expect(hidden.featuredBannerId).toBeUndefined();
    expect(hidden.language).toBe('zh-TW');

    const capped = normalizeSettings({
      anniversaries: anns,
      featuredBannerIds: ['a1', 'a2', 'a3', 'a4'],
      language: 'en',
    });
    expect(capped.featuredBannerIds).toEqual(['a1', 'a2', 'a3']);
    expect(capped.featuredBannerId).toBe('a1');
    expect(capped.language).toBe('en');
  });

  it('preserves journal ownerUserId, ownerNickname, passwordHash, and lockUpdatedAt', () => {
    const normalized = normalizeSettings({
      journals: [
        {
          id: 'book_secret',
          name: '秘密日记',
          icon: 'heart',
          coverColor: 'peach',
          passwordHash: 'sha256:abc',
          ownerUserId: 'usr_a',
          ownerNickname: '小汤',
          lockUpdatedAt: 123456789,
          createdAt: 1000,
        },
      ],
    });
    expect(normalized.journals[0]).toMatchObject({
      id: 'book_secret',
      passwordHash: 'sha256:abc',
      ownerUserId: 'usr_a',
      ownerNickname: '小汤',
      lockUpdatedAt: 123456789,
    });
  });
});
