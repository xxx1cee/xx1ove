import { Check, ChevronDown, Lock, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { getJournalCoverPreset } from '../storage/db';
import type { JournalBook } from '../types/models';
import { useIsDarkTheme } from '../utils/useIsDarkTheme';
import { JournalBookCoverThumb } from './JournalBookCoverThumb';

interface JournalSwitcherPillProps {
  journals: JournalBook[];
  activeJournal: JournalBook;
  journalEventCounts: Record<string, number>;
  lockedBookIds?: Set<string>;
  onSwitchJournal: (journalId: string) => Promise<void>;
  onManageJournals: () => void;
}

/** 顶部右上角小巧手账本快速切换胶囊：点击直接展开下拉列表一键切本 */
export function JournalSwitcherPill({
  journals,
  activeJournal,
  journalEventCounts,
  lockedBookIds,
  onSwitchJournal,
  onManageJournals,
}: JournalSwitcherPillProps) {
  const [open, setOpen] = useState(false);
  const isDark = useIsDarkTheme();

  if (journals.length <= 1) return null;

  const activePreset = getJournalCoverPreset(activeJournal.coverColor, isDark);

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="展开切换手账本"
        style={{
          backgroundColor: activePreset.softBg,
          borderColor: activePreset.border,
        }}
        className="inline-flex max-w-[156px] cursor-pointer items-center gap-1 rounded-full border-[1.5px] py-1 pl-1 pr-2 text-[10.5px] font-extrabold leading-none text-[#4B362A] shadow-[0_2px_0_#E6D3BE] transition active:translate-y-0.5"
      >
        <JournalBookCoverThumb
          book={activeJournal}
          sizeClass="h-[19px] w-[19px]"
          iconSize={13}
          roundedClass="rounded-full"
        />
        <span className="truncate">{activeJournal.name}</span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 text-[#7A6152] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          strokeWidth={2.5}
        />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            role="menu"
            aria-label="快速切换手账本"
            className="cookie-card animate-fade-up absolute right-0 top-[calc(100%+8px)] z-40 w-[214px] overflow-hidden rounded-[20px] p-2"
          >
            <div className="space-y-1">
              {journals.map((book) => {
                const isActive = book.id === activeJournal.id;
                const cover = getJournalCoverPreset(book.coverColor, isDark);
                const count = journalEventCounts[book.id] ?? 0;

                return (
                  <button
                    key={book.id}
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      setOpen(false);
                      if (!isActive) {
                        await onSwitchJournal(book.id);
                      }
                    }}
                    style={
                      isActive
                        ? {
                            backgroundColor: cover.softBg,
                            borderColor: cover.border,
                          }
                        : undefined
                    }
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-[14px] border px-2 py-1.5 text-left transition ${
                      isActive
                        ? 'font-black text-[#4B362A]'
                        : 'border-transparent text-[#5B4539] hover:bg-[#FAF4E8]'
                    }`}
                  >
                    <JournalBookCoverThumb
                      book={book}
                      sizeClass="h-8 w-8"
                      iconSize={18}
                      roundedClass="rounded-[10px]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-[12px] font-extrabold text-[#4B362A]">
                          {book.name}
                        </span>
                        {lockedBookIds?.has(book.id) && (
                          <Lock className="h-3 w-3 shrink-0 text-[#C87D4B]" />
                        )}
                      </div>
                      <div className="font-journal-num text-[10px] font-bold text-[#937B6C]">
                        {lockedBookIds?.has(book.id)
                          ? '已加密'
                          : `${count} 篇手账`}
                      </div>
                    </div>
                    {isActive && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFA495] text-[#4B362A]">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-1.5 border-t border-dashed border-[#E6D6C2] pt-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onManageJournals();
                }}
                className="flex w-full cursor-pointer items-center justify-center gap-1 rounded-[11px] py-1.5 text-[11px] font-extrabold text-[#7D6353] transition hover:bg-[#FFF7D6] hover:text-[#4B362A]"
              >
                <Settings2 className="h-3 w-3" />
                <span>管理或新建手账本</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
