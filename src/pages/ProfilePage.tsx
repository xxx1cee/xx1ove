import {
  Check,
  ChevronRight,
  Cloud,
  Edit3,
  Lock,
  Plus,
  Settings,
} from 'lucide-react';
import { useState } from 'react';
import {
  AnniversaryBadgeIcon,
  CuteWaveUnderline,
  ScrapbookCard,
  WavyRule,
} from '../components/CuteIcons';
import { JournalBookCoverThumb } from '../components/JournalBookCoverThumb';
import { JournalBookModal } from '../components/JournalBookModal';
import { createT } from '../i18n';
import { getJournalCoverPreset } from '../storage/db';
import type { AppSettings, JournalBook } from '../types/models';
import { getAnniversaryBannerDisplay } from '../utils/dateUtils';
import { useIsDarkTheme } from '../utils/useIsDarkTheme';

interface ProfilePageProps {
  settings: AppSettings;
  activeJournal: JournalBook;
  eventsCount: number;
  plansCount: number;
  journalEventCounts: Record<string, number>;
  lockedBookIds?: Set<string>;
  skippedBookIds?: Set<string>;
  onSwitchJournal: (journalId: string) => Promise<void>;
  onSaveJournalBook: (book: JournalBook, isNew: boolean) => Promise<void>;
  onDeleteJournalBook: (journalId: string) => Promise<void>;
  onJumpToEvents: () => void;
  onJumpToPlans: () => void;
  onJumpToAnniversaries: () => void;
  onOpenAccountSpace: () => void;
  onOpenSettings: () => void;
}

