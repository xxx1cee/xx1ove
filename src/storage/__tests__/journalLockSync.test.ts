import { describe, expect, it } from 'vitest';
import type { JournalBook } from '../../types/models';
import {
  canManageBookLock,
  getPendingLockedBookPrompts,
  isBookLockedForUser,
  isBookSkippedForUser,
} from '../../utils/journalAccess';
import { mergeSyncedJournalBook } from '../cloudSyncService';

describe('per-book creator lock authority & sync skip isolation', () => {
  const secretBookByA: JournalBook = {
    id: 'book_secret_a',
    name: '小汤的秘密手账',
    icon: 'bear',
    coverColor: 'peach',
    passwordHash: 'sha256:hash_v1',
    ownerUserId: 'u_a',
    ownerNickname: '小汤',
    lockUpdatedAt: 1000,
    createdAt: 900,
  };

  const openBookByA: JournalBook = {
    id: 'book_open_a',
    name: '一起去旅行',
    icon: 'plane',
    coverColor: 'sky',
    ownerUserId: 'u_a',
    ownerNickname: '小汤',
    createdAt: 950,
  };

  it('allows only the book creator to set, change, or remove its password', () => {
    expect(canManageBookLock(secretBookByA, 'u_a')).toBe(true);
    expect(canManageBookLock(secretBookByA, 'u_b')).toBe(false);
    expect(canManageBookLock(openBookByA, 'u_b')).toBe(false);
  });

  it('prevents partner from stripping creator password while allowing creator to update/remove it', () => {
    // Partner B sends an unlocked copy of A's book -> must NOT remove A's lock
    const afterPartnerSync = mergeSyncedJournalBook(
      secretBookByA,
      { ...secretBookByA, passwordHash: undefined, lockUpdatedAt: 2000 },
      'u_b',
      '小甜',
    );
    expect(afterPartnerSync.passwordHash).toBe('sha256:hash_v1');

    // Creator A changes password -> partner MUST receive new hash
    const afterCreatorChange = mergeSyncedJournalBook(
      secretBookByA,
      { ...secretBookByA, passwordHash: 'sha256:hash_v2', lockUpdatedAt: 2500 },
      'u_a',
      '小汤',
    );
    expect(afterCreatorChange.passwordHash).toBe('sha256:hash_v2');

    // Creator A removes password -> partner sees it unlocked
    const afterCreatorUnlock = mergeSyncedJournalBook(
      afterCreatorChange,
      { ...afterCreatorChange, passwordHash: undefined, lockUpdatedAt: 3000 },
      'u_a',
      '小汤',
    );
    expect(afterCreatorUnlock.passwordHash).toBeUndefined();
  });

  it('prompts partner for encrypted book, hides it when skipped, keeps open books readable, and re-prompts if password changes', () => {
    const books = [secretBookByA, openBookByA];
    const emptyAccess = { unlocked: {}, skipped: {} };

    // 1. Fresh sync -> prompts only for encrypted book
    const initialPrompts = getPendingLockedBookPrompts(books, 'u_b', {}, emptyAccess);
    expect(initialPrompts.map((b) => b.id)).toEqual(['book_secret_a']);

    // 2. Partner skips secretBookByA -> no more prompt, secret book stays locked/skipped, open book stays unlocked
    const skippedAccess = {
      unlocked: {},
      skipped: { book_secret_a: 'sha256:hash_v1' },
    };
    expect(getPendingLockedBookPrompts(books, 'u_b', {}, skippedAccess)).toEqual([]);
    expect(isBookSkippedForUser(secretBookByA, 'u_b', skippedAccess)).toBe(true);
    expect(isBookLockedForUser(secretBookByA, 'u_b', {}, skippedAccess)).toBe(true);
    expect(isBookLockedForUser(openBookByA, 'u_b', {}, skippedAccess)).toBe(false);

    // 3. Partner unlocks secretBookByA -> readable without prompt
    const unlockedAccess = {
      unlocked: { book_secret_a: 'sha256:hash_v1' },
      skipped: {},
    };
    expect(isBookLockedForUser(secretBookByA, 'u_b', {}, unlockedAccess)).toBe(false);
    expect(getPendingLockedBookPrompts(books, 'u_b', {}, unlockedAccess)).toEqual([]);

    // 4. Creator changes password to hash_v2 -> partner is automatically locked again and re-prompted!
    const changedBook: JournalBook = {
      ...secretBookByA,
      passwordHash: 'sha256:hash_v2',
      lockUpdatedAt: 4000,
    };
    expect(isBookLockedForUser(changedBook, 'u_b', {}, unlockedAccess)).toBe(true);
    expect(
      getPendingLockedBookPrompts([changedBook, openBookByA], 'u_b', {}, unlockedAccess).map(
        (b) => b.id,
      ),
    ).toEqual(['book_secret_a']);
  });
});
