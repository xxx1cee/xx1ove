import { useEffect, useMemo, useState } from 'react';
import type { JournalEvent, QuickNote } from '../types/models';
import {
  CutePushpinIcon,
  ScrapbookCard,
  WASHI_TRIO,
  WavyRule,
} from './CuteIcons';
import { EventMediaImage } from './EventMediaImage';
import { PhotoLightbox } from './PhotoLightbox';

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

      {/* 手机端全屏原图 / 相纸框大图查看（支持左右滑切图、双指缩放与跳回事件） */}
      {activeItem && viewerIndex !== null && (
        <PhotoLightbox
          mediaIds={filteredItems.map((it) => it.mediaId)}
          currentIndex={viewerIndex}
          titles={filteredItems.map((it) =>
            it.location ? `${it.title} · ${it.location}` : it.title,
          )}
          captions={filteredItems.map((it) => it.caption)}
          dates={filteredItems.map((it) => it.dateStr.replace(/-/g, '.'))}
          actionLabel={activeItem.eventId ? '翻开手账' : undefined}
          onAction={(idx) => {
            const targetId = filteredItems[idx]?.eventId;
            if (!targetId) return;
            setViewerIndex(null);
            onOpenEventDetail(targetId);
          }}
          onIndexChange={setViewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}
    </div>
  );
}
