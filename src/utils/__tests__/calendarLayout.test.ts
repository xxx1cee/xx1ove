import { describe, expect, it } from 'vitest';
import type { JournalEvent } from '../../types/models';
import { buildMonthCalendar } from '../calendarLayout';

function makeEvent(overrides: Partial<JournalEvent> & Pick<JournalEvent, 'id' | 'startDate' | 'endDate'>): JournalEvent {
  return {
    title: overrides.id,
    summary: '',
    content: '',
    mediaIds: [],
    createdAt: 100,
    updatedAt: 100,
    ...overrides,
  };
}

describe('calendarLayout', () => {
  it('merges a 3-day event (2026-12-29 to 2026-12-31) into one span-3 cell', () => {
    const hiking = makeEvent({
      id: 'hiking',
      title: '黄山爬山',
      calendarLabel: '爬山',
      startDate: '2026-12-29',
      endDate: '2026-12-31',
    });
    const weeks = buildMonthCalendar(2026, 12, [hiking], [], '2026-12-30');

    // 每周 span 总和必须严格等于 7
    for (const week of weeks) {
      const totalSpan = week.segments.reduce((acc, s) => acc + s.span, 0);
      expect(totalSpan).toBe(7);
    }

    const lastWeek = weeks[weeks.length - 1];
    const eventSeg = lastWeek.segments.find((s) => s.kind === 'event');
    expect(eventSeg).toBeDefined();
    if (eventSeg && eventSeg.kind === 'event') {
      expect(eventSeg.span).toBe(3);
      expect(eventSeg.days.map((d) => d.day)).toEqual([29, 30, 31]);
      expect(eventSeg.continuesLeft).toBe(false);
      expect(eventSeg.continuesRight).toBe(false);
    }
  });

  it('splits a cross-week event seamlessly into two aligned week segments', () => {
    // 2026-12-19 是周六，2026-12-21 是下周一
    const trip = makeEvent({
      id: 'cross-week',
      startDate: '2026-12-19',
      endDate: '2026-12-21',
    });
    const weeks = buildMonthCalendar(2026, 12, [trip], [], '2026-12-30');

    const eventSegments = weeks.flatMap((w) => w.segments).filter((s) => s.kind === 'event');
    expect(eventSegments).toHaveLength(2);
    expect(eventSegments[0].span).toBe(2); // 周六 19 + 周日 20
    expect(eventSegments[0].continuesRight).toBe(true);
    expect(eventSegments[1].span).toBe(1); // 周一 21
    expect(eventSegments[1].continuesLeft).toBe(true);
  });

  it('tracks overlapping events via extraCount and allEvents without losing any event', () => {
    const longEvent = makeEvent({
      id: 'long',
      startDate: '2026-12-29',
      endDate: '2026-12-31',
      createdAt: 1,
    });
    const shortEvent = makeEvent({
      id: 'short',
      startDate: '2026-12-30',
      endDate: '2026-12-30',
      createdAt: 2,
    });
    const weeks = buildMonthCalendar(2026, 12, [longEvent, shortEvent], [], '2026-12-30');
    const lastWeek = weeks[weeks.length - 1];
    const eventSeg = lastWeek.segments.find((s) => s.kind === 'event');

    expect(eventSeg?.kind).toBe('event');
    if (eventSeg && eventSeg.kind === 'event') {
      expect(eventSeg.event.id).toBe('long');
      expect(eventSeg.extraCount).toBe(1);
      expect(eventSeg.allEvents.map((e) => e.id)).toEqual(['long', 'short']);
    }
  });
});
