import type { AnniversaryItem, JournalEvent } from '../types/models';
import { getChineseHolidayLabel } from './chineseHoliday';
import { addDaysStr, diffDays, getTodayStr, toDateStr } from './dateUtils';

export interface CalendarDayCell {
  dateStr: string;
  day: number;
  monthDay: string; // MM-DD
  isCurrentMonth: boolean;
  isToday: boolean;
  anniversaries: AnniversaryItem[];
  holidayLabel?: string;
}

export interface EmptyCalendarSegment {
  kind: 'empty';
  key: string;
  startCol: number;
  span: 1;
  day: CalendarDayCell;
}

export interface EventCalendarSegment {
  kind: 'event';
  key: string;
  startCol: number;
  span: number; // 1..7
  days: CalendarDayCell[];
  event: JournalEvent;
  allEvents: JournalEvent[];
  extraCount: number;
  continuesLeft: boolean;
  continuesRight: boolean;
}

export type CalendarSegment = EmptyCalendarSegment | EventCalendarSegment;

export interface CalendarWeekRow {
  weekIndex: number;
  days: CalendarDayCell[];
  segments: CalendarSegment[];
}

interface PlacedSegment {
  startCol: number;
  endCol: number;
  event: JournalEvent;
  continuesLeft: boolean;
  continuesRight: boolean;
}

/**
 * 构建某年某月（周一为每周第一天）的日历周矩阵，并将跨多天事件合并为连续横向格子片段。
 */
export function buildMonthCalendar(
  year: number,
  month: number, // 1..12
  events: JournalEvent[],
  anniversaries: AnniversaryItem[] = [],
  todayStr = getTodayStr(),
): CalendarWeekRow[] {
  const firstOfMonth = new Date(year, month - 1, 1);
  const mondayOffset = (firstOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
  const daysInMonth = new Date(year, month, 0).getDate();
  const totalCells = Math.ceil((mondayOffset + daysInMonth) / 7) * 7;

  const gridStartStr = addDaysStr(toDateStr(firstOfMonth), -mondayOffset);

  const annMap = new Map<string, AnniversaryItem[]>();
  for (const ann of anniversaries) {
    const list = annMap.get(ann.monthDay);
    if (list) list.push(ann);
    else annMap.set(ann.monthDay, [ann]);
  }

  const allDays: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dateStr = addDaysStr(gridStartStr, i);
    const [y, m, d] = dateStr.split('-').map(Number);
    const monthDay = dateStr.slice(5);
    allDays.push({
      dateStr,
      day: d,
      monthDay,
      isCurrentMonth: y === year && m === month,
      isToday: dateStr === todayStr,
      anniversaries: annMap.get(monthDay) ?? [],
      holidayLabel: getChineseHolidayLabel(dateStr),
    });
  }

  const weeks: CalendarWeekRow[] = [];
  for (let w = 0; w < totalCells / 7; w++) {
    const weekDays = allDays.slice(w * 7, w * 7 + 7);
    const segments = buildWeekSegments(weekDays, events, w);
    weeks.push({ weekIndex: w, days: weekDays, segments });
  }

  return weeks;
}

function buildWeekSegments(
  weekDays: CalendarDayCell[],
  events: JournalEvent[],
  weekIndex: number,
): CalendarSegment[] {
  const weekStart = weekDays[0].dateStr;
  const weekEnd = weekDays[6].dateStr;

  const intersecting = events.filter((ev) => {
    const end = ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate;
    return ev.startDate <= weekEnd && end >= weekStart;
  });

  // 每天映射所有覆盖该天的事件（便于重叠事件全部可见）
  const dayEventsMap = new Map<string, JournalEvent[]>();
  for (const day of weekDays) {
    dayEventsMap.set(day.dateStr, []);
  }
  for (const ev of intersecting) {
    const end = ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate;
    for (const day of weekDays) {
      if (day.dateStr >= ev.startDate && day.dateStr <= end) {
        dayEventsMap.get(day.dateStr)!.push(ev);
      }
    }
  }

  // 优先放置跨度更长的多日事件，其次开始日期更早、创建时间更早
  const sorted = [...intersecting].sort((a, b) => {
    const spanA = diffDays(a.startDate, a.endDate >= a.startDate ? a.endDate : a.startDate);
    const spanB = diffDays(b.startDate, b.endDate >= b.startDate ? b.endDate : b.startDate);
    if (spanA !== spanB) return spanB - spanA;
    if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
    return a.createdAt - b.createdAt;
  });

  const slotOwner: Array<number | null> = Array(7).fill(null);
  const placed: PlacedSegment[] = [];

  for (const ev of sorted) {
    const evEnd = ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate;
    const rawStartCol = Math.max(0, diffDays(weekStart, ev.startDate));
    const rawEndCol = Math.min(6, diffDays(weekStart, evEnd));

    // 查找该事件在本周内的空闲连续列段
    let col = rawStartCol;
    while (col <= rawEndCol) {
      if (slotOwner[col] !== null) {
        col++;
        continue;
      }
      const segStart = col;
      while (col <= rawEndCol && slotOwner[col] === null) {
        col++;
      }
      const segEnd = col - 1;

      const placedIndex = placed.length;
      placed.push({
        startCol: segStart,
        endCol: segEnd,
        event: ev,
        continuesLeft: ev.startDate < weekDays[segStart].dateStr,
        continuesRight: evEnd > weekDays[segEnd].dateStr,
      });
      for (let c = segStart; c <= segEnd; c++) {
        slotOwner[c] = placedIndex;
      }
    }
  }

  // 组装从左到右的 7 列片段
  const result: CalendarSegment[] = [];
  let c = 0;
  while (c < 7) {
    const ownerIdx = slotOwner[c];
    if (ownerIdx === null) {
      result.push({
        kind: 'empty',
        key: `empty-${weekDays[c].dateStr}`,
        startCol: c,
        span: 1,
        day: weekDays[c],
      });
      c += 1;
    } else {
      const seg = placed[ownerIdx];
      const segDays = weekDays.slice(seg.startCol, seg.endCol + 1);
      const uniqueMap = new Map<string, JournalEvent>();
      uniqueMap.set(seg.event.id, seg.event);
      for (const d of segDays) {
        for (const ev of dayEventsMap.get(d.dateStr) ?? []) {
          if (!uniqueMap.has(ev.id)) {
            uniqueMap.set(ev.id, ev);
          }
        }
      }
      const allEvents = Array.from(uniqueMap.values());
      const span = seg.endCol - seg.startCol + 1;

      result.push({
        kind: 'event',
        key: `evt-${weekIndex}-${seg.startCol}-${seg.event.id}`,
        startCol: seg.startCol,
        span,
        days: segDays,
        event: seg.event,
        allEvents,
        extraCount: Math.max(0, allEvents.length - 1),
        continuesLeft: seg.continuesLeft,
        continuesRight: seg.continuesRight,
      });
      c = seg.endCol + 1;
    }
  }

  return result;
}
