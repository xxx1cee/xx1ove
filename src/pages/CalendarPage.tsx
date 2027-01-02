import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Plus,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  AnniversaryBadgeIcon,
  CARD_FRAMES,
  CuteWaveUnderline,
  PhotoWaveBottom,
  pickFrameVariant,
  pickWashiVariant,
  ScrapbookCard,
  WASHI_TRIO,
  WashiTape,
} from '../components/CuteIcons';
import { EventMediaImage } from '../components/EventMediaImage';
import { JournalSwitcherPill } from '../components/JournalSwitcherPill';
import { createT } from '../i18n';
import { getAnniversaryColorPreset } from '../storage/db';
import type { AppSettings, JournalBook, JournalEvent } from '../types/models';
import {
  buildMonthCalendar,
  type CalendarDayCell,
  type EventCalendarSegment,
} from '../utils/calendarLayout';
import {
  formatDateRange,
  getShortCalendarLabel,
  getTodayStr,
} from '../utils/dateUtils';
import { useIsDarkTheme } from '../utils/useIsDarkTheme';

interface CalendarPageProps {
  events: JournalEvent[];
  settings: AppSettings;
  activeJournal: JournalBook;
  journalEventCounts: Record<string, number>;
  lockedBookIds?: Set<string>;
  focusDate?: string | null;
  onConsumeFocusDate?: () => void;
  onOpenEventDetail: (eventId: string) => void;
  onCreateEventForDate: (dateStr: string) => void;
  onSwitchJournal: (journalId: string) => Promise<void>;
  onSwitchToProfile: () => void;
  onBack?: () => void;
}

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'];

type CalendarSelection =
  | { type: 'event'; segmentKey: string; events: JournalEvent[]; dateRangeLabel: string }
  | { type: 'empty'; day: CalendarDayCell };

