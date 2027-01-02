import {
  ArrowLeft,
  Heart,
  Images,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AuthorStamp, PartnerUpdatesCard } from '../components/CollabWidgets';
import {
  AnniversaryBadgeIcon,
  CARD_FRAMES,
  PhotoWaveBottom,
  ScrapbookCard,
  WASHI_TRIO,
  WavyRule,
} from '../components/CuteIcons';
import { EventMediaImage } from '../components/EventMediaImage';
import { JournalSwitcherPill } from '../components/JournalSwitcherPill';
import { NotesStreamView } from '../components/NotesStreamView';
import { PhotoWallView } from '../components/PhotoWallView';
import { createT } from '../i18n';
import { getAnniversaryColorPreset } from '../storage/db';
import type {
  ActivityTargetType,
  AppSettings,
  JournalBook,
  JournalEvent,
  PartnerActivity,
  QuickNote,
} from '../types/models';
import {
  formatDateRange,
  getAnniversaryBannerDisplay,
  groupEventsByYear,
} from '../utils/dateUtils';
import { useIsDarkTheme } from '../utils/useIsDarkTheme';

type EventsSubMode = 'events' | 'notes' | 'photos';

interface EventsPageProps {
  events: JournalEvent[];
  notes: QuickNote[];
  activities: PartnerActivity[];
  currentUserId: string;
  settings: AppSettings;
  activeJournal: JournalBook;
  journalEventCounts: Record<string, number>;
  lockedBookIds?: Set<string>;
  focusNoteId?: string | null;
  onConsumeFocusNoteId?: () => void;
  syncBusy?: boolean;
  onSyncNow?: () => void;
  resolveActivityItem: (
    targetType: ActivityTargetType,
    targetId: string,
  ) => {
    likedByMe: boolean;
    likeCount: number;
    commentCount: number;
    exists: boolean;
  };
  onOpenActivityTarget: (act: PartnerActivity) => void;
  onToggleActivityLike: (act: PartnerActivity) => Promise<void>;
  onQuickActivityComment: (act: PartnerActivity, text: string) => Promise<void>;
  onMarkAllActivitiesRead: () => Promise<void>;
  onSelectEvent: (eventId: string) => void;
  onCreateEvent: () => void;
  onSaveNote: (note: QuickNote) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onToggleNoteLike: (note: QuickNote) => Promise<void>;
  onAddNoteComment: (note: QuickNote, text: string) => Promise<void>;
  onDeleteNoteComment: (note: QuickNote, commentId: string) => Promise<void>;
  onOpenBannerManager: () => void;
  onSwitchJournal: (journalId: string) => Promise<void>;
  onSwitchToProfile: () => void;
  onBack?: () => void;
}

