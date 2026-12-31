import { Lock, Unlock } from 'lucide-react';
import { useState } from 'react';
import type { JournalBook } from '../types/models';
import { verifyJournalPassword } from '../utils/passcode';
import { ScrapbookCard } from './CuteIcons';
import { JournalBookCoverThumb } from './JournalBookCoverThumb';

interface JournalLockOverlayProps {
  book: JournalBook;
  otherBooks: JournalBook[];
  partnerFallbackName?: string;
  currentUserId?: string;
  onUnlocked: (book: JournalBook) => void;
  onSwitchJournal: (journalId: string) => void;
}

export function JournalLockOverlay({
  book,
  otherBooks,
  partnerFallbackName,
  currentUserId = 'local_me',
  onUnlocked,
  onSwitchJournal,
}: JournalLockOverlayProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const isPartnerOwned =
    Boolean(book.ownerUserId && book.ownerUserId !== 'local_me') &&
    book.ownerUserId !== currentUserId;
  const ownerLabel =
    (book.ownerNickname && book.ownerNickname !== '我'
      ? book.ownerNickname
      : partnerFallbackName) || '对方';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setChecking(true);
    setError('');
    try {
      const ok = await verifyJournalPassword(pin, book.passwordHash);
      if (ok) {
        setPin('');
        onUnlocked(book);
      } else {
        setError('密码不正确，请重试');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-5 pb-28 pt-10">
      <ScrapbookCard
        variant="stitch"
        tape="butter"
        tapeSize="md"
        className="w-full max-w-[340px]"
        innerClassName="px-5 py-7 text-center"
      >
        <div className="mx-auto flex w-fit flex-col items-center">
          <div className="relative">
            <JournalBookCoverThumb
              book={book}
              sizeClass="h-16 w-16"
              iconSize={34}
              roundedClass="rounded-[20px]"
              className="shadow-[0_3px_0_rgba(90,64,50,0.2)]"
            />
            <span className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full border-[1.6px] border-[#5A4032] bg-[#FFE38D] text-[#4B362A]">
              <Lock className="h-3.5 w-3.5" strokeWidth={2.5} />
            </span>
          </div>

          <h2 className="mt-4 text-[17px] font-black text-[#4B362A]">
            {book.name}
          </h2>
          {isPartnerOwned && (
            <p className="mt-1 text-[12px] font-bold text-[#8A7060]">
              由 {ownerLabel} 加密，输入密码即可查看
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            maxLength={12}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              if (error) setError('');
            }}
            placeholder="输入手账密码"
            className="cookie-input w-full rounded-[15px] px-4 py-2.5 text-center font-journal-num text-[16px] font-black tracking-[0.28em]"
          />

          {error && (
            <div className="text-[12px] font-extrabold text-[#D94D40]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={checking || !pin.trim()}
            className="cookie-btn flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFA495] py-2.5 text-[13.5px] font-extrabold text-[#4B362A] disabled:opacity-55"
          >
            <Unlock className="h-4 w-4" strokeWidth={2.5} />
            <span>解锁手账</span>
          </button>
        </form>

        {otherBooks.length > 0 && (
          <div className="mt-5 border-t border-dashed border-[#E4D2BE] pt-3.5">
            <div className="mb-2 text-[11.5px] font-bold text-[#8A7060]">
              切换到其他手账本
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              {otherBooks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSwitchJournal(b.id)}
                  className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FFFDF9] px-3 py-1 text-[11.5px] font-extrabold text-[#4B362A]"
                >
                  {b.passwordHash && <Lock className="h-3 w-3 text-[#C87D4B]" />}
                  <span>{b.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </ScrapbookCard>
    </div>
  );
}
