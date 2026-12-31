import { Lock, SkipForward, Unlock } from 'lucide-react';
import { useState } from 'react';
import type { JournalBook } from '../types/models';
import { verifyJournalPassword } from '../utils/passcode';
import { JournalBookCoverThumb } from './JournalBookCoverThumb';

interface LockedBookSyncModalProps {
  books: JournalBook[];
  partnerFallbackName?: string;
  onUnlockBook: (book: JournalBook) => void;
  onSkipBook: (book: JournalBook) => void;
}

/**
 * 双人同步检测到伴侣新加密手账时的提醒弹窗：
 * 支持输入密码立即查看该手账，或点击跳过（跳过后隐藏该加密手账，不影响查看其他未加密手账）
 */
export function LockedBookSyncModal({
  books,
  partnerFallbackName,
  onUnlockBook,
  onSkipBook,
}: LockedBookSyncModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  if (books.length === 0) return null;

  const book = books[0];
  const ownerName =
    (book.ownerNickname && book.ownerNickname !== '我'
      ? book.ownerNickname
      : partnerFallbackName) || '对方';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || checking) return;
    setChecking(true);
    setError('');
    try {
      const ok = await verifyJournalPassword(pin, book.passwordHash);
      if (ok) {
        setPin('');
        setError('');
        onUnlockBook(book);
      } else {
        setError('密码不正确，请向对方确认后重试或先跳过');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/52 px-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="对方加密手账提醒"
    >
      <div className="cookie-card animate-fade-up w-full max-w-[340px] rounded-[26px] p-5 text-center">
        <div className="mx-auto flex w-fit flex-col items-center">
          <div className="relative">
            <JournalBookCoverThumb
              book={book}
              sizeClass="h-15 w-15"
              iconSize={30}
              roundedClass="rounded-[18px]"
              className="shadow-[0_3px_0_rgba(90,64,50,0.2)]"
            />
            <span className="absolute -bottom-1.5 -right-1.5 flex h-6.5 w-6.5 items-center justify-center rounded-full border-[1.6px] border-[#5A4032] bg-[#FFE38D] text-[#4B362A]">
              <Lock className="h-3.5 w-3.5" strokeWidth={2.5} />
            </span>
          </div>

          {books.length > 1 && (
            <span className="mt-2.5 rounded-full bg-[#FFF4CC] px-2.5 py-0.5 font-journal-num text-[10.5px] font-extrabold text-[#6E4D1B]">
              还有 {books.length} 本加密手账待确认
            </span>
          )}

          <h3 className="mt-3 text-[16px] font-black leading-snug text-[#4B362A]">
            {ownerName}的「{book.name}」已加密
          </h3>
          <p className="mt-1.5 text-[12px] font-medium leading-relaxed text-[#7D6658]">
            输入密码即可查看该手账内容；跳过后暂不显示此本，不影响查看其他未上锁手账。
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-2.5">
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
            placeholder="请输入手账密码"
            className="cookie-input w-full rounded-[14px] px-4 py-2.5 text-center font-journal-num text-[15px] font-black tracking-[0.26em]"
          />

          {error && (
            <div className="text-[11.5px] font-extrabold text-[#C84A3E]">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError('');
                onSkipBook(book);
              }}
              className="cookie-btn-soft inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#FFFDF9] py-2.5 text-[13px] font-extrabold text-[#6B5345]"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>跳过</span>
            </button>
            <button
              type="submit"
              disabled={checking || !pin.trim()}
              className="cookie-btn-sm inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-50"
            >
              <Unlock className="h-3.5 w-3.5" />
              <span>验证解锁</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
