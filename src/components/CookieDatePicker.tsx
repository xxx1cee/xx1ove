import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getChineseHolidayLabel } from '../utils/chineseHoliday';
import { addDaysStr, getTodayStr, toDateStr } from '../utils/dateUtils';
import { WashiTape } from './CuteIcons';

interface CookieDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (nextDate: string) => void;
  minDate?: string;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export function CookieDatePicker({
  value,
  onChange,
  minDate,
  placeholder = '选择日期',
  ariaLabel = '选择日期',
  className = '',
}: CookieDatePickerProps) {
  const todayStr = getTodayStr();
  const baseDate = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayStr;

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(() => Number(baseDate.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(baseDate.slice(5, 7)));
  const [mode, setMode] = useState<'days' | 'months' | 'years'>('days');
  const [yearPageStart, setYearPageStart] = useState(() => Number(baseDate.slice(0, 4)) - 5);

  const openPicker = () => {
    const target = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayStr;
    const y = Number(target.slice(0, 4));
    const m = Number(target.slice(5, 7));
    setViewYear(y);
    setViewMonth(m);
    setYearPageStart(y - 5);
    setMode('days');
    setOpen(true);
  };

  const days = useMemo(() => {
    const first = new Date(viewYear, viewMonth - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(viewYear, viewMonth, 0).getDate();
    const total = Math.ceil((offset + count) / 7) * 7;
    const startStr = addDaysStr(toDateStr(first), -offset);

    const list: Array<{
      dateStr: string;
      day: number;
      inMonth: boolean;
      isToday: boolean;
      disabled: boolean;
      holiday?: string;
    }> = [];

    for (let i = 0; i < total; i++) {
      const ds = addDaysStr(startStr, i);
      const [y, m, d] = ds.split('-').map(Number);
      list.push({
        dateStr: ds,
        day: d,
        inMonth: y === viewYear && m === viewMonth,
        isToday: ds === todayStr,
        disabled: Boolean(minDate && ds < minDate),
        holiday: getChineseHolidayLabel(ds),
      });
    }
    return list;
  }, [viewYear, viewMonth, todayStr, minDate]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth() + 1);
  };

  const handlePickDay = (dateStr: string) => {
    onChange(dateStr);
    setOpen(false);
  };

  const displayStr = value ? value.replace(/-/g, '.') : placeholder;

  return (
    <>
      <button
        type="button"
        onClick={openPicker}
        aria-label={ariaLabel}
        className={`cookie-input flex w-full cursor-pointer items-center justify-between gap-2 rounded-[14px] px-3 py-2 text-left text-[13px] font-bold hover:bg-[#FFF9EC] ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 truncate font-journal-num text-[#4B362A]">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#E26255]" strokeWidth={2.3} />
          <span>{displayStr}</span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8A7060]" strokeWidth={2.3} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/45 px-4 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="迷你日历选盘"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cookie-card animate-fade-up relative w-full max-w-[336px] rounded-[24px] p-4"
          >
            <WashiTape variant="peach" size="sm" position="top-center" />

            {/* 顶部切换条 */}
            <div className="mb-3 flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  if (mode === 'days') shiftMonth(-1);
                  else if (mode === 'months') setViewYear((y) => y - 1);
                  else setYearPageStart((s) => s - 12);
                }}
                aria-label="上一页"
                className="cookie-btn-soft flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#FFE38D] text-[#4B362A]"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2.6} />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (mode === 'days') setMode('months');
                  else if (mode === 'months') {
                    setYearPageStart(viewYear - 5);
                    setMode('years');
                  } else setMode('days');
                }}
                className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FDECE8] px-3.5 py-1 font-journal-num text-[14px] font-black text-[#4B362A]"
              >
                {mode === 'days' && (
                  <>
                    <span>{viewYear}年</span>
                    <span className="text-[#E26255]">{viewMonth}月</span>
                  </>
                )}
                {mode === 'months' && <span>{viewYear}年</span>}
                {mode === 'years' && (
                  <span>
                    {yearPageStart} — {yearPageStart + 11}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={2.5} />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (mode === 'days') shiftMonth(1);
                  else if (mode === 'months') setViewYear((y) => y + 1);
                  else setYearPageStart((s) => s + 12);
                }}
                aria-label="下一页"
                className="cookie-btn-soft flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#FFE38D] text-[#4B362A]"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2.6} />
              </button>
            </div>

            {mode === 'days' && (
              <>
                <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[10.5px] font-extrabold text-[#8A7060]">
                  {WEEKDAYS.map((w, idx) => (
                    <span key={w} className={idx >= 5 ? 'text-[#E26255]' : ''}>
                      {w}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {days.map((cell) => {
                    const isPicked = cell.dateStr === value;
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        disabled={cell.disabled}
                        onClick={() => handlePickDay(cell.dateStr)}
                        className={`flex aspect-square flex-col items-center justify-center rounded-[10px] border transition ${
                          cell.disabled
                            ? 'cursor-not-allowed border-transparent bg-transparent text-[#D6C8B8]'
                            : isPicked
                              ? 'border-[1.8px] border-[#4B362A] bg-[#FF9A8B] font-black text-[#4B362A] shadow-[0_2px_0_#4B362A]'
                              : cell.isToday
                                ? 'border-[1.5px] border-[#4B362A] bg-[#FFF7D6] font-extrabold text-[#E26255]'
                                : cell.inMonth
                                  ? 'border-[#EADCCB] bg-[#FFFDF8] font-bold text-[#4B362A] hover:bg-[#FFF7E6]'
                                  : 'border-transparent bg-transparent text-[#C7B8A7]'
                        }`}
                      >
                        <span className="font-journal-num text-[12px] leading-none">
                          {cell.day}
                        </span>
                        {cell.holiday && !cell.disabled && (
                          <span
                            className={`mt-0.5 max-w-full truncate px-0.5 text-[7.5px] font-bold leading-none ${
                              isPicked ? 'text-[#4B362A]' : 'text-[#D86557]'
                            }`}
                          >
                            {cell.holiday}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {mode === 'months' && (
              <div className="grid grid-cols-4 gap-2 py-1">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setViewMonth(m);
                      setMode('days');
                    }}
                    className={`cookie-btn-soft rounded-xl py-2.5 text-[13px] font-extrabold ${
                      m === viewMonth
                        ? 'bg-[#FF9A8B] text-[#4B362A]'
                        : 'bg-[#FFFDF8] text-[#5B4539]'
                    }`}
                  >
                    {m}月
                  </button>
                ))}
              </div>
            )}

            {mode === 'years' && (
              <div className="grid grid-cols-3 gap-2 py-1">
                {Array.from({ length: 12 }, (_, i) => yearPageStart + i).map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => {
                      setViewYear(yr);
                      setMode('months');
                    }}
                    className={`cookie-btn-soft rounded-xl py-2 font-journal-num text-[13px] font-extrabold ${
                      yr === viewYear
                        ? 'bg-[#FF9A8B] text-[#4B362A]'
                        : 'bg-[#FFFDF8] text-[#5B4539]'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between border-t-2 border-dashed border-[#EADCCB] pt-2.5">
              <button
                type="button"
                disabled={Boolean(minDate && todayStr < minDate)}
                onClick={() => handlePickDay(todayStr)}
                className="cookie-btn-soft rounded-full bg-[#FFECC7] px-3 py-1 text-[11.5px] font-extrabold text-[#4B362A] disabled:opacity-40"
              >
                选今天
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold text-[#8A7060] hover:text-[#4B362A]"
              >
                <X className="h-3.5 w-3.5" />
                <span>关闭</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
