/**
 * 奶油手账风色彩工具：支持 Hex <-> HSL 互转，并从任意色轮选出的颜色
 * 自动派生协调且高可读性的底色、描边、投影与文字色。
 */

export function normalizeHex(input: string, fallback = '#FFA596'): string {
  const clean = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    return clean.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function isHexColor(value?: string): value is string {
  return Boolean(value && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim()));
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const norm = normalizeHex(hex);
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      default:
        h = ((r - g) / d + 4) / 6;
        break;
    }
  }

  return {
    h: Math.round(h * 360) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toByte = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();

  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

/** 从任意十六进制色派生奶油手账纪念日配色（支持浅色 / 深色双套高对比度主题） */
export function deriveAnniversaryPaletteFromHex(
  hex: string,
  isDark = false,
): {
  bg: string;
  border: string;
  shadow: string;
  text: string;
  swatch: string;
} {
  const norm = normalizeHex(hex);
  const { h, s } = hexToHsl(norm);
  const softS = Math.min(Math.max(s, 28), 78);
  if (isDark) {
    return {
      bg: hslToHex(h, Math.min(softS, 38), 21),
      border: hslToHex(h, Math.min(softS, 45), 39),
      shadow: hslToHex(h, Math.min(softS, 30), 11),
      text: hslToHex(h, Math.min(softS + 8, 78), 80),
      swatch: norm,
    };
  }
  return {
    bg: hslToHex(h, Math.min(softS + 4, 82), 91),
    border: hslToHex(h, Math.min(softS, 68), 71),
    shadow: hslToHex(h, Math.min(softS, 62), 82),
    text: hslToHex(h, Math.min(softS + 6, 65), 31),
    swatch: norm,
  };
}

/** 从任意十六进制色派生手账本封面色与卡片淡底色（支持浅色 / 深色双套） */
export function deriveJournalCoverFromHex(
  hex: string,
  isDark = false,
): {
  bg: string;
  softBg: string;
  border: string;
} {
  const norm = normalizeHex(hex);
  const { h, s, l } = hexToHsl(norm);
  const safeS = Math.min(Math.max(s, 24), 80);
  const badgeL = Math.min(Math.max(l, 66), 88);
  if (isDark) {
    return {
      bg: hslToHex(h, safeS, Math.min(badgeL, 76)),
      softBg: hslToHex(h, Math.min(safeS, 34), 22),
      border: hslToHex(h, Math.min(safeS, 44), 42),
    };
  }
  return {
    bg: hslToHex(h, safeS, badgeL),
    softBg: hslToHex(h, Math.min(safeS, 70), 95),
    border: hslToHex(h, Math.min(safeS, 64), 68),
  };
}