export function EventsPage({
  events,
  notes,
  activities,
  currentUserId,
  settings,
  activeJournal,
  journalEventCounts,
  lockedBookIds,
  focusNoteId,
  onConsumeFocusNoteId,
  syncBusy,
  onSyncNow,
  resolveActivityItem,
  onOpenActivityTarget,
  onToggleActivityLike,
  onQuickActivityComment,
  onMarkAllActivitiesRead,
  onSelectEvent,
  onCreateEvent,
  onSaveNote,
  onDeleteNote,
  onToggleNoteLike,
  onAddNoteComment,
  onDeleteNoteComment,
  onOpenBannerManager,
  onSwitchJournal,
  onSwitchToProfile,
  onBack,
}: EventsPageProps) {
  const [subMode, setSubMode] = useState<EventsSubMode>('events');
  const [noteComposerOpen, setNoteComposerOpen] = useState(false);
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [activeMonthKey, setActiveMonthKey] = useState<string>('');
  const [railExpanded, setRailExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const monthElRefs = useRef<Record<string, HTMLElement | null>>({});
  const yearElRefs = useRef<Record<string, HTMLElement | null>>({});
  const manualScrollLockUntilRef = useRef<number>(0);
  const isDark = useIsDarkTheme();
  const t = createT(settings.language);
  const partnerInfo = settings.accountSpace?.partner;
  const isSyncedPartner = Boolean(
    partnerInfo &&
      settings.accountSpace?.cloudSync?.token &&
      settings.accountSpace?.cloudSync?.coupleId,
  );

  useEffect(() => {
    if (focusNoteId) {
      setSubMode('notes');
    }
  }, [focusNoteId]);

  const featuredBanners = useMemo(() => {
    const ids = Array.isArray(settings.featuredBannerIds)
      ? settings.featuredBannerIds
      : settings.featuredBannerId
        ? [settings.featuredBannerId]
        : settings.anniversaries[0]
          ? [settings.anniversaries[0].id]
          : [];

    return ids
      .slice(0, 3)
      .map((id) => settings.anniversaries.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a))
      .map((target) => ({
        id: target.id,
        icon: target.icon,
        colorPreset: getAnniversaryColorPreset(target.color, isDark),
        ...getAnniversaryBannerDisplay(target),
      }));
  }, [settings, isDark]);

  // 仅在完全没有任何纪念日时显示快捷引导；若用户已有纪念日并主动选了「不显示」，则彻底隐藏顶部纪念日胶囊
  const showEmptyAddBanner = settings.anniversaries.length === 0;

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredEvents = useMemo(() => {
    if (!normalizedSearch) return events;
    return events.filter((ev) => {
      const notesJoined = ev.photoNotes
        ? Object.values(ev.photoNotes).join(' ')
        : '';
      const haystack = `${ev.title} ${ev.summary} ${ev.content} ${ev.location ?? ''} ${ev.calendarLabel ?? ''} ${notesJoined}`.toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [events, normalizedSearch]);

  const yearGroups = useMemo(
    () => groupEventsByYear(filteredEvents),
    [filteredEvents],
  );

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

  const visibleYearGroups = useMemo(() => {
    if (selectedYear === 'all') return yearGroups;
    return yearGroups
      .filter((yg) => yg.year === selectedYear)
      .map((yg) => ({
        ...yg,
        months:
          selectedMonth === 'all'
            ? yg.months
            : yg.months.filter((m) => m.monthKey === selectedMonth),
      }))
      .filter((yg) => yg.months.length > 0);
  }, [yearGroups, selectedYear, selectedMonth]);

  useEffect(() => {
    const monthKeys = visibleYearGroups.flatMap((yg) => yg.months.map((m) => m.monthKey));
    if (monthKeys.length === 0) {
      setActiveMonthKey('');
      return;
    }

    const updateActiveFromScroll = () => {
      if (Date.now() < manualScrollLockUntilRef.current) {
        return;
      }

      // 滚动到页面最底部时，直接对应到最后一个月份（解决最下方月份无法滚动到顶部锚点的问题）
      const docHeight = document.documentElement.scrollHeight;
      const reachedBottom = window.scrollY + window.innerHeight >= docHeight - 36;
      if (reachedBottom && window.scrollY > 10) {
        setActiveMonthKey(monthKeys[monthKeys.length - 1]);
        return;
      }

      const anchorY = Math.min(200, Math.max(130, window.innerHeight * 0.25));
      let current = monthKeys[0];
      for (const key of monthKeys) {
        const el = monthElRefs.current[key];
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= anchorY) {
          current = key;
        } else {
          break;
        }
      }
      setActiveMonthKey(current);
    };

    updateActiveFromScroll();
    window.addEventListener('scroll', updateActiveFromScroll, { passive: true });
    window.addEventListener('resize', updateActiveFromScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateActiveFromScroll);
      window.removeEventListener('resize', updateActiveFromScroll);
    };
  }, [visibleYearGroups]);

  const scrollToMonth = (monthKey: string) => {
    const target = monthElRefs.current[monthKey];
    if (target) {
      manualScrollLockUntilRef.current = Date.now() + 750;
      setActiveMonthKey(monthKey);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const scrollToYear = (year: string) => {
    const target = yearElRefs.current[year];
    if (target) {
      const firstMonth = visibleYearGroups.find((y) => y.year === year)?.months[0];
      manualScrollLockUntilRef.current = Date.now() + 750;
      if (firstMonth) setActiveMonthKey(firstMonth.monthKey);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectYearPill = (year: string) => {
    setSelectedYear(year);
    setSelectedMonth('all');
  };

  let runningCardIndex = 0;

  return (
    <div className="min-h-dvh pb-32">
      {/* 顶部栏：支持不显示纪念日，或同时展示 1~3 个纪念日胶囊 */}
      <header className="space-y-2 px-4 pb-2 pt-safe">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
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

            {featuredBanners.length === 1 ? (
              <button
                type="button"
                onClick={onOpenBannerManager}
                aria-label="点击管理或切换顶部纪念日与倒数日"
                style={{
                  backgroundColor: featuredBanners[0].colorPreset.bg,
                  borderColor: featuredBanners[0].colorPreset.border,
                  boxShadow: `0 2.5px 0 ${featuredBanners[0].colorPreset.shadow}`,
                }}
                className="inline-flex min-h-[34px] min-w-0 cursor-pointer items-center gap-1.5 rounded-full border-[1.7px] px-3 py-1 text-[11.5px] font-extrabold text-[#4B362A] transition active:translate-y-0.5"
              >
                <AnniversaryBadgeIcon icon={featuredBanners[0].icon} size={17} />
                <span className="truncate">{featuredBanners[0].prefix}</span>
                {!featuredBanners[0].isToday && (
                  <>
                    <span
                      className="font-journal-num text-[14px] font-black"
                      style={{ color: featuredBanners[0].colorPreset.text }}
                    >
                      {featuredBanners[0].days}
                    </span>
                    <span className="shrink-0">{featuredBanners[0].suffix}</span>
                  </>
                )}
              </button>
            ) : featuredBanners.length === 0 && showEmptyAddBanner ? (
              <button
                type="button"
                onClick={onOpenBannerManager}
                aria-label="点击添加纪念日"
                style={{
                  backgroundColor: getAnniversaryColorPreset('peach', isDark).bg,
                  borderColor: getAnniversaryColorPreset('peach', isDark).border,
                  boxShadow: `0 2.5px 0 ${getAnniversaryColorPreset('peach', isDark).shadow}`,
                }}
                className="inline-flex min-h-[34px] min-w-0 cursor-pointer items-center gap-1.5 rounded-full border-[1.7px] px-3 py-1 text-[11.5px] font-extrabold text-[#4B362A] transition active:translate-y-0.5"
              >
                <AnniversaryBadgeIcon icon="💕" size={17} />
                <span className="truncate">{t('addAnniversaryBanner')}</span>
              </button>
            ) : (
              <span className="truncate text-[17px] font-black tracking-tight text-[#4B362A]">
                {activeJournal.name}
              </span>
            )}
          </div>

          <JournalSwitcherPill
            journals={settings.journals}
            activeJournal={activeJournal}
            journalEventCounts={journalEventCounts}
            lockedBookIds={lockedBookIds}
            onSwitchJournal={onSwitchJournal}
            onManageJournals={onSwitchToProfile}
          />
        </div>

        {/* 同时展示 2~3 个纪念日/倒数日时整齐排布 */}
        {featuredBanners.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {featuredBanners.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={onOpenBannerManager}
                style={{
                  backgroundColor: b.colorPreset.bg,
                  borderColor: b.colorPreset.border,
                  boxShadow: `0 2px 0 ${b.colorPreset.shadow}`,
                }}
                className="inline-flex min-h-[30px] max-w-full cursor-pointer items-center gap-1 rounded-full border-[1.5px] px-2.5 py-0.5 text-[11px] font-extrabold text-[#4B362A] transition active:translate-y-0.5"
              >
                <AnniversaryBadgeIcon icon={b.icon} size={14} />
                <span className="truncate">{b.prefix}</span>
                {!b.isToday && (
                  <>
                    <span
                      className="font-journal-num text-[13px] font-black"
                      style={{ color: b.colorPreset.text }}
                    >
                      {b.days}
                    </span>
                    <span className="shrink-0">{b.suffix}</span>
                  </>
                )}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* 顶部分段轻切换：事件 | 随笔 | 照片墙 */}
      <div className="px-4 pb-2 pt-0.5">
        <div className="inline-grid w-full grid-cols-3 gap-1 rounded-[16px] border-[1.6px] border-[#DFCAB4] bg-[#FAF2E5] p-1">
          {(
            [
              ['events', t('segEvents')],
              ['notes', t('segNotes')],
              ['photos', t('segPhotos')],
            ] as const
          ).map(([key, label]) => {
            const active = subMode === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSubMode(key)}
                className={`cursor-pointer rounded-[12px] py-1.5 text-[12.5px] font-extrabold transition ${
                  active
                    ? 'border-[1.5px] border-[#5A4032] bg-[#FFFDF9] text-[#4B362A] shadow-[0_2px_0_#5A4032]'
                    : 'border-[1.5px] border-transparent text-[#856B5B] hover:text-[#4B362A]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {subMode === 'notes' ? (
        <NotesStreamView
          notes={notes}
          activeJournalId={activeJournal.id}
          currentUserId={currentUserId}
          partnerNickname={partnerInfo?.nickname}
          focusNoteId={focusNoteId}
          onConsumeFocusNoteId={onConsumeFocusNoteId}
          composerOpen={noteComposerOpen}
          onToggleComposer={setNoteComposerOpen}
          onSaveNote={onSaveNote}
          onDeleteNote={onDeleteNote}
          onToggleNoteLike={onToggleNoteLike}
          onAddNoteComment={onAddNoteComment}
          onDeleteNoteComment={onDeleteNoteComment}
        />
      ) : subMode === 'photos' ? (
        <PhotoWallView
          events={events}
          notes={notes}
          onOpenEventDetail={onSelectEvent}
        />
      ) : (
        <>
      {/* 首页伴侣最近更新动态卡：点击直达查看，支持直接点赞与快捷评论 */}
      {(isSyncedPartner || activities.length > 0) && (
        <div className="px-4 pb-2 pt-1">
          <PartnerUpdatesCard
            activities={activities}
            currentUserId={currentUserId}
            partnerNickname={partnerInfo?.nickname}
            isSyncedPartner={isSyncedPartner}
            syncBusy={syncBusy}
            resolveItemInteraction={resolveActivityItem}
            onSyncNow={onSyncNow}
            onOpenTarget={onOpenActivityTarget}
            onToggleLike={onToggleActivityLike}
            onQuickComment={onQuickActivityComment}
            onMarkAllRead={onMarkAllActivitiesRead}
          />
        </div>
      )}

      {/* 顶部筛选：年份按钮下方带异色小字篇数 + 轻量搜索入口 */}
      {(events.length > 0 || searchOpen) && (
        <div className="px-4 pb-2 pt-1">
          <div className="flex items-center gap-2">
            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => handleSelectYearPill('all')}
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
                  {filteredEvents.length} 篇
                </span>
              </button>

              {yearGroups.map((yg) => {
                const isSelected = selectedYear === yg.year;
                return (
                  <button
                    key={yg.year}
                    type="button"
                    onClick={() => handleSelectYearPill(yg.year)}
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
                    {yg.totalCount} 篇
                  </span>
                </button>
              );
            })}
            </div>

            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => {
                  const next = !v;
                  if (!next) setSearchQuery('');
                  return next;
                });
              }}
              aria-label="搜索手账"
              className={`cookie-btn-sm mb-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] ${
                searchOpen || normalizedSearch
                  ? 'bg-[#FFE38D] text-[#4B362A]'
                  : 'bg-[#FFFDF9] text-[#6B5345]'
              }`}
            >
              <Search className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>

          {searchOpen && (
            <div className="animate-fade-up mt-1.5 flex items-center gap-2 rounded-[15px] border-[1.5px] border-[#DFCAB4] bg-[#FFFDF9] px-3 py-1.5 shadow-[0_2px_0_#EDE0D0]">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#9A8170]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索标题、正文、地点或照片备注..."
                className="min-w-0 flex-1 bg-transparent text-[12.5px] font-bold text-[#4B362A] outline-none placeholder:text-[#A69282]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="清空搜索"
                  className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#FAF1E4] text-[#7A6152]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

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
                    {mg.events.length}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 事件大卡片主体 */}
      <main className="pl-4 pr-7 pt-1">
        {visibleYearGroups.length === 0 ? (
          normalizedSearch ? (
            <div className="cookie-card-warm rounded-[22px] px-5 py-8 text-center">
              <p className="text-[13.5px] font-extrabold text-[#5B4539]">
                没有找到包含「{searchQuery.trim()}」的手账
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="cookie-btn-soft mt-3 rounded-full bg-[#FFFDF9] px-4 py-1.5 text-[12px] font-extrabold text-[#4B362A]"
              >
                清除搜索
              </button>
            </div>
          ) : (
          <ScrapbookCard
            variant="stitch"
            tape="peach"
            tapeSize="md"
            className="mx-1 mt-10"
            innerClassName="flex flex-col items-center px-6 py-12 text-center"
          >
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-[1.8px] border-[#C9AE93] bg-[#FFECC7] shadow-[0_3px_0_#E6D3BE]">
              <Heart className="h-6 w-6 fill-[#FF9A8B] text-[#5A4032]" strokeWidth={2.1} />
            </div>
            <h2 className="text-[16px] font-extrabold text-[#4B362A]">
              「{activeJournal.name}」还是空的
            </h2>
            <button
              type="button"
              onClick={onCreateEvent}
              className="cookie-btn mt-5 inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#FFA495] px-5 py-2 text-[13px] font-extrabold text-[#4B362A]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.6} />
              <span>记录第一个事件</span>
            </button>
          </ScrapbookCard>
          )
        ) : (
          <div className="space-y-8">
            {visibleYearGroups.map((yearGroup) => (
              <section
                key={yearGroup.year}
                ref={(el) => {
                  yearElRefs.current[yearGroup.year] = el;
                }}
                className="scroll-mt-4"
                aria-label={`${yearGroup.year}年回忆`}
              >
                {/* 焦糖奶油暖色年份标牌 + 可爱手绘波浪分隔线 */}
                <div className="mb-3.5 flex items-center gap-2.5 px-0.5">
                  <div className="inline-flex items-baseline gap-1 rounded-[14px] border-[1.7px] border-[#C9A67D] bg-[#FFECC7] px-3.5 py-1 shadow-[2px_2.5px_0_#E6CEAE]">
                    <span className="font-journal-num text-[16px] font-black text-[#4B362A]">
                      {yearGroup.year}
                    </span>
                    <span className="text-[11px] font-extrabold text-[#8A6142]">年</span>
                  </div>
                  <WavyRule color="#DEC7AE" className="h-[10px] flex-1" />
                  <span className="shrink-0 text-[11.5px] font-extrabold text-[#A87A56]">
                    {yearGroup.totalCount} 篇
                  </span>
                </div>

                {/* 该年份下的各个月份区块 */}
                <div className="space-y-7">
                  {yearGroup.months.map((group) => (
                    <div
                      key={group.monthKey}
                      ref={(el) => {
                        monthElRefs.current[group.monthKey] = el;
                      }}
                      className="scroll-mt-4"
                    >
                      {/* 月份波浪分隔头 */}
                      <div className="mb-4 flex items-center gap-2.5 px-1">
                        <span
                          className="text-[14.5px] font-black text-[#4B362A]"
                          style={{
                            background:
                              'linear-gradient(transparent 58%, rgba(255, 211, 182, 0.85) 58%)',
                            padding: '0 6px 1px',
                          }}
                        >
                          {group.month}月
                        </span>
                        <WavyRule color="#E8D8C6" className="h-[8px] flex-1" />
                        <span className="text-[11px] font-bold text-[#9A8170]">
                          {group.events.length} 篇
                        </span>
                      </div>

                      {/* 大卡片流：顺序轮换红(粉白)→蓝(蓝白)→黄(黄白)胶带与 4 种手账边框，保证相邻各不相同 */}
                      <div className="space-y-6">
                        {group.events.map((event) => {
                          const coverId = event.coverMediaId ?? event.mediaIds[0];
                          const photoCount = event.mediaIds.length;
                          const tapeVariant =
                            WASHI_TRIO[runningCardIndex % WASHI_TRIO.length];
                          const frameVariant =
                            CARD_FRAMES[runningCardIndex % CARD_FRAMES.length];
                          runningCardIndex += 1;

                          return (
                            <div key={event.id} className="relative pt-1">
                              <ScrapbookCard
                                variant={frameVariant}
                                tape={tapeVariant}
                                tapeSize="md"
                                tapePosition="top-center"
                                onClick={() => onSelectEvent(event.id)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    onSelectEvent(event.id);
                                  }
                                }}
                                className="group min-h-[378px] cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                                innerClassName="flex flex-col overflow-hidden rounded-[21px]"
                              >
                                <div className="relative h-[244px] w-full shrink-0 overflow-hidden bg-[#FFFDF9]">
                                  <div className="absolute inset-x-0 bottom-[2px] top-0 overflow-hidden bg-[#F5EBDC]">
                                    <EventMediaImage
                                      mediaId={coverId}
                                      variant="thumb"
                                      alt={event.title}
                                      accentColor={event.accentColor}
                                      fallbackText={formatDateRange(
                                        event.startDate,
                                        event.endDate,
                                      )}
                                      className="block will-change-transform transition-transform duration-500 group-hover:scale-[1.03]"
                                    />
                                  </div>

                                  {photoCount > 1 && (
                                    <span className="absolute right-3 top-3 z-[7] inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#C9AE93] bg-[#FFFDF9]/95 px-2.5 py-0.5 text-[11px] font-extrabold text-[#4B362A] shadow-[0_2px_0_rgba(120,88,62,0.18)]">
                                      <Images className="h-3 w-3 text-[#E26255]" />
                                      <span>{photoCount}</span>
                                    </span>
                                  )}

                                  {event.location && (
                                    <span className="absolute bottom-4 left-3 z-[7] inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#C9AE93] bg-[#FFF9EC]/95 px-2.5 py-0.5 text-[11px] font-bold text-[#4B362A] shadow-[0_2px_0_rgba(120,88,62,0.16)]">
                                      <MapPin className="h-3 w-3 text-[#E26255]" />
                                      <span>{event.location}</span>
                                    </span>
                                  )}

                                  <PhotoWaveBottom fill="#FFFDF9" />
                                </div>

                                <div className="flex flex-1 flex-col justify-center bg-[#FFFDF9] px-4 py-2.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <h3 className="truncate text-[16.5px] font-extrabold tracking-tight text-[#3D2B20]">
                                      {event.title}
                                    </h3>
                                    <span className="shrink-0 rounded-[9px] border-[1.4px] border-[#DFBE68] bg-[#FFF2BE] px-2 py-0.5 font-journal-num text-[11.5px] font-extrabold text-[#6E4D1B]">
                                      {formatDateRange(event.startDate, event.endDate)}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[#70584A]">
                                    {event.summary || event.content || '点开翻阅这段回忆'}
                                  </p>
                                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-dashed border-[#EFE5D7] pt-2">
                                    <AuthorStamp
                                      compact
                                      createdBy={event.createdBy}
                                      updatedBy={event.updatedBy}
                                      createdAt={event.createdAt}
                                      updatedAt={event.updatedAt}
                                      currentUserId={currentUserId}
                                      partnerNickname={partnerInfo?.nickname}
                                    />
                                    {((event.likes?.length ?? 0) > 0 ||
                                      (event.comments?.length ?? 0) > 0) && (
                                      <div className="flex shrink-0 items-center gap-2 font-journal-num text-[11px] font-extrabold text-[#8A7060]">
                                        {(event.likes?.length ?? 0) > 0 && (
                                          <span className="inline-flex items-center gap-0.5 text-[#D9594C]">
                                            <Heart className="h-3 w-3 fill-[#FF7A68] text-[#E26255]" />
                                            {event.likes?.length}
                                          </span>
                                        )}
                                        {(event.comments?.length ?? 0) > 0 && (
                                          <span className="inline-flex items-center gap-0.5">
                                            <MessageCircle className="h-3 w-3" />
                                            {event.comments?.length}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </ScrapbookCard>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* 右侧年月快速跳转条（已修复最底部月份点击与滑到底高亮同步） */}
      {visibleYearGroups.length > 0 && (
        <div className="pointer-events-none fixed inset-y-0 left-1/2 z-20 flex w-full max-w-[430px] -translate-x-1/2 items-center justify-end pr-1">
          <aside
            aria-label="年月快速跳转条"
            onMouseEnter={() => setRailExpanded(true)}
            onMouseLeave={() => setRailExpanded(false)}
            onClick={() => {
              if (!railExpanded) setRailExpanded(true);
            }}
            className={`pointer-events-auto no-scrollbar max-h-[54vh] overflow-y-auto border-[1.8px] border-[#C5A98D] bg-[#FFFDF9]/96 transition-all duration-200 ease-out ${
              railExpanded
                ? 'w-[106px] rounded-[20px] px-2.5 py-2.5 shadow-[0_4px_0_#DFCBB5]'
                : 'w-[22px] cursor-pointer rounded-full px-0.5 py-2.5 shadow-[0_2.5px_0_#E6D4C0]'
            }`}
          >
            {!railExpanded ? (
              <div className="flex flex-col items-center gap-2">
                {visibleYearGroups.map((yg) => (
                  <div key={yg.year} className="flex flex-col items-center gap-1.5">
                    <span className="font-journal-num text-[9px] font-black leading-none text-[#5A4032]">
                      {yg.year.slice(2)}
                    </span>
                    {yg.months.map((mg) => {
                      const isActive = activeMonthKey === mg.monthKey;
                      return (
                        <span
                          key={mg.monthKey}
                          className={`block rounded-full transition-all duration-200 ${
                            isActive
                              ? 'h-3.5 w-1.5 bg-[#E26255]'
                              : 'h-1.5 w-1.5 bg-[#D1BEAA]'
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-dashed border-[#DFCBB5] pb-1">
                  <span className="text-[10.5px] font-extrabold text-[#4B362A]">
                    快跳年月
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRailExpanded(false);
                    }}
                    aria-label="收起跳转条"
                    className="text-[10px] font-bold text-[#937B6C] hover:text-[#4B362A]"
                  >
                    收起
                  </button>
                </div>

                {visibleYearGroups.map((yg) => (
                  <div key={yg.year} className="space-y-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        scrollToYear(yg.year);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-1.5 py-0.5 text-left font-journal-num text-[12px] font-black text-[#4B362A] transition hover:bg-[#FFF7D6]"
                    >
                      <span>{yg.year}年</span>
                      <span className="text-[10px] font-bold text-[#C88450]">
                        {yg.totalCount}
                      </span>
                    </button>

                    <div className="space-y-0.5 pl-1">
                      {yg.months.map((mg) => {
                        const isActive = activeMonthKey === mg.monthKey;
                        return (
                          <button
                            key={mg.monthKey}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              scrollToMonth(mg.monthKey);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-[11.5px] font-bold transition ${
                              isActive
                                ? 'border-[1.5px] border-[#5A4032] bg-[#FFA495] text-[#4B362A]'
                                : 'text-[#70584A] hover:bg-[#FAF1E4]'
                            }`}
                          >
                            <span>{mg.month}月</span>
                            <span className="font-journal-num text-[10px] opacity-80">
                              {mg.events.length}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
        </>
      )}

      {/* 右下角悬浮新增按钮（事件页新建事件，随笔页快捷贴便利贴，照片墙自动汇聚无需按钮） */}
      {subMode !== 'photos' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[84px] z-20 mx-auto flex max-w-[430px] justify-end px-5">
          <button
            type="button"
            onClick={() => {
              if (subMode === 'notes') {
                setNoteComposerOpen((v) => !v);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              } else {
                onCreateEvent();
              }
            }}
            aria-label={subMode === 'notes' ? '贴一张随笔' : '新增事件手账'}
            className="cookie-btn pointer-events-auto flex h-13 w-13 items-center justify-center rounded-full bg-[#FFA495] text-[#4B362A]"
          >
            <Plus className="h-6 w-6" strokeWidth={2.8} />
          </button>
        </div>
      )}
    </div>
  );
}
