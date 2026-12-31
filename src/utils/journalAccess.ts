import type { JournalBook } from '../types/models';

interface AccountBookAccessMap {
  /** 已通过密码校验解锁的手账本：journalId -> 校验通过时的 passwordHash */
  unlocked: Record<string, string>;
  /** 同步提醒时用户点击「跳过」的加密手账本：journalId -> 跳过时的 passwordHash */
  skipped: Record<string, string>;
}

function accessStorageKey(userId: string): string {
  return `xx1ove_book_access_v1_${userId || 'local_me'}`;
}

export function loadAccountBookAccess(userId: string): AccountBookAccessMap {
  try {
    const raw = localStorage.getItem(accessStorageKey(userId));
    if (!raw) return { unlocked: {}, skipped: {} };
    const parsed = JSON.parse(raw) as Partial<AccountBookAccessMap>;
    return {
      unlocked:
        parsed.unlocked && typeof parsed.unlocked === 'object'
          ? parsed.unlocked
          : {},
      skipped:
        parsed.skipped && typeof parsed.skipped === 'object'
          ? parsed.skipped
          : {},
    };
  } catch {
    return { unlocked: {}, skipped: {} };
  }
}

export function saveAccountBookAccess(
  userId: string,
  state: AccountBookAccessMap,
): void {
  try {
    localStorage.setItem(accessStorageKey(userId), JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * 判断当前登录账号是否是该手账本的创建者（或尚未被他人认领的本机手账本），
 * 仅创建者允许设置、修改或关闭该手账本的密码。
 */
export function canManageBookLock(
  book: JournalBook,
  currentUserId: string,
): boolean {
  if (!book.ownerUserId || book.ownerUserId === 'local_me') {
    return true;
  }
  return book.ownerUserId === currentUserId;
}

/** 判断某本手账是否属于伴侣创建且当前已加密 */
export function isPartnerLockedBook(
  book: JournalBook,
  currentUserId: string,
): boolean {
  return Boolean(book.passwordHash) && !canManageBookLock(book, currentUserId);
}

/** 判断某本手账对当前账号而言是否处于「锁定不可看」状态 */
export function isBookLockedForUser(
  book: JournalBook,
  currentUserId: string,
  sessionUnlockedIds: Record<string, string>,
  persistedAccess: AccountBookAccessMap,
): boolean {
  if (!book.passwordHash) return false;
  // 本次会话内已输入正确密码（且密码哈希未变化）
  if (sessionUnlockedIds[book.id] === book.passwordHash) return false;
  // 对方加密的手账：一旦输入正确密码解锁，在对方未改密前保持可看
  if (
    isPartnerLockedBook(book, currentUserId) &&
    persistedAccess.unlocked[book.id] === book.passwordHash
  ) {
    return false;
  }
  return true;
}

/** 判断某本伴侣加密手账是否已被当前账号「跳过」 */
export function isBookSkippedForUser(
  book: JournalBook,
  currentUserId: string,
  persistedAccess: AccountBookAccessMap,
): boolean {
  if (!book.passwordHash || !isPartnerLockedBook(book, currentUserId)) {
    return false;
  }
  return (
    persistedAccess.skipped[book.id] === book.passwordHash &&
    persistedAccess.unlocked[book.id] !== book.passwordHash
  );
}

/** 找出需要弹出「对方手账已加密，请输入密码或跳过」提醒的手账列表 */
export function getPendingLockedBookPrompts(
  journals: JournalBook[],
  currentUserId: string,
  sessionUnlockedIds: Record<string, string>,
  persistedAccess: AccountBookAccessMap,
): JournalBook[] {
  return journals.filter((book) => {
    if (!isPartnerLockedBook(book, currentUserId) || !book.passwordHash) {
      return false;
    }
    if (sessionUnlockedIds[book.id] === book.passwordHash) return false;
    if (persistedAccess.unlocked[book.id] === book.passwordHash) return false;
    if (persistedAccess.skipped[book.id] === book.passwordHash) return false;
    return true;
  });
}
