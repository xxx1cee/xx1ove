import { describe, expect, it } from 'vitest';
import {
  BG_PATTERN_PRESETS,
  buildBgPatternDataUrl,
  getBgSummaryLabel,
  resolveBgColorHex,
} from '../backgroundPresets';

describe('backgroundPresets', () => {
  it('resolves preset and custom background colors cleanly for light and dark themes', () => {
    expect(resolveBgColorHex('cream', false)).toBe('#FCF5E8');
    expect(resolveBgColorHex('cream', true)).toBe('#1D1714');
    expect(resolveBgColorHex('#FFE0E6', false)).toBe('#FFE0E6');
    // Dark mode tints bright custom hex into a low-luminance dark surface
    const darkCustom = resolveBgColorHex('#FFE0E6', true);
    expect(darkCustom.startsWith('#')).toBe(true);
    expect(parseInt(darkCustom.slice(1, 3), 16)).toBeLessThan(80);
  });

  it('generates valid tile pattern styles for every cute pattern preset', () => {
    for (const pat of BG_PATTERN_PRESETS) {
      const light = buildBgPatternDataUrl(pat.key, false);
      const dark = buildBgPatternDataUrl(pat.key, true);
      expect(light.image.length).toBeGreaterThan(20);
      expect(dark.image.length).toBeGreaterThan(20);
      expect(light.size).toBeTruthy();
    }
    expect(getBgSummaryLabel('solid', 'cream', 'cats')).toBe('纯色 · 暖奶油');
    expect(getBgSummaryLabel('pattern', 'cream', 'cats')).toBe('小猫头');
    expect(getBgSummaryLabel('image', 'cream', 'cats')).toBe('自定义照片');
  });
});
