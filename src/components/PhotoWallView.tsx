import { ArrowRight, ChevronLeft, ChevronRight, MapPin, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { JournalEvent, QuickNote } from '../types/models';
import {
  CutePushpinIcon,
  ScrapbookCard,
  WASHI_TRIO,
  WavyRule,
} from './CuteIcons';
import { EventMediaImage } from './EventMediaImage';

interface PhotoWallItem {
  key: string;
  mediaId: string;
  dateStr: string; // YYYY-MM-DD
  year: string; // YYYY
  monthKey: string; // YYYY-MM
  month: number; // 1..12
  caption: string;
  title: string;
  location?: string;
  eventId?: string;
}

interface PhotoWallViewProps {
  events: JournalEvent[];
  notes: QuickNote[];
  onOpenEventDetail: (eventId: string) => void;
}

export function PhotoWallView({
  events,
  notes,
  onOpenEventDetail,
}: PhotoWallViewProps) {
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const items = useMemo<PhotoWallItem[]>(() => {
    const list: PhotoWallItem[] = [];

    for (const ev of events) {
      const ids =
        ev.mediaIds.length > 0
          ? ev.mediaIds
          : ev.coverMediaId
            ? [ev.coverMediaId]
            : [];
      for (const mid of ids) {
        const note = ev.photoNotes?.[mid]?.trim();
        list.push({
          key: `ev_${ev.id}_${mid}`,
          mediaId: mid,
          dateStr: ev.startDate,
          year: ev.startDate.slice(0, 4),
          monthKey: ev.startDate.slice(0, 7),
          month: Number(ev.startDate.slice(5, 7)),
          caption: note || ev.summary || ev.title,
          title: ev.title,
          location: ev.location,
          eventId: ev.id,
        });
      }
    }

    for (const n of notes) {
      if (!n.photoMediaId) continue;
      const d = new Date(n.createdAt);
      const y = String(d.getFullYear());
      const m = d.getMonth() + 1;
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      list.push({
        key: `nt_${n.id}_${n.photoMediaId}`,
        mediaId: n.photoMediaId,
        dateStr,
        year: y,
        monthKey: dateStr.slice(0, 7),
        month: m,
        caption: n.content || '随笔瞬间',
        title: '随笔便利贴',
      });
    }

    return list.sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  }, [events, notes]);

  // 与事件页完全一致的「年份 → 月份」两级结构
  const yearGroups = useMemo(() => {
    const yMap = new Map<
      string,
      {
        year: string;
        totalCount: number;
        monthsMap: Map<string, { monthKey: string; month: number; items: PhotoWallItem[] }>;
      }
    >();

    for (const it of items) {
      let yg = yMap.get(it.year);
      if (!yg) {
        yg = { year: it.year, totalCount: 0, monthsMap: new Map() };
        yMap.set(it.year, yg);
      }
      yg.totalCount += 1;
      let mg = yg.monthsMap.get(it.monthKey);
      if (!mg) {
        mg = { monthKey: it.monthKey, month: it.month, items: [] };
        yg.monthsMap.set(it.monthKey, mg);
      }
      mg.items.push(it);
    }

    return Array.from(yMap.values())
      .sort((a, b) => b.year.localeCompare(a.year))
      .map((yg) => ({
        year: yg.year,
        totalCount: yg.totalCount,
        months: Array.from(yg.monthsMap.values()).sort((a, b) =>
          b.monthKey.localeCompare(a.monthKey),
        ),
      }));
  }, [items]);

  const activeYearGroup = useMemo(
    () => yearGroups.find((y) => y.year === selectedYear),
    [yearGroups, selectedYear],
  );

  useEffect(() => {
    if (selectedYear !== 'all' && !yearGroups.some((y) => y.year === selectedYear)) {
      setSelectedYear('all');
      setSelectedMonth('all');
    }
  }, [yearGroups, selectedYear]);

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (selectedYear !== 'all' && it.year !== selectedYear) return false;
      if (selectedMonth !== 'all' && it.monthKey !== selectedMonth) return false;
      return true;
    });
  }, [items, selectedYear, selectedMonth]);

  const visibleMonthGroups = useMemo(() => {
    const map = new Map<string, PhotoWallItem[]>();
    for (const it of filteredItems) {
      const arr = map.get(it.monthKey);
      if (arr) arr.push(it);
      else map.set(it.monthKey, [it]);
    }
    return Array.from(map.entries()).map(([monthKey, groupItems]) => {
      const [y, m] = monthKey.split('-');
      return {
        monthKey,
        label: `${y}年 ${Number(m)}月`,
        items: groupItems,
      };
    });
  }, [filteredItems]);

  const flatIndexMap = useMemo(() => {
    const m = new Map<string, number>();
    filteredItems.forEach((it, i) => m.set(it.key, i));
    return m;
  }, [filteredItems]);

  const activeItem = viewerIndex !== null ? filteredItems[viewerIndex] : null;

  let runningPinIndex = 0;

  return (
    <div className="space-y-3.5 px-4 pt-1">
      {/* 与事件页一致的时间筛选条（全部 / 年份 + 展开月份） */}
      {yearGroups.length > 0 && (
        <div>
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setSelectedYear('all');
                setSelectedMonth('all');
              }}
              className={`cookie-btn-sm flex shrink-0 flex-col items-center justify-center rounded-[15px] px-3.5 py-1.5 leading-none ${
                selectedYear === 'all'
                  ? 'bg-[#FFA495] text-[#4B362A]'
                  : 'bg-[#FFFDF9] text-[#5B4539]'
              }`}
            >
              <span className="text-[12px] font-extrabold">全部</span>
              <span
                className={`mt-1 font-journal-num text-[9.5px] font-black ${
                  selectedYear === 'all' ? 'text-[#FFF9EC]' : 'text-[#DF7A6F]'
                }`}
              >
                {items.length} 张
              </span>
            </button>

            {yearGroups.map((yg) => {
              const isSelected = selectedYear === yg.year;
              return (
                <button
                  key={yg.year}
                  type="button"
                  onClick={() => {
                    setSelectedYear(yg.year);
                    setSelectedMonth('all');
                  }}
                  className={`cookie-btn-sm flex shrink-0 flex-col items-center justify-center rounded-[15px] px-3.5 py-1.5 leading-none ${
                    isSelected
                      ? 'bg-[#FFA495] text-[#4B362A]'
                      : 'bg-[#FFFDF9] text-[#5B4539]'
                  }`}
                >
                  <span className="font-journal-num text-[12px] font-extrabold">
                    {yg.year}年
                  </span>
                  <span
                    className={`mt-1 font-journal-num text-[9.5px] font-black ${
                      isSelected ? 'text-[#FFF9EC]' : 'text-[#C88450]'
                    }`}
                  >
                    {yg.totalCount} 张
                  </span>
                </button>
              );
            })}
          </div>

          {activeYearGroup && (
            <div className="no-scrollbar animate-fade-up mt-1.5 flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedMonth('all')}
                className={`cookie-btn-soft shrink-0 rounded-full px-3 py-1 text-[11.5px] font-extrabold ${
                  selectedMonth === 'all'
                    ? 'bg-[#FFE38D] text-[#4B362A]'
                    : 'bg-[#FFFDF9] text-[#7D6658]'
                }`}
              >
                全年
              </button>
              {activeYearGroup.months.map((mg) => (
                <button
                  key={mg.monthKey}
                  type="button"
                  onClick={() => setSelectedMonth(mg.monthKey)}
                  className={`cookie-btn-soft inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11.5px] font-extrabold ${
                    selectedMonth === mg.monthKey
                      ? 'bg-[#FFE38D] text-[#4B362A]'
                      : 'bg-[#FFFDF9] text-[#7D6658]'
                  }`}
                >
                  <span>{mg.month}月</span>
                  <span className="font-journal-num text-[10px] text-[#D96857]">
                    {mg.items.length}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 居中对称间距的照片回忆计数 */}
      <div className="flex items-baseline gap-1.5 text-[12.5px] font-extrabold text-[#6E5647]">
        <span>共收集</span>
        <span className="journal-tilt-num text-[22px]">
          {filteredItems.length}
        </span>
        <span>张照片回忆</span>
      </div>

      {filteredItems.length === 0 ? (
        <ScrapbookCard
          variant="stitch"
          tape="sky"
          tapeSize="md"
          className="mt-4"
          innerClassName="px-6 py-12 text-center"
        >
          <p className="text-[14.5px] font-extrabold text-[#4B362A]">
            还没有照片回忆
          </p>
        </ScrapbookCard>
      ) : (
        <div className="space-y-6">
          {visibleMonthGroups.map((group) => (
            <section key={group.monthKey} className="space-y-3.5">
              <div className="flex items-center gap-2.5 px-0.5">
                <span className="rounded-full border-[1.4px] border-[#DFCAB4] bg-[#FFF4D6] px-2.5 py-0.5 font-journal-num text-[12px] font-black text-[#5A4032]">
                  {group.label}
                </span>
                <WavyRule color="#E2CEB7" className="h-[8px] flex-1" />
                <span className="font-journal-num text-[11px] font-bold text-[#9A8170]">
                  {group.items.length} 张
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-1">
                {group.items.map((item, idx) => {
                  const isEven = idx % 2 === 0;
                  const tiltCls = isEven
                    ? '-rotate-[0.9deg] hover:rotate-0'
                    : 'rotate-[0.9deg] hover:rotate-0';
                  const flatIdx = flatIndexMap.get(item.key) ?? 0;
                  const pinVariant = WASHI_TRIO[runningPinIndex % WASHI_TRIO.length];
                  runningPinIndex += 1;

                  return (
                    <div key={item.key} className="relative pt-1.5">
                      {/* 照片角上手绘彩色小图钉 */}
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute -top-2 z-20 ${
                          isEven ? 'left-2' : 'right-2'
                        }`}
                      >
                        <CutePushpinIcon
                          variant={pinVariant}
                          tilt={isEven ? 'left' : 'right'}
                          className="h-6 w-6"
                        />
                      </span>

                      <button
                        type="button"
                        onClick={() => setViewerIndex(flatIdx)}
                        className={`group flex w-full cursor-pointer flex-col rounded-[16px] border-[1.6px] border-[#D3BC9F] bg-[#FFFDF9] p-2 pb-2.5 text-left shadow-[0_3.5px_0_#E6D3BE,0_6px_14px_rgba(105,76,52,0.07)] transition duration-200 hover:-translate-y-0.5 ${tiltCls}`}
                      >
                        <div className="aspect-[4/4.2] w-full overflow-hidden rounded-[11px] bg-[#F5EBDC]">
                          <EventMediaImage
                            mediaId={item.mediaId}
                            variant="thumb"
                            alt={item.title}
                            compactFallback
                            className="transition-transform duration-300 group-hover:scale-[1.04]"
                          />
                        </div>

                        <div className="mt-2 px-0.5">
                          <p className="line-clamp-1 text-[12px] font-extrabold text-[#4B362A]">
                            {item.caption}
                          </p>
                          <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] font-bold text-[#9A8170]">
                            <span className="font-journal-num">
                              {item.dateStr.slice(5).replace('-', '.')}
                            </span>
                            <span className="truncate">{item.title}</span>
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* 大图查看弹层（支持一键跳回所属事件） */}
      {activeItem && viewerIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#2A1F18]/88 px-4 py-6 backdrop-blur-sm"
          onClick={() => setViewerIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label="照片回忆大图查看"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-up w-full max-w-[380px] rounded-[24px] border-[2px] border-[#DFCAB4] bg-[#FFFDF9] p-3 pb-4 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="font-journal-num text-[12px] font-extrabold text-[#7D6658]">
                {activeItem.dateStr.replace(/-/g, '.')} · {viewerIndex + 1}/{filteredItems.length}
              </span>
              <button
                type="button"
                onClick={() => setViewerIndex(null)}
                aria-label="关闭大图"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#FAF1E4] text-[#4B362A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative overflow-hidden rounded-[16px] bg-[#F5EBDC]">
              <EventMediaImage
                mediaId={activeItem.mediaId}
                variant="full"
                alt={activeItem.title}
                className="max-h-[54vh] min-h-[220px] w-full bg-[#2B2019] object-contain"
                compactFallback
              />

              {filteredItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setViewerIndex(
                        (viewerIndex - 1 + filteredItems.length) % filteredItems.length,
                      )
                    }
                    aria-label="上一张"
                    className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#FFFDF9]/90 text-[#4B362A] shadow"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setViewerIndex((viewerIndex + 1) % filteredItems.length)
                    }
                    aria-label="下一张"
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#FFFDF9]/90 text-[#4B362A] shadow"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>

            <div className="mt-3 space-y-2 px-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-black text-[#4B362A]">
                    {activeItem.title}
                  </div>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#70584A]">
                    {activeItem.caption}
                  </p>
                </div>
                {activeItem.location && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#FFF9EC] px-2 py-0.5 text-[10.5px] font-bold text-[#7D6658]">
                    <MapPin className="h-3 w-3 text-[#E26255]" />
                    <span>{activeItem.location}</span>
                  </span>
                )}
              </div>

              {activeItem.eventId && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = activeItem.eventId!;
                    setViewerIndex(null);
                    onOpenEventDetail(targetId);
                  }}
                  className="cookie-btn-sm mt-1 flex w-full items-center justify-center gap-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                >
                  <span>翻开这篇手账</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.6} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
