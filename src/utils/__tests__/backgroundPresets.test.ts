import { describe, expect, it } from 'vitest';
import {
  BG_PATTERN_PRESETS,
  buildBgPatternDataUrl,
  buildPhotoWallpaperVisuals,
  getBgSummaryLabel,
  resolveBgColorHex,
} from '../backgroundPresets';

describe('backgroundPresets', () => {
  it('resolves preset and custom background colors cleanly for light and dark themes', () => {
    expect(resolveBgColorHex('cream', false)).toBe('#FCF5E8');
    expect(resolveBgColorHex('cream', true)).toBe('#1A1411');
    expect(resolveBgColorHex('cream', true, 'sky')).toBe('#121A24');
    expect(resolveBgColorHex('#FFE0E6', false)).toBe('#FFE0E6');
    // Dark mode adapts bright custom hex into a low-luminance night-readable surface
    const darkCustom = resolveBgColorHex('#FFE0E6', true);
    expect(darkCustom.startsWith('#')).toBe(true);
    expect(parseInt(darkCustom.slice(1, 3), 16)).toBeLessThan(80);
    // Dark custom hex stays dark directly when picked in dark mode
    expect(resolveBgColorHex('cream', true, '#182430')).toBe('#182430');
  });

  it('builds iOS-style dimmed dark wallpaper visuals and crisp light scrims', () => {
    const darkAuto = buildPhotoWallpaperVisuals({
      isDark: true,
      overlay: 0.45,
      blurPx: 2,
      darkAutoDim: true,
    });
    expect(darkAuto.imgFilter).toContain('brightness(0.42)');
    expect(darkAuto.imgFilter).toContain('blur(2px)');
    expect(darkAuto.imgTransform).toBe('scale(1.06)');
    expect(darkAuto.scrimBackground).toContain('linear-gradient');

    const lightClean = buildPhotoWallpaperVisuals({
      isDark: false,
      overlay: 0.72,
      blurPx: 0,
      darkAutoDim: true,
    });
    expect(lightClean.imgFilter).toBe('none');
    expect(lightClean.imgTransform).toBe('scale(1)');
  });

  it('generates valid tile pattern styles for every cute pattern preset', () => {
    for (const pat of BG_PATTERN_PRESETS) {
      const light = buildBgPatternDataUrl(pat.key, false);
      const dark = buildBgPatternDataUrl(pat.key, true);
      expect(light.image.length).toBeGreaterThan(20);
      expect(dark.image.length).toBeGreaterThan(20);
      expect(light.size).toBeTruthy();
    }
    expect(getBgSummaryLabel('solid', 'cream', 'cats', false)).toBe('纯色 · 暖奶油');
    expect(getBgSummaryLabel('solid', 'cream', 'cats', true)).toBe('纯色 · 暖可可');
    expect(getBgSummaryLabel('solid', 'cream', 'cats', true, 'sky')).toBe('纯色 · 深海蓝');
    expect(getBgSummaryLabel('pattern', 'cream', 'cats')).toBe('小猫头');
    expect(getBgSummaryLabel('image', 'cream', 'cats')).toBe('自定义照片');
  });
});
