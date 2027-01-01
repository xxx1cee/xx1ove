import { describe, expect, it } from 'vitest';
import {
  compareSemver,
  formatReleaseFileSize,
  formatVersionTag,
} from '../appUpdateService';

describe('appUpdateService', () => {
  it('compares semantic versions with or without leading v', () => {
    expect(compareSemver('1.0.1', '1.0.0')).toBe(1);
    expect(compareSemver('v1.2.0', '1.1.9')).toBe(1);
    expect(compareSemver('1.0.1', 'v1.0.1')).toBe(0);
    expect(compareSemver('1.0.0', '1.0.1')).toBe(-1);
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
  });

  it('formats version tags and release asset sizes cleanly', () => {
    expect(formatVersionTag('1.0.1')).toBe('v1.0.1');
    expect(formatVersionTag('v1.2.3')).toBe('v1.2.3');
    expect(formatReleaseFileSize(3763083)).toBe('3.59 MB');
    expect(formatReleaseFileSize(512 * 1024)).toBe('512 KB');
  });
});
