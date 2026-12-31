import { describe, expect, it } from 'vitest';
import { getChineseHolidayLabel } from '../chineseHoliday';

describe('chineseHoliday', () => {
  it('recognizes major Chinese solar and lunar holidays accurately offline', () => {
    expect(getChineseHolidayLabel('2026-01-01')).toBe('元旦');
    expect(getChineseHolidayLabel('2026-02-14')).toBe('情人节');
    expect(getChineseHolidayLabel('2026-02-17')).toBe('春节');
    expect(getChineseHolidayLabel('2026-05-01')).toBe('劳动节');
    expect(getChineseHolidayLabel('2026-10-01')).toBe('国庆');
    expect(getChineseHolidayLabel('2026-12-25')).toBe('圣诞');
    expect(getChineseHolidayLabel('2027-01-01')).toBe('元旦');
  });

  it('returns undefined on regular non-holiday dates', () => {
    expect(getChineseHolidayLabel('2026-11-12')).toBeUndefined();
  });
});
