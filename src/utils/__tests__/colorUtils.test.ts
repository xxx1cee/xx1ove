import { describe, expect, it } from 'vitest';
import {
  deriveAnniversaryPaletteFromHex,
  deriveJournalCoverFromHex,
  hexToHsl,
  hslToHex,
  isHexColor,
} from '../colorUtils';

describe('colorUtils', () => {
  it('converts hex <-> hsl cleanly without NaN', () => {
    const hsl = hexToHsl('#FFA596');
    expect(hsl.h).toBeGreaterThanOrEqual(0);
    expect(hsl.s).toBeGreaterThan(0);
    const roundTrip = hslToHex(hsl.h, hsl.s, hsl.l);
    expect(isHexColor(roundTrip)).toBe(true);
  });

  it('derives readable pastel palettes from arbitrary wheel hex colors', () => {
    const ann = deriveAnniversaryPaletteFromHex('#6FA8FF');
    expect(isHexColor(ann.bg)).toBe(true);
    expect(isHexColor(ann.border)).toBe(true);
    expect(isHexColor(ann.text)).toBe(true);

    const cover = deriveJournalCoverFromHex('#FF85B3');
    expect(isHexColor(cover.bg)).toBe(true);
    expect(isHexColor(cover.softBg)).toBe(true);
    expect(isHexColor(cover.border)).toBe(true);
  });
});
