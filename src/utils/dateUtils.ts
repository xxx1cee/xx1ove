import type { AnniversaryItem, JournalEvent } from '../types/models';

export function toDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayStr(now = new Date()): string {
  return toDateStr(now);
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysStr(dateStr: string, delta: number): string {
  const dt = parseDateStr(dateStr);
  dt.setDate(dt.getDate() + delta);
  return toDateStr(dt);
}

export function diffDays(startStr: string, endStr: string): number {
  const start = parseDateStr(startStr);
  const end = parseDateStr(endStr);
  const utcStart = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const utcEnd = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((utcEnd - utcStart) / 86_400_000);
}

/**
 * 计算在一起多少天（起始当天算第 1 天）
 */
export function getTogetherDays(loveStartDate: string, todayStr = getTodayStr()): number {
  if (!loveStartDate) return 1;
  const diff = diffDays(loveStartDate, todayStr);
  return Math.max(1, diff + 1);
}

export interface AnniversaryBannerDisplay {
  prefix: string;
  days: number;
  suffix: string;
  isToday: boolean;
  fullText: string;
}

/**
 * 计算纪念日（已经 xx 天）或倒数日（还有 xx 天）的顶部展示文案。
 * 例如：label="她的生日", mode="countdown" -> "她的生日还有 12 天"
 * 例如：label="在一起", mode="memorial" -> "在一起已经 590 天"
 */
export function getAnniversaryBannerDisplay(
  item: Pick<AnniversaryItem, 'label' | 'date' | 'mode'>,
  todayStr = getTodayStr(),
): AnniversaryBannerDisplay {
  const cleanLabel = item.label.trim() || '纪念日';

  if (item.mode === 'memorial') {
    const days = getTogetherDays(item.date, todayStr);
    return {
      prefix: `${cleanLabel}已经`,
      days,
      suffix: '天',
      isToday: false,
      fullText: `${cleanLabel}已经 ${days} 天`,
    };
  }

  // 倒数日：若目标日期在今天或未来，直接算剩余天数；若填的是过去年份（如出生年月日），自动算到下一个周年日期
  let targetDate = item.date;
  if (targetDate < todayStr) {
    const todayYear = Number(todayStr.slice(0, 4));
    const md = item.date.slice(5); // MM-DD
    const thisYearTarget = `${todayYear}-${md}`;
    targetDate = thisYearTarget >= todayStr ? thisYearTarget : `${todayYear + 1}-${md}`;
  }

  const days = Math.max(0, diffDays(todayStr, targetDate));
  if (days === 0) {
    return {
      prefix: `今天是${cleanLabel}`,
      days: 0,
      suffix: '',
      isToday: true,
      fullText: `今天是${cleanLabel}`,
    };
  }
  return {
    prefix: `${cleanLabel}还有`,
    days,
    suffix: '天',
    isToday: false,
    fullText: `${cleanLabel}还有 ${days} 天`,
  };
}

/**
 * 格式化日期区间（如 12.14 / 12.29-12.31 / 12.30-01.02）
 */
export function formatDateRange(startDate: string, endDate: string): string {
  const [, sm, sd] = startDate.split('-');
  const [, em, ed] = (endDate || startDate).split('-');
  if (!endDate || startDate === endDate) {
    return `${sm}.${sd}`;
  }
  return `${sm}.${sd} - ${em}.${ed}`;
}

export function formatFullDateRange(startDate: string, endDate: string): string {
  const fmt = (s: string) => s.replace(/-/g, '.');
  if (!endDate || startDate === endDate) return fmt(startDate);
  const [sy] = startDate.split('-');
  const [ey, em, ed] = endDate.split('-');
  if (sy === ey) {
    return `${fmt(startDate)} — ${em}.${ed}`;
  }
  return `${fmt(startDate)} — ${fmt(endDate)}`;
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7); // YYYY-MM
}

export function formatMonthHeading(monthKey: string): { year: string; month: string; label: string } {
  const [year, m] = monthKey.split('-');
  const monthNum = String(Number(m));
  return {
    year,
    month: monthNum,
    label: `${year}年 ${monthNum}月`,
  };
}

export interface MonthEventGroup {
  monthKey: string;
  year: string;
  month: string;
  label: string;
  events: JournalEvent[];
}

export interface YearEventGroup {
  year: string;
  totalCount: number;
  months: MonthEventGroup[];
}

/**
 * 按事件开始日期的「年-月」分组并倒序排列
 */
export function groupEventsByMonth(events: JournalEvent[]): MonthEventGroup[] {
  const sorted = [...events].sort((a, b) => {
    if (a.startDate !== b.startDate) return b.startDate.localeCompare(a.startDate);
    return b.createdAt - a.createdAt;
  });

  const map = new Map<string, JournalEvent[]>();
  for (const event of sorted) {
    const key = getMonthKey(event.startDate);
    const bucket = map.get(key);
    if (bucket) bucket.push(event);
    else map.set(key, [event]);
  }

  return Array.from(map.entries()).map(([monthKey, list]) => {
    const heading = formatMonthHeading(monthKey);
    return {
      monthKey,
      ...heading,
      events: list,
    };
  });
}

/**
 * 按「年份 -> 月份」两级层级分组并倒序排列
 */
export function groupEventsByYear(events: JournalEvent[]): YearEventGroup[] {
  const monthGroups = groupEventsByMonth(events);
  const yearMap = new Map<string, MonthEventGroup[]>();

  for (const mg of monthGroups) {
    const bucket = yearMap.get(mg.year);
    if (bucket) bucket.push(mg);
    else yearMap.set(mg.year, [mg]);
  }

  return Array.from(yearMap.entries()).map(([year, months]) => ({
    year,
    totalCount: months.reduce((sum, m) => sum + m.events.length, 0),
    months,
  }));
}

export function getShortCalendarLabel(event: Pick<JournalEvent, 'title' | 'calendarLabel'>): string {
  const custom = event.calendarLabel?.trim();
  if (custom) return custom;
  const chars = Array.from(event.title.trim());
  if (chars.length <= 4) return chars.join('');
  return chars.slice(0, 4).join('');
}

export function normalizeDateRange(startDate: string, endDate?: string): { startDate: string; endDate: string } {
  const s = startDate || getTodayStr();
  const e = endDate && endDate >= s ? endDate : s;
  return { startDate: s, endDate: e };
}
