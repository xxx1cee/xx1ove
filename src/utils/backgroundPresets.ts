import type { BgMode, BgPatternKey } from '../types/models';
import { hexToHsl, hslToHex, isHexColor, normalizeHex } from './colorUtils';

export interface BgColorPreset {
  key: string;
  label: string;
  darkLabel: string;
  lightHex: string;
  darkHex: string;
  swatch: string;
  darkSwatch: string;
}

export const BG_COLOR_PRESETS: BgColorPreset[] = [
  {
    key: 'cream',
    label: '暖奶油',
    darkLabel: '暖可可',
    lightHex: '#FCF5E8',
    darkHex: '#1A1411',
    swatch: '#FCF5E8',
    darkSwatch: '#362A23',
  },
  {
    key: 'ivory',
    label: '奶昔白',
    darkLabel: '静谧黑',
    lightHex: '#FFFDF9',
    darkHex: '#121112',
    swatch: '#FFFDF9',
    darkSwatch: '#252326',
  },
  {
    key: 'blush',
    label: '蜜桃粉',
    darkLabel: '微醺莓',
    lightHex: '#FDF0EE',
    darkHex: '#231517',
    swatch: '#FBE0DC',
    darkSwatch: '#4D2C31',
  },
  {
    key: 'butter',
    label: '浅鹅黄',
    darkLabel: '焦糖金',
    lightHex: '#FDF5DB',
    darkHex: '#201A12',
    swatch: '#FCE8AE',
    darkSwatch: '#4A3B24',
  },
  {
    key: 'mint',
    label: '海盐绿',
    darkLabel: '松针绿',
    lightHex: '#ECF6EE',
    darkHex: '#121E17',
    swatch: '#D3EDD8',
    darkSwatch: '#244130',
  },
  {
    key: 'sky',
    label: '晴空蓝',
    darkLabel: '深海蓝',
    lightHex: '#ECF4FC',
    darkHex: '#121A24',
    swatch: '#CDE3F8',
    darkSwatch: '#243950',
  },
  {
    key: 'lavender',
    label: '芋泥紫',
    darkLabel: '暮光紫',
    lightHex: '#F4EDFA',
    darkHex: '#1C1524',
    swatch: '#E2D2F5',
    darkSwatch: '#3C2B50',
  },
];

export interface BgPatternPreset {
  key: BgPatternKey;
  label: string;
  tileSize: string;
}

export const BG_PATTERN_PRESETS: BgPatternPreset[] = [
  { key: 'cats', label: '小猫头', tileSize: '96px 96px' },
  { key: 'dots', label: '经典波点', tileSize: '20px 20px' },
  { key: 'paws', label: '小熊爪印', tileSize: '88px 88px' },
  { key: 'hearts', label: '奶油爱心', tileSize: '76px 76px' },
  { key: 'grid', label: '手账方格', tileSize: '24px 24px' },
  { key: 'clouds', label: '软萌云朵', tileSize: '104px 80px' },
];

export const BG_BLUR_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: '清晰' },
  { value: 2, label: '轻柔' },
  { value: 6, label: '柔和' },
  { value: 12, label: '梦幻' },
];

/** 将自定义色在深色模式下智能适配：本身已是低明度深色则直接保留，浅色则保留色相压暗为护眼夜读色 */
function adaptHexForDarkMode(hex: string): string {
  const norm = normalizeHex(hex);
  const { h, s, l } = hexToHsl(norm);
  if (l <= 26) {
    if (l >= 8 && s <= 48) return norm;
    return hslToHex(h, Math.min(s, 48), Math.max(8, l));
  }
  const darkSat = Math.min(36, Math.max(12, Math.round(s * 0.45)));
  const darkLig = Math.max(11, Math.min(18, Math.round(10 + (l / 100) * 8)));
  return hslToHex(h, darkSat, darkLig);
}

/** 将深色自定义色在浅色模式下柔化为淡彩底纸，防止浅色模式出现深黑背景 */
function adaptHexForLightMode(hex: string): string {
  const norm = normalizeHex(hex);
  const { h, s, l } = hexToHsl(norm);
  if (l >= 72) return norm;
  const lightSat = Math.min(55, Math.max(16, Math.round(s * 0.65)));
  return hslToHex(h, lightSat, 93);
}

export function resolveBgColorHex(
  bgColor: string | undefined,
  isDark: boolean,
  bgColorDark?: string,
): string {
  const key = (isDark ? bgColorDark || bgColor : bgColor) || 'cream';
  const preset = BG_COLOR_PRESETS.find((p) => p.key === key);
  if (preset) {
    return isDark ? preset.darkHex : preset.lightHex;
  }
  if (isHexColor(key)) {
    return isDark ? adaptHexForDarkMode(key) : adaptHexForLightMode(key);
  }
  return isDark ? '#1A1411' : '#FCF5E8';
}