export function ProfilePage({
  settings,
  activeJournal,
  eventsCount,
  plansCount,
  journalEventCounts,
  lockedBookIds,
  skippedBookIds,
  onSwitchJournal,
  onSaveJournalBook,
  onDeleteJournalBook,
  onJumpToEvents,
  onJumpToPlans,
  onJumpToAnniversaries,
  onOpenAccountSpace,
  onOpenSettings,
}: ProfilePageProps) {
  const [statusToast, setStatusToast] = useState('');
  const [editingModal, setEditingModal] = useState<
    | { mode: 'create' }
    | { mode: 'edit'; book: JournalBook }
    | null
  >(null);
  const isDark = useIsDarkTheme();
  const t = createT(settings.language);

  const featuredItem =
    settings.anniversaries.find((a) => a.id === settings.featuredBannerId) ??
    settings.anniversaries[0];
  const featuredInfo = featuredItem
    ? getAnniversaryBannerDisplay(featuredItem)
    : null;

  const account = settings.accountSpace?.account;
  const partner = settings.accountSpace?.partner;
  const accountBadge =
    account && partner
      ? `${account.nickname} · ${partner.nickname}`
      : account
        ? account.nickname
        : '';

  const showToast = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast(''), 2600);
  };

  const handleSelectBook = async (book: JournalBook) => {
    if (book.id === activeJournal.id) return;
    await onSwitchJournal(book.id);
    showToast(`已切换到「${book.name}」`);
  };

  return (
    <div className="min-h-dvh pb-28">
      <header className="px-4 pb-3 pt-safe">
        <h1 className="text-[19px] font-black tracking-tight text-[#4B362A]">
          {t('profileTitle')}
        </h1>
        <CuteWaveUnderline color="#FF9A8B" className="mt-0.5 h-[6px] w-10" />
      </header>

      <div className="space-y-4 px-4 pt-1">
        {statusToast && (
          <div className="animate-fade-up rounded-2xl border-[1.7px] border-[#DFBE68] bg-[#FFF4C9] px-4 py-2.5 text-[12.5px] font-extrabold text-[#5D431E] shadow-[0_3px_0_#E6CE82]">
            {statusToast}
          </div>
        )}

        {/* 1. 我的手账本 */}
        <ScrapbookCard
          variant="stitch"
          tape="peach"
          tapeSize="sm"
          tapePosition="top-right"
          innerClassName="p-4"
        >
          <div className="flex items-center gap-3">
            <JournalBookCoverThumb
              book={activeJournal}
              sizeClass="h-13 w-13"
              iconSize={28}
              roundedClass="rounded-[18px]"
              className="shadow-[0_3px_0_rgba(90,64,50,0.2)]"
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-[16.5px] font-black text-[#4B362A]">
                  {activeJournal.name}
                </h2>
                {activeJournal.passwordHash && (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#C87D4B]" />
                )}
                <button
                  type="button"
                  onClick={() => setEditingModal({ mode: 'edit', book: activeJournal })}
                  aria-label="编辑当前手账本名称与图标"
                  className="flex h-6.5 w-6.5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#DFCAB4] bg-[#FFF9EC] text-[#7A6152] transition hover:border-[#5A4032] hover:text-[#4B362A]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
              </div>
              {featuredInfo && (
                <p className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] font-bold text-[#7D6658]">
                  <AnniversaryBadgeIcon icon={featuredItem?.icon} size={15} />
                  <span className="truncate">{featuredInfo.fullText}</span>
                </p>
              )}
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onJumpToEvents}
              className="cursor-pointer rounded-[15px] border-[1.5px] border-[#DFCAB4] bg-[#FFF9EC] py-2.5 text-center shadow-[0_2px_0_#EDE0D0] transition hover:-translate-y-0.5 active:translate-y-0.5"
            >
              <div className="font-journal-num text-[18px] font-black text-[#4B362A]">
                {eventsCount}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-[#8A7060]">{t('statEvents')}</div>
            </button>
            <button
              type="button"
              onClick={onJumpToPlans}
              className="cursor-pointer rounded-[15px] border-[1.5px] border-[#E8CE96] bg-[#FFF4D6] py-2.5 text-center shadow-[0_2px_0_#EFE0B8] transition hover:-translate-y-0.5 active:translate-y-0.5"
            >
              <div className="font-journal-num text-[18px] font-black text-[#4B362A]">
                {plansCount}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-[#8A6142]">{t('statPlans')}</div>
            </button>
            <button
              type="button"
              onClick={onJumpToAnniversaries}
              className="cursor-pointer rounded-[15px] border-[1.5px] border-[#F0C1B8] bg-[#FDECE8] py-2.5 text-center shadow-[0_2px_0_#F5D5CE] transition hover:-translate-y-0.5 active:translate-y-0.5"
            >
              <div className="font-journal-num text-[18px] font-black text-[#E26255]">
                {settings.anniversaries.length}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-[#A5584E]">{t('statAnniversaries')}</div>
            </button>
          </div>

          <div className="mb-2.5 mt-4 flex items-center gap-2">
            <span className="text-[12px] font-extrabold text-[#6B5345]">
              {t('switchJournal')} · {settings.journals.length}
            </span>
            <WavyRule color="#E4D2BE" className="h-[8px] flex-1" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {settings.journals.map((book) => {
              const isActive = book.id === activeJournal.id;
              const cover = getJournalCoverPreset(book.coverColor, isDark);
              const count = journalEventCounts[book.id] ?? 0;
              const isLockedNow = lockedBookIds?.has(book.id) ?? false;
              const isSkippedNow = skippedBookIds?.has(book.id) ?? false;

              return (
                <div
                  key={book.id}
                  onClick={() => handleSelectBook(book)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectBook(book);
                    }
                  }}
                  style={{
                    backgroundColor: isActive ? cover.softBg : undefined,
                    borderColor: isActive ? '#5A4032' : undefined,
                  }}
                  className={`relative flex cursor-pointer items-center gap-2.5 rounded-[16px] border-[1.7px] p-2.5 transition active:translate-y-0.5 ${
                    isActive
                      ? 'shadow-[0_3px_0_#5A4032]'
                      : 'border-[#DFCAB4] bg-[#FFFDF9] shadow-[0_2px_0_#EDE0D0]'
                  }`}
                >
                  <JournalBookCoverThumb
                    book={book}
                    sizeClass="h-10 w-10"
                    iconSize={22}
                    roundedClass="rounded-[13px]"
                  />

                  <div className="min-w-0 flex-1 pr-6">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-[12.5px] font-extrabold text-[#4B362A]">
                        {book.name}
                      </span>
                      {book.passwordHash && (
                        <Lock className="h-3 w-3 shrink-0 text-[#C87D4B]" />
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10.5px] font-bold text-[#8A7060]">
                      <span className="shrink-0 whitespace-nowrap font-journal-num">
                        {isSkippedNow
                          ? '已跳过'
                          : isLockedNow
                            ? '已加密'
                            : `${count} 篇`}
                      </span>
                      {isActive && (
                        <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-0.5 rounded-full bg-[#FFA495] px-1.5 py-0.2 text-[9px] font-black text-[#4B362A]">
                          <Check className="h-2.5 w-2.5 shrink-0" strokeWidth={3} />
                          当前
                        </span>
                      )}
                    </div>
                  </div>

                  {!isLockedNow && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingModal({ mode: 'edit', book });
                      }}
                      aria-label={`编辑「${book.name}」`}
                      className="absolute right-1.5 top-1.5 flex h-5.5 w-5.5 items-center justify-center rounded-full bg-[#FFFDF9]/92 text-[#8A7060] hover:bg-[#FFE38D] hover:text-[#4B362A]"
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setEditingModal({ mode: 'create' })}
              className="flex min-h-[62px] cursor-pointer items-center justify-center gap-1.5 rounded-[16px] border-[1.7px] border-dashed border-[#CDB7A0] bg-[#FAF4E8]/80 px-3 py-2.5 text-[12.5px] font-extrabold text-[#6B5345] transition hover:border-[#5A4032] hover:bg-[#FFF9EC]"
            >
              <Plus className="h-4 w-4 text-[#E26255]" strokeWidth={2.6} />
              <span>{t('addJournal')}</span>
            </button>
          </div>
        </ScrapbookCard>

        {/* 2. 账号与双人空间 */}
        <section className="cookie-card-warm overflow-hidden rounded-[22px]">
          <button
            type="button"
            onClick={onOpenAccountSpace}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9.5 w-9.5 items-center justify-center rounded-[13px] border-[1.6px] border-[#89BEE6] bg-[#DCF0FD]">
                <Cloud className="h-4.5 w-4.5 text-[#2B5B80]" />
              </span>
              <span className="text-[14.5px] font-black text-[#4B362A]">
                {t('accountSpace')}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {accountBadge && (
                <span className="max-w-[100px] truncate text-[12px] font-bold text-[#8A7060]">
                  {accountBadge}
                </span>
              )}
              <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
            </div>
          </button>
        </section>

        {/* 3. 最底部：设置 */}
        <section className="cookie-card-warm overflow-hidden rounded-[22px]">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9.5 w-9.5 items-center justify-center rounded-[13px] border-[1.6px] border-[#DFCAB4] bg-[#FFF4D6]">
                <Settings className="h-4.5 w-4.5 text-[#5A4032]" />
              </span>
              <span className="text-[14.5px] font-black text-[#4B362A]">
                {t('settings')}
              </span>
            </div>
            <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
          </button>
        </section>
      </div>

      {editingModal && (
        <JournalBookModal
          initialBook={editingModal.mode === 'edit' ? editingModal.book : undefined}
          canDelete={settings.journals.length > 1}
          onClose={() => setEditingModal(null)}
          onSave={async (book, isNew) => {
            await onSaveJournalBook(book, isNew);
            showToast(isNew ? `已新建并切换到「${book.name}」` : `已更新「${book.name}」`);
          }}
          onDelete={async (bookId) => {
            await onDeleteJournalBook(bookId);
            showToast('已删除该手账本');
          }}
        />
      )}
    </div>
  );
}
