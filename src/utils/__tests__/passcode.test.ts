import { describe, expect, it } from 'vitest';
import {
  generateInviteCode,
  hashJournalPassword,
  verifyJournalPassword,
} from '../passcode';

describe('passcode 手账本密码与邀请码', () => {
  it('正确哈希与校验单本手账密码', async () => {
    const hash = await hashJournalPassword('2026');
    expect(hash).toBeTruthy();
    expect(hash).not.toBe('2026');
    expect(await verifyJournalPassword('2026', hash)).toBe(true);
    expect(await verifyJournalPassword('0000', hash)).toBe(false);
    expect(await verifyJournalPassword('', undefined)).toBe(true);
  });

  it('生成的伴侣邀请码格式统一为 XX-XXXXXX', () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^XX-[A-Z0-9]{6}$/);
  });
});
