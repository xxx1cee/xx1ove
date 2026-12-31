import { describe, expect, it } from 'vitest';
import type { JournalEvent } from '../../types/models';
import {
  formatDateRange,
  getAnniversaryBannerDisplay,
  getShortCalendarLabel,
  getTogetherDays,
  groupEventsByMonth,
  groupEventsByYear,
} from '../dateUtils';

describe('dateUtils', () => {
  it('computes together days inclusively with minimum 1', () => {
    expect(getTogetherDays('2026-12-30', '2026-12-30')).toBe(1);
    expect(getTogetherDays('2026-12-29', '2026-12-30')).toBe(2);
    expect(getTogetherDays('2025-12-30', '2026-12-30')).toBe(366);
    expect(getTogetherDays('2027-01-05', '2026-12-30')).toBe(1);
  });

  it('formats single and multi-day date ranges cleanly', () => {
    expect(formatDateRange('2026-12-14', '2026-12-14')).toBe('12.14');
    expect(formatDateRange('2026-12-29', '2026-12-31')).toBe('12.29 - 12.31');
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe('12.30 - 01.02');
  });

  it('groups events by YYYY-MM in descending chronological order', () => {
    const make = (id: string, startDate: string): JournalEvent => ({
      id,
      title: id,
      startDate,
      endDate: startDate,
      summary: '',
      content: '',
      mediaIds: [],
      createdAt: 1,
      updatedAt: 1,
    });
    const groups = groupEventsByMonth([
      make('nov', '2026-11-16'),
      make('dec-early', '2026-12-14'),
      make('dec-late', '2026-12-29'),
    ]);
    expect(groups.map((g) => g.monthKey)).toEqual(['2026-12', '2026-11']);
    expect(groups[0].label).toBe('2026年 12月');
    expect(groups[0].events.map((e) => e.id)).toEqual(['dec-late', 'dec-early']);
  });

  it('prefers custom calendarLabel and safely truncates long titles', () => {
    expect(getShortCalendarLabel({ title: '黄山跨年爬山', calendarLabel: '爬山' })).toBe('爬山');
    expect(getShortCalendarLabel({ title: '一起去看海落日' })).toBe('一起去看');
  });

  it('groups events hierarchically by year and month with accurate year totals', () => {
    const make = (id: string, startDate: string): JournalEvent => ({
      id,
      title: id,
      startDate,
      endDate: startDate,
      summary: '',
      content: '',
      mediaIds: [],
      createdAt: 1,
      updatedAt: 1,
    });
    const years = groupEventsByYear([
      make('nov-26', '2026-11-16'),
      make('dec-26', '2026-12-29'),
      make('jan-27', '2027-01-02'),
    ]);
    expect(years.map((y) => y.year)).toEqual(['2027', '2026']);
    expect(years[0].totalCount).toBe(1);
    expect(years[1].totalCount).toBe(2);
    expect(years[1].months.map((m) => m.monthKey)).toEqual(['2026-12', '2026-11']);
  });

  it('formats memorial and countdown banner copy with custom label prefix', () => {
    const memorial = getAnniversaryBannerDisplay(
      { label: '在一起', date: '2025-05-20', mode: 'memorial' },
      '2026-12-30',
    );
    expect(memorial.prefix).toBe('在一起已经');
    expect(memorial.days).toBe(590);
    expect(memorial.fullText).toBe('在一起已经 590 天');

    const futureCountdown = getAnniversaryBannerDisplay(
      { label: '她的生日', date: '2027-01-10', mode: 'countdown' },
      '2026-12-30',
    );
    expect(futureCountdown.prefix).toBe('她的生日还有');
    expect(futureCountdown.days).toBe(11);
    expect(futureCountdown.fullText).toBe('她的生日还有 11 天');

    // 填过去出生年份的生日也能自动算下一次倒数日
    const annualBirthday = getAnniversaryBannerDisplay(
      { label: '她的生日', date: '2001-12-14', mode: 'countdown' },
      '2026-12-30',
    );
    expect(annualBirthday.prefix).toBe('她的生日还有');
    expect(annualBirthday.days).toBe(349);
  });
});
