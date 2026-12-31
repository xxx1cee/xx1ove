/**
 * 轻量级手账本密码哈希（本地防窥用途，异步 SHA-256 并在非安全上下文降级）
 */
export async function hashJournalPassword(pin: string): Promise<string> {
  const salted = `xx1ove_pin_v1:${pin.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const data = new TextEncoder().encode(salted);
      const digest = await crypto.subtle.digest('SHA-256', data);
      const arr = new Uint8Array(digest);
      let hex = '';
      for (let i = 0; i < arr.length; i++) {
        hex += arr[i].toString(16).padStart(2, '0');
      }
      return `sha256:${hex}`;
    } catch {
      // fallback
    }
  }
  let h = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv:${(h >>> 0).toString(16)}`;
}

export async function verifyJournalPassword(
  pin: string,
  expectedHash?: string,
): Promise<boolean> {
  if (!expectedHash) return true;
  const actual = await hashJournalPassword(pin);
  return actual === expectedHash;
}

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `XX-${code}`;
}