export function CalendarPage({
  events,
  settings,
  activeJournal,
  journalEventCounts,
  lockedBookIds,
  focusDate,
  onConsumeFocusDate,
  onOpenEventDetail,
  onCreateEventForDate,
  onSwitchJournal,
  onSwitchToProfile,
  onBack,
}: CalendarPageProps) {
  const todayStr = getTodayStr();
  const [todayYear, todayMonth] = todayStr.split('-').map(Number);
  const isDark = useIsDarkTheme();
  const t = createT(settings.language);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth);
  const [selection, setSelection] = useState<CalendarSelection | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(todayYear);
  const [yearGridOpen, setYearGridOpen] = useState(false);
  const [yearPageStart, setYearPageStart] = useState(todayYear - 5);

  // 为每个事件分配顺序索引，确保红(粉白)→蓝→黄依次轮换不连续重复
  const eventOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    events.forEach((ev, idx) => map.set(ev.id, idx));
    return map;
  }, [events]);

  const activeMonthsSet = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      const startYM = ev.startDate.slice(0, 7);
      const endYM = (ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate).slice(
        0,
        7,
      );
      set.add(startYM);
      if (endYM !== startYM) {
        const [sy, sm] = startYM.split('-').map(Number);
        const [ey, em] = endYM.split('-').map(Number);
        let y = sy;
        let m = sm;
        let guard = 0;
        while ((y < ey || (y === ey && m <= em)) && guard < 36) {
          set.add(`${y}-${String(m).padStart(2, '0')}`);
          m += 1;
          if (m > 12) {
            m = 1;
            y += 1;
          }
          guard += 1;
        }
      }
    }
    return set;
  }, [events]);

  const activeYearsSet = useMemo(() => {
    const set = new Set<number>();
    for (const ym of activeMonthsSet) {
      const y = Number(ym.slice(0, 4));
      if (y) set.add(y);
    }
    return set;
  }, [activeMonthsSet]);

  useEffect(() => {
    if (!focusDate) return;
    const [y, m] = focusDate.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m);
      setSelection(null);
    }
    onConsumeFocusDate?.();
  }, [focusDate, onConsumeFocusDate]);

  const weeks = useMemo(
    () => buildMonthCalendar(viewYear, viewMonth, events, settings.anniversaries, todayStr),
    [viewYear, viewMonth, events, settings.anniversaries, todayStr],
  );

  const monthEventCount = useMemo(() => {
    const ids = new Set<string>();
    for (const w of weeks) {
      for (const seg of w.segments) {
        if (seg.kind === 'event') {
          for (const ev of seg.allEvents) {
            const mPrefix = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;
            if (
              ev.startDate.slice(0, 7) <= mPrefix &&
              (ev.endDate || ev.startDate).slice(0, 7) >= mPrefix
            ) {
              ids.add(ev.id);
            }
          }
        }
      }
    }
    return ids.size;
  }, [weeks, viewYear, viewMonth]);

  useEffect(() => {
    const allEventSegments: EventCalendarSegment[] = [];
    for (const w of weeks) {
      for (const seg of w.segments) {
        if (seg.kind === 'event') allEventSegments.push(seg);
      }
    }

    if (selection?.type === 'event') {
      const matched = allEventSegments.find((s) => s.key === selection.segmentKey);
      if (matched) {
        setSelection({
          type: 'event',
          segmentKey: matched.key,
          events: matched.allEvents,
          dateRangeLabel: formatDateRange(matched.event.startDate, matched.event.endDate),
        });
        return;
      }
    }

    if (selection?.type === 'empty') {
      const stillInMonth = weeks
        .flatMap((w) => w.days)
        .find((d) => d.dateStr === selection.day.dateStr);
      if (stillInMonth) {
        setSelection({ type: 'empty', day: stillInMonth });
        return;
      }
    }

    const todaySeg = allEventSegments.find((s) =>
      s.days.some((d) => d.dateStr === todayStr),
    );
    const defaultSeg = todaySeg ?? allEventSegments[allEventSegments.length - 1];
    if (defaultSeg) {
      setSelection({
        type: 'event',
        segmentKey: defaultSeg.key,
        events: defaultSeg.allEvents,
        dateRangeLabel: formatDateRange(defaultSeg.event.startDate, defaultSeg.event.endDate),
      });
    } else {
      setSelection(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewYear, viewMonth, events, settings.anniversaries]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth() + 1);
    setSelection(null);
  };

  const jumpToToday = () => {
    setViewYear(todayYear);
    setViewMonth(todayMonth);
    setSelection(null);
  };

  const isCurrentMonthToday = viewYear === todayYear && viewMonth === todayMonth;

  return (
    <div className="flex flex-1 flex-col pb-[86px]">
      {/* 顶部标题 + 倾斜描边艺术大数字“本月有 X 段记录”（精简无多余解说） */}
      <header
        className={`px-4 pb-2.5 pt-safe ${
          onBack
            ? 'sticky top-0 z-20 border-b-[1.5px] border-[#DFCAB4] bg-[#FCF5E8]/96 backdrop-blur-md'
            : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="返回上一页"
                className="cookie-btn-sm flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4B362A]"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={2.6} />
              </button>
            )}
            <div className="flex items-baseline gap-2.5">
              <div>
                <h1 className="text-[19px] font-black tracking-tight text-[#4B362A]">
                  {t('calTitle')}
                </h1>
                <CuteWaveUnderline color="#FF9A8B" className="mt-0.5 h-[6px] w-14" />
              </div>

              <div className="canvas-pill-label flex items-baseline gap-1 text-[12.5px] font-extrabold text-[#6E5647]">
                <span>本月有</span>
                <span className="journal-tilt-num text-[23px]">
                  {monthEventCount}
                </span>
                <span>段记录</span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
            <JournalSwitcherPill
              journals={settings.journals}
              activeJournal={activeJournal}
              journalEventCounts={journalEventCounts}
              lockedBookIds={lockedBookIds}
              onSwitchJournal={onSwitchJournal}
              onManageJournals={onSwitchToProfile}
            />

            {!isCurrentMonthToday && (
              <button
                type="button"
                onClick={jumpToToday}
                className="cookie-btn-sm rounded-full bg-[#FFECC7] px-2.5 py-1 text-[11px] font-extrabold text-[#4B362A]"
              >
                今天
              </button>
            )}
          </div>
        </div>

        {/* 饼干立体年月切换器 */}
        <div className="relative mt-2.5">
          <div className="cookie-card-warm flex items-center justify-between rounded-[18px] px-2.5 py-2">
            <button
              type="button"
              onClick={() => {
                setPickerOpen(false);
                setYearGridOpen(false);
                shiftMonth(-1);
              }}
              aria-label="上一个月"
              className="cookie-btn-sm flex h-8 w-8 items-center justify-center rounded-[11px] bg-[#FFE38D] text-[#4B362A]"
            >
              <ChevronLeft className="h-4.5 w-4.5" strokeWidth={2.6} />
            </button>

            <button
              type="button"
              onClick={() => {
                setPickerYear(viewYear);
                setYearPageStart(viewYear - 5);
                setYearGridOpen(false);
                setPickerOpen((open) => !open);
              }}
              aria-expanded={pickerOpen}
              aria-label="点击选择年份和月份"
              className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FDECE8] px-4 py-1 text-[#4B362A]"
            >
              <span className="font-journal-num text-[16.5px] font-black">
                {viewYear}年
              </span>
              <span className="font-journal-num text-[16.5px] font-black text-[#E26255]">
                {viewMonth}月
              </span>
              <ChevronDown
                className={`ml-0.5 h-4 w-4 text-[#4B362A] transition-transform duration-200 ${
                  pickerOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={2.4}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                setPickerOpen(false);
                setYearGridOpen(false);
                shiftMonth(1);
              }}
              aria-label="下一个月"
              className="cookie-btn-sm flex h-8 w-8 items-center justify-center rounded-[11px] bg-[#FFE38D] text-[#4B362A]"
            >
              <ChevronRight className="h-4.5 w-4.5" strokeWidth={2.6} />
            </button>
          </div>

          {/* 年月快选下拉面板 */}
          {pickerOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => {
                  setPickerOpen(false);
                  setYearGridOpen(false);
                }}
                aria-hidden="true"
              />
              <div
                role="dialog"
                aria-label="选择年份与月份"
                className="cookie-card animate-fade-up absolute inset-x-0 top-[calc(100%+10px)] z-30 rounded-[22px] p-3.5"
              >
                <div className="relative flex items-center justify-center border-b-2 border-dashed border-[#E6D6C2] pb-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setYearPageStart(pickerYear - 5);
                      setYearGridOpen((v) => !v);
                    }}
                    aria-expanded={yearGridOpen}
                    aria-label="点击选择具体年份"
                    className="cookie-btn-sm inline-flex items-center gap-1 rounded-full bg-[#FFE38D] px-4 py-1 font-journal-num text-[14px] font-black text-[#4B362A]"
                  >
                    <span>{pickerYear}年</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        yearGridOpen ? 'rotate-180' : ''
                      }`}
                      strokeWidth={2.5}
                    />
                  </button>

                  {yearGridOpen && (
                    <div
                      role="dialog"
                      aria-label="选择具体年份"
                      className="cookie-card animate-fade-up absolute left-1/2 top-[calc(100%+8px)] z-40 w-[268px] -translate-x-1/2 rounded-[20px] p-3"
                    >
                      <div className="mb-2.5 flex items-center justify-between px-0.5">
                        <button
                          type="button"
                          onClick={() => setYearPageStart((s) => s - 12)}
                          aria-label="上一组年份"
                          className="cookie-btn-soft flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF7D6] text-[#4B362A]"
                        >
                          <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
                        </button>
                        <span className="font-journal-num text-[12px] font-extrabold text-[#4B362A]">
                          {yearPageStart} — {yearPageStart + 11}
                        </span>
                        <button
                          type="button"
                          onClick={() => setYearPageStart((s) => s + 12)}
                          aria-label="下一组年份"
                          className="cookie-btn-soft flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF7D6] text-[#4B362A]"
                        >
                          <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {Array.from({ length: 12 }, (_, idx) => yearPageStart + idx).map(
                          (yr) => {
                            const isPicked = yr === pickerYear;
                            const hasYearEvent = activeYearsSet.has(yr);
                            return (
                              <button
                                key={yr}
                                type="button"
                                onClick={() => {
                                  setPickerYear(yr);
                                  setYearGridOpen(false);
                                }}
                                className={`cookie-btn-soft relative flex flex-col items-center justify-center rounded-xl py-1.5 font-journal-num text-[13px] font-extrabold ${
                                  isPicked
                                    ? 'bg-[#FFA495] text-[#4B362A]'
                                    : yr === todayYear
                                      ? 'bg-[#FFF7D6] text-[#4B362A]'
                                      : 'bg-[#FFFDF9] text-[#6B5345]'
                                }`}
                              >
                                <span>{yr}</span>
                                <span
                                  className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                                    hasYearEvent
                                      ? isPicked
                                        ? 'bg-[#4B362A]'
                                        : 'bg-[#E26255]'
                                      : 'bg-transparent'
                                  }`}
                                />
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-4 gap-2">
                  {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => {
                    const ymKey = `${pickerYear}-${String(m).padStart(2, '0')}`;
                    const hasEvent = activeMonthsSet.has(ymKey);
                    const isCurrent = pickerYear === viewYear && m === viewMonth;
                    const isTodayMonth = pickerYear === todayYear && m === todayMonth;

                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setViewYear(pickerYear);
                          setViewMonth(m);
                          setSelection(null);
                          setYearGridOpen(false);
                          setPickerOpen(false);
                        }}
                        className={`cookie-btn-soft relative flex flex-col items-center justify-center rounded-xl py-2 text-[13px] font-extrabold ${
                          isCurrent
                            ? 'bg-[#FFA495] text-[#4B362A]'
                            : isTodayMonth
                              ? 'bg-[#FFF7D6] text-[#4B362A]'
                              : 'bg-[#FFFDF9] text-[#6B5345]'
                        }`}
                      >
                        <span>{m}月</span>
                        <span
                          className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                            hasEvent
                              ? isCurrent
                                ? 'bg-[#4B362A]'
                                : 'bg-[#E26255]'
                              : 'bg-transparent'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between pt-1 text-[11.5px] font-bold text-[#8A7060]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#E26255]" />
                    <span>有手账</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      jumpToToday();
                      setYearGridOpen(false);
                      setPickerOpen(false);
                    }}
                    className="rounded-full bg-[#FFECC7] px-2.5 py-0.5 text-[#4B362A]"
                  >
                    本月
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </header>

      {/* 日历网格：正方形普通格子（含中国节假日 + 纪念日专属底色）+ 凸起事件图块 */}
      <section className="px-3.5" aria-label="专属恋爱月历">
        <div className="calendar-weekday-bar mb-2 grid grid-cols-7 gap-1.5 rounded-[13px] px-1 py-1.5 text-center">
          {WEEKDAY_LABELS.map((w, idx) => (
            <span
              key={w}
              className={`text-[11px] font-extrabold ${
                idx >= 5
                  ? isDark
                    ? 'text-[#FF9E8E]'
                    : 'text-[#E26255]'
                  : isDark
                    ? 'text-[#D6C2AC]'
                    : 'text-[#7C6353]'
              }`}
            >
              {w}
            </span>
          ))}
        </div>

        <div className="space-y-2">
          {weeks.map((week) => (
            <div key={week.weekIndex} className="grid grid-cols-7 items-center gap-1.5">
              {week.segments.map((seg) => {
                if (seg.kind === 'empty') {
                  const { day } = seg;
                  const isSelected =
                    selection?.type === 'empty' && selection.day.dateStr === day.dateStr;
                  const primaryAnn = day.anniversaries[0];
                  const annPreset = primaryAnn
                    ? getAnniversaryColorPreset(primaryAnn.color, isDark)
                    : null;
                  const subText = primaryAnn
                    ? primaryAnn.icon
                    : day.holidayLabel
                      ? day.holidayLabel
                      : day.isToday
                        ? '今天'
                        : '';

                  const annStyle =
                    annPreset && day.isCurrentMonth
                      ? {
                          backgroundColor: annPreset.bg,
                          borderColor: isSelected ? '#5A4032' : annPreset.border,
                          boxShadow: isSelected
                            ? '0 2px 0 #5A4032'
                            : `0 2px 0 ${annPreset.shadow}`,
                        }
                      : undefined;

                  return (
                    <button
                      key={seg.key}
                      type="button"
                      onClick={() => setSelection({ type: 'empty', day })}
                      style={annStyle}
                      className={`relative flex aspect-square w-full flex-col items-center justify-center rounded-[12px] px-0.5 transition-transform active:translate-y-0.5 ${
                        annStyle
                          ? `border-[1.8px] ${isSelected ? 'ring-2 ring-[#5A4032]/25' : ''}`
                          : day.isCurrentMonth
                            ? isSelected
                              ? 'border-[1.8px] border-[#5A4032] bg-[#FFE38D] shadow-[0_2px_0_#5A4032]'
                              : day.isToday
                                ? 'border-[1.8px] border-[#E26255] bg-[#FFF7D6] shadow-[0_1.5px_0_#E26255]'
                                : 'border-[1.5px] border-[#DECDBB] bg-[#FFFDF9] shadow-[0_1.5px_0_#EAE0D2] hover:border-[#B89878]'
                            : 'border border-[#EDE2D4] bg-[#F8F1E6]/55'
                      }`}
                    >
                      <span
                        style={
                          annPreset && day.isCurrentMonth
                            ? { color: annPreset.text }
                            : undefined
                        }
                        className={`font-journal-num text-[13px] font-extrabold leading-none ${
                          annPreset && day.isCurrentMonth
                            ? ''
                            : !day.isCurrentMonth
                              ? 'text-[#C8B9A8]'
                              : day.isToday
                                ? 'text-[#E26255]'
                                : 'text-[#4B362A]'
                        }`}
                      >
                        {day.day}
                      </span>

                      {primaryAnn ? (
                        <span title={primaryAnn.label} className="mt-0.5 flex items-center justify-center">
                          <AnniversaryBadgeIcon icon={primaryAnn.icon} size={15} />
                        </span>
                      ) : subText ? (
                        <span
                          title={day.holidayLabel}
                          className={`mt-1 max-w-full truncate leading-none ${
                            day.holidayLabel
                              ? `text-[8.5px] font-extrabold ${
                                  day.isCurrentMonth ? 'text-[#D86557]' : 'text-[#D5B5AD]'
                                }`
                              : 'rounded-full bg-[#FFA495] px-1 py-0.5 text-[7.5px] font-black text-[#4B362A]'
                          }`}
                        >
                          {subText}
                        </span>
                      ) : null}
                    </button>
                  );
                }

                // 单日或跨多天事件图块：凸出日历网格 + 三色随机纸胶带
                const isSelected =
                  selection?.type === 'event' && selection.segmentKey === seg.key;
                const coverId = seg.event.coverMediaId ?? seg.event.mediaIds[0];
                const shortLabel = getShortCalendarLabel(seg.event);
                const roundLeft = seg.continuesLeft ? 'rounded-l-[6px]' : 'rounded-l-[14px]';
                const roundRight = seg.continuesRight ? 'rounded-r-[6px]' : 'rounded-r-[14px]';
                const orderIdx = eventOrderMap.get(seg.event.id) ?? 0;
                const blockTape = WASHI_TRIO[orderIdx % WASHI_TRIO.length];

                return (
                  <div
                    key={seg.key}
                    style={{ gridColumn: `span ${seg.span} / span ${seg.span}` }}
                    className="relative z-10 -my-1"
                  >
                    {seg.span >= 2 && (
                      <WashiTape
                        variant={blockTape}
                        size="sm"
                        position="top-center"
                        className="!-top-[6px]"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setSelection({
                          type: 'event',
                          segmentKey: seg.key,
                          events: seg.allEvents,
                          dateRangeLabel: formatDateRange(
                            seg.event.startDate,
                            seg.event.endDate,
                          ),
                        })
                      }
                      className={`group relative h-[58px] w-full overflow-hidden border-[1.8px] border-[#5A4032] text-left transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5 ${roundLeft} ${roundRight} ${
                        isSelected
                          ? 'scale-[1.03] shadow-[0_4.5px_0_#E26255] ring-2 ring-[#FF9A8B]/75'
                          : 'shadow-[0_4px_0_#5A4032]'
                      }`}
                    >
                      <div className="absolute inset-0">
                        <EventMediaImage
                          mediaId={coverId}
                          variant="thumb"
                          alt={seg.event.title}
                          accentColor={seg.event.accentColor}
                          compactFallback
                          className="transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>

                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#261A13]/85 via-[#261A13]/28 to-[#261A13]/8" />

                      {seg.continuesLeft && (
                        <span className="absolute left-1 top-1 rounded bg-[#4B362A]/75 px-1 text-[8.5px] font-bold text-white">
                          续
                        </span>
                      )}
                      {seg.extraCount > 0 && (
                        <span className="absolute right-1 top-1 rounded-full border border-[#5A4032] bg-[#FFE38D] px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[#4B362A]">
                          +{seg.extraCount}
                        </span>
                      )}

                      <div className="relative z-10 flex h-full flex-col justify-end pb-1 pt-2">
                        <div
                          className="grid w-full items-center text-center"
                          style={{
                            gridTemplateColumns: `repeat(${seg.span}, minmax(0, 1fr))`,
                          }}
                        >
                          {seg.days.map((d) => (
                            <span
                              key={d.dateStr}
                              className={`font-journal-num text-[11px] font-extrabold leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] ${
                                d.isToday ? 'text-[#FFE38D]' : 'text-white'
                              }`}
                            >
                              {d.day}
                            </span>
                          ))}
                        </div>
                        <div
                          className={`mt-0.5 truncate text-center font-extrabold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)] ${
                            seg.span === 1
                              ? shortLabel.length >= 4
                                ? 'px-0.5 text-[9px] tracking-tighter'
                                : 'px-0.5 text-[10px] tracking-tight'
                              : 'px-1.5 text-[11px] tracking-wide'
                          }`}
                        >
                          {shortLabel}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      {/* 日历下方满铺预览卡：照片占约 80% + 下方紧凑简介与跳转（不留白、多元边框与三色贴纸） */}
      <section className="flex flex-1 flex-col px-4 pt-4" aria-label="选中日期详情">
        {selection?.type === 'event' ? (
          <div className="flex flex-1 flex-col gap-3">
            {selection.events.map((ev) => {
              const coverId = ev.coverMediaId ?? ev.mediaIds[0];
              const orderIdx = eventOrderMap.get(ev.id) ?? 0;
              const cardFrame = CARD_FRAMES[orderIdx % CARD_FRAMES.length];
              const cardTape = WASHI_TRIO[orderIdx % WASHI_TRIO.length];

              return (
                <ScrapbookCard
                  key={ev.id}
                  variant={cardFrame}
                  tape={cardTape}
                  tapeSize="md"
                  tapePosition="top-center"
                  onClick={() => onOpenEventDetail(ev.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenEventDetail(ev.id);
                    }
                  }}
                  className="group animate-fade-up flex min-h-[240px] flex-1 cursor-pointer flex-col transition-transform duration-150 hover:-translate-y-0.5"
                  innerClassName="flex flex-1 flex-col overflow-hidden rounded-[21px]"
                >
                  {/* 顶部 ~78-80% 沉浸式大图预览 */}
                  <div className="relative min-h-[168px] flex-1 w-full overflow-hidden bg-[#FFFDF9]">
                    <div className="absolute inset-x-0 bottom-[2px] top-0 overflow-hidden bg-[#F5EBDC]">
                      <EventMediaImage
                        mediaId={coverId}
                        variant="thumb"
                        alt={ev.title}
                        accentColor={ev.accentColor}
                        fallbackText={formatDateRange(ev.startDate, ev.endDate)}
                        className="block will-change-transform transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>

                    <span className="absolute right-3 top-3 z-[7] rounded-[9px] border-[1.4px] border-[#DFBE68] bg-[#FFF2BE]/95 px-2.5 py-0.5 font-journal-num text-[11px] font-extrabold text-[#6E4D1B] shadow-[0_2px_0_rgba(110,77,27,0.16)]">
                      {formatDateRange(ev.startDate, ev.endDate)}
                    </span>

                    {ev.location && (
                      <span className="absolute bottom-3.5 left-3 z-[7] inline-flex items-center gap-1 rounded-full border-[1.4px] border-[#DFCAB4] bg-[#FFF9EC]/95 px-2.5 py-0.5 text-[11px] font-bold text-[#5B4539] shadow-[0_2px_0_rgba(105,76,52,0.14)]">
                        <MapPin className="h-3 w-3 text-[#E26255]" />
                        <span className="truncate">{ev.location}</span>
                      </span>
                    )}

                    <PhotoWaveBottom fill="#FFFDF9" />
                  </div>

                  {/* 下方紧凑标题、简介与查看详情小按钮 */}
                  <div className="flex shrink-0 items-center justify-between gap-3 bg-[#FFFDF9] px-4 pb-3.5 pt-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[15.5px] font-black text-[#4B362A]">
                        {ev.title}
                      </h3>
                      <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-[#70584A]">
                        {ev.summary || ev.content || '点开翻阅完整图文记录'}
                      </p>
                    </div>

                    <span className="cookie-btn-sm inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFA495] px-3 py-1.5 text-[11.5px] font-extrabold text-[#4B362A]">
                      <span>详情</span>
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.6} />
                    </span>
                  </div>
                </ScrapbookCard>
              );
            })}
          </div>
        ) : selection?.type === 'empty' ? (
          <ScrapbookCard
            variant={pickFrameVariant(selection.day.dateStr)}
            tape={pickWashiVariant(selection.day.dateStr)}
            tapeSize="md"
            tapePosition="top-center"
            className="animate-fade-up flex flex-1 flex-col"
            innerClassName="flex flex-1 flex-col items-center justify-center p-5 text-center"
          >
            <div className="flex items-center gap-2">
              <h3 className="font-journal-num text-[17px] font-black text-[#4B362A]">
                {selection.day.dateStr.replace(/-/g, '.')}
              </h3>
              {selection.day.holidayLabel && (
                <span className="rounded-full border-[1.4px] border-[#E7B5AC] bg-[#FDECE8] px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#D85A4D]">
                  {selection.day.holidayLabel}
                </span>
              )}
            </div>

            {selection.day.anniversaries.length > 0 && (
              <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                {selection.day.anniversaries.map((ann) => {
                  const preset = getAnniversaryColorPreset(ann.color, isDark);
                  return (
                    <span
                      key={ann.id}
                      style={{
                        backgroundColor: preset.bg,
                        borderColor: preset.border,
                        color: preset.text,
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border-[1.6px] px-3.5 py-1 text-[12.5px] font-extrabold"
                    >
                      <AnniversaryBadgeIcon icon={ann.icon} size={17} />
                      <span>{ann.label}</span>
                    </span>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => onCreateEventForDate(selection.day.dateStr)}
              className="cookie-btn mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#FFA495] px-5 py-2 text-[13px] font-extrabold text-[#4B362A]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.6} />
              <span>为这一天写一篇手账</span>
            </button>
          </ScrapbookCard>
        ) : (
          <ScrapbookCard
            variant={pickFrameVariant(`${viewYear}-${viewMonth}`)}
            tape={pickWashiVariant(`${viewYear}-${viewMonth}`)}
            tapeSize="md"
            tapePosition="top-center"
            className="flex flex-1 flex-col"
            innerClassName="flex flex-1 flex-col items-center justify-center px-5 py-6 text-center text-[13px] font-bold text-[#8A7060]"
          >
            点击上方日期记录这一天
          </ScrapbookCard>
        )}
      </section>
    </div>
  );
}