export function getBgColorRawHexForPicker(
  bgColor: string | undefined,
  isDark = false,
  bgColorDark?: string,
): string {
  return resolveBgColorHex(bgColor, isDark, bgColorDark);
}

export interface PhotoWallpaperVisuals {
  imgFilter: string;
  imgTransform: string;
  scrimBackground: string;
}

/**
 * 参考 iOS「深色外观调暗壁纸」与系统毛玻璃设计：
 * - 深色模式开启自动压暗时，先光学降亮与柔和降饱和，再叠多段暗角渐变遮罩，避免高光刺眼与文字模糊
 * - 浅色模式叠加柔和奶油渐变薄纱，保持整体明快通透
 */
export function buildPhotoWallpaperVisuals(params: {
  isDark: boolean;
  overlay: number;
  blurPx: number;
  darkAutoDim: boolean;
}): PhotoWallpaperVisuals {
  const { isDark, blurPx, darkAutoDim } = params;
  const clampedOverlay = Math.min(0.92, Math.max(0.3, params.overlay));
  const safeBlur = Math.min(16, Math.max(0, Math.round(blurPx)));
  const blurFilter = safeBlur > 0 ? ` blur(${safeBlur}px)` : '';
  const imgTransform = safeBlur > 0 ? 'scale(1.06)' : 'scale(1)';

  if (isDark) {
    if (darkAutoDim) {
      const centerAlpha = Math.max(
        0.56,
        Math.min(0.9, 0.34 + clampedOverlay * 0.58),
      );
      const topAlpha = Math.min(0.94, centerAlpha + 0.14);
      const bottomAlpha = Math.min(0.95, centerAlpha + 0.16);
      return {
        imgFilter: `brightness(0.42) contrast(1.06) saturate(0.76)${blurFilter}`,
        imgTransform,
        scrimBackground: `linear-gradient(180deg, rgba(14, 11, 10, ${topAlpha.toFixed(2)}) 0%, rgba(18, 14, 12, ${centerAlpha.toFixed(2)}) 26%, rgba(18, 14, 12, ${centerAlpha.toFixed(2)}) 74%, rgba(12, 9, 8, ${bottomAlpha.toFixed(2)}) 100%)`,
      };
    }
    const centerAlpha = Math.max(0.42, clampedOverlay);
    const topAlpha = Math.min(0.92, centerAlpha + 0.12);
    const bottomAlpha = Math.min(0.94, centerAlpha + 0.14);
    return {
      imgFilter: `brightness(0.74) saturate(0.88)${blurFilter}`,
      imgTransform,
      scrimBackground: `linear-gradient(180deg, rgba(14, 11, 10, ${topAlpha.toFixed(2)}) 0%, rgba(18, 14, 12, ${centerAlpha.toFixed(2)}) 26%, rgba(18, 14, 12, ${centerAlpha.toFixed(2)}) 74%, rgba(12, 9, 8, ${bottomAlpha.toFixed(2)}) 100%)`,
    };
  }

  const topAlpha = Math.min(0.95, clampedOverlay + 0.08);
  const bottomAlpha = Math.min(0.96, clampedOverlay + 0.1);
  return {
    imgFilter: safeBlur > 0 ? `blur(${safeBlur}px)` : 'none',
    imgTransform,
    scrimBackground: `linear-gradient(180deg, rgba(252, 245, 232, ${topAlpha.toFixed(2)}) 0%, rgba(252, 245, 232, ${clampedOverlay.toFixed(2)}) 26%, rgba(252, 245, 232, ${clampedOverlay.toFixed(2)}) 76%, rgba(252, 245, 232, ${bottomAlpha.toFixed(2)}) 100%)`,
  };
}

function encodeSvgDataUrl(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}")`;
}

/** 生成细腻柔和的无缝手绘平铺底纹 SVG Data URI（浅色/深色均清晰舒适不抢卡片内容） */
export function buildBgPatternDataUrl(
  pattern: BgPatternKey,
  isDark: boolean,
): { image: string; size: string } {
  const stroke = isDark ? 'rgba(244,224,200,0.16)' : 'rgba(116,84,58,0.14)';
  const fillSoft = isDark ? 'rgba(244,224,200,0.055)' : 'rgba(210,164,126,0.11)';
  const cheek = isDark ? 'rgba(255,162,148,0.22)' : 'rgba(255,146,130,0.20)';

  if (pattern === 'dots') {
    const dot = isDark ? 'rgba(240,218,194,0.14)' : 'rgba(112,82,58,0.13)';
    return {
      image: `radial-gradient(${dot} 1.3px, transparent 1.3px)`,
      size: '20px 20px',
    };
  }

  if (pattern === 'grid') {
    const line = isDark ? 'rgba(240,218,194,0.09)' : 'rgba(138,105,78,0.095)';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <path d="M24 0H0V24" fill="none" stroke="${line}" stroke-width="1"/>
    </svg>`;
    return { image: encodeSvgDataUrl(svg), size: '24px 24px' };
  }

  if (pattern === 'cats') {
    const catHead = (x: number, y: number, rot: number) =>
      `<g transform="translate(${x} ${y}) rotate(${rot})">
        <path d="M-11 -4 L-12 -13 L-4 -8 Q0 -9.5 4 -8 L12 -13 L11 -4 C14.5 1 13.5 9.5 0 10.5 C-13.5 9.5 -14.5 1 -11 -4 Z"
          fill="${fillSoft}" stroke="${stroke}" stroke-width="1.45" stroke-linejoin="round"/>
        <circle cx="-4.2" cy="0.5" r="1.15" fill="${stroke}"/>
        <circle cx="4.2" cy="0.5" r="1.15" fill="${stroke}"/>
        <circle cx="-7.2" cy="3.2" r="1.8" fill="${cheek}"/>
        <circle cx="7.2" cy="3.2" r="1.8" fill="${cheek}"/>
        <path d="M-2.2 3.2 Q-1.1 4.8 0 3.3 Q1.1 4.8 2.2 3.2" fill="none" stroke="${stroke}" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M-14.5 0.5 L-10.2 1.2 M-14.5 3.8 L-10.2 3.4 M10.2 1.2 L14.5 0.5 M10.2 3.4 L14.5 3.8"
          stroke="${stroke}" stroke-width="1.1" stroke-linecap="round"/>
      </g>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
      ${catHead(24, 24, -8)}
      ${catHead(72, 72, 8)}
    </svg>`;
    return { image: encodeSvgDataUrl(svg), size: '96px 96px' };
  }

  if (pattern === 'paws') {
    const paw = (x: number, y: number, rot: number) =>
      `<g transform="translate(${x} ${y}) rotate(${rot})" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.2">
        <ellipse cx="0" cy="4.5" rx="6.2" ry="4.6"/>
        <circle cx="-6" cy="-2.2" r="2.2"/>
        <circle cx="0" cy="-4.6" r="2.3"/>
        <circle cx="6" cy="-2.2" r="2.2"/>
      </g>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88" viewBox="0 0 88 88">
      ${paw(22, 22, -16)}
      ${paw(66, 66, 14)}
    </svg>`;
    return { image: encodeSvgDataUrl(svg), size: '88px 88px' };
  }

  if (pattern === 'hearts') {
    const heart = (x: number, y: number, rot: number, scale = 1) =>
      `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${scale})">
        <path d="M0 7 C-7 2 -9 -3 -5 -6 C-2.5 -7.8 0 -5.2 0 -3.2 C0 -5.2 2.5 -7.8 5 -6 C9 -3 7 2 0 7 Z"
          fill="${cheek}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>
      </g>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76" viewBox="0 0 76 76">
      ${heart(20, 20, -12, 1)}
      ${heart(58, 56, 12, 0.92)}
    </svg>`;
    return { image: encodeSvgDataUrl(svg), size: '76px 76px' };
  }

  // clouds
  const cloud = (x: number, y: number, s = 1) =>
    `<g transform="translate(${x} ${y}) scale(${s})">
      <path d="M-14 4 H14 C17 4 18.5 1.5 17.5 -1 C16.5 -3.2 13.8 -3.8 11.8 -3 C11.4 -7.5 7.2 -10.5 2.5 -9.5 C-0.5 -11.5 -5.8 -10.2 -7.2 -6 C-11 -6.2 -14.5 -3.5 -14.5 0.5 C-14.5 2.6 -14.3 4 -14 4 Z"
        fill="${fillSoft}" stroke="${stroke}" stroke-width="1.35" stroke-linejoin="round"/>
    </g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="104" height="80" viewBox="0 0 104 80">
    ${cloud(26, 22, 0.95)}
    ${cloud(78, 60, 0.85)}
  </svg>`;
  return { image: encodeSvgDataUrl(svg), size: '104px 80px' };
}

export function getBgSummaryLabel(
  bgMode: BgMode | undefined,
  bgColor: string | undefined,
  bgPattern: BgPatternKey | undefined,
  isDark = false,
  bgColorDark?: string,
): string {
  const mode = bgMode ?? 'solid';
  if (mode === 'image') return '自定义照片';
  if (mode === 'pattern') {
    const p = BG_PATTERN_PRESETS.find((x) => x.key === (bgPattern ?? 'cats'));
    return p ? p.label : '可爱图案';
  }
  const activeKey = (isDark ? bgColorDark || bgColor : bgColor) || 'cream';
  const c = BG_COLOR_PRESETS.find((x) => x.key === activeKey);
  if (c) return `纯色 · ${isDark ? c.darkLabel : c.label}`;
  return '纯色 · 自定义';
}
