import type { BgMode, BgPatternKey } from '../types/models';
import { isHexColor, normalizeHex } from './colorUtils';

export interface BgColorPreset {
  key: string;
  label: string;
  lightHex: string;
  darkHex: string;
  swatch: string;
}

export const BG_COLOR_PRESETS: BgColorPreset[] = [
  { key: 'cream', label: '暖奶油', lightHex: '#FCF5E8', darkHex: '#1D1714', swatch: '#FCF5E8' },
  { key: 'ivory', label: '奶昔白', lightHex: '#FFFDF9', darkHex: '#1A1715', swatch: '#FFFDF9' },
  { key: 'blush', label: '蜜桃粉', lightHex: '#FDF0EE', darkHex: '#251918', swatch: '#FBE0DC' },
  { key: 'butter', label: '浅鹅黄', lightHex: '#FDF5DB', darkHex: '#231E15', swatch: '#FCE8AE' },
  { key: 'mint', label: '海盐绿', lightHex: '#ECF6EE', darkHex: '#16211A', swatch: '#D3EDD8' },
  { key: 'sky', label: '晴空蓝', lightHex: '#ECF4FC', darkHex: '#161E26', swatch: '#CDE3F8' },
  { key: 'lavender', label: '芋泥紫', lightHex: '#F4EDFA', darkHex: '#1F1826', swatch: '#E2D2F5' },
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

/** 将任意浅色自定义 Hex 在深色模式下柔和压暗，保持护眼与高可读性 */
function darkenHexForDarkMode(hex: string): string {
  const clean = normalizeHex(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // 混合入深咖啡基底 #1D1714，仅保留 14% 原色色相
  const dr = Math.round(29 * 0.86 + r * 0.14);
  const dg = Math.round(23 * 0.86 + g * 0.14);
  const db = Math.round(20 * 0.86 + b * 0.14);
  return `#${dr.toString(16).padStart(2, '0')}${dg.toString(16).padStart(2, '0')}${db.toString(16).padStart(2, '0')}`;
}

export function resolveBgColorHex(
  bgColor: string | undefined,
  isDark: boolean,
): string {
  const key = bgColor || 'cream';
  const preset = BG_COLOR_PRESETS.find((p) => p.key === key);
  if (preset) {
    return isDark ? preset.darkHex : preset.lightHex;
  }
  if (isHexColor(key)) {
    return isDark ? darkenHexForDarkMode(key) : normalizeHex(key);
  }
  return isDark ? '#1D1714' : '#FCF5E8';
}

export function getBgColorRawHexForPicker(bgColor: string | undefined): string {
  const key = bgColor || 'cream';
  const preset = BG_COLOR_PRESETS.find((p) => p.key === key);
  if (preset) return preset.lightHex;
  if (isHexColor(key)) return normalizeHex(key);
  return '#FCF5E8';
}

function encodeSvgDataUrl(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}")`;
}

/** 生成细腻柔和的无缝手绘平铺底纹 SVG Data URI（浅色/深色均清晰舒适不抢卡片内容） */
export function buildBgPatternDataUrl(
  pattern: BgPatternKey,
  isDark: boolean,
): { image: string; size: string } {
  const stroke = isDark ? 'rgba(240,218,194,0.13)' : 'rgba(116,84,58,0.14)';
  const fillSoft = isDark ? 'rgba(240,218,194,0.08)' : 'rgba(210,164,126,0.11)';
  const cheek = isDark ? 'rgba(255,164,149,0.16)' : 'rgba(255,146,130,0.20)';

  if (pattern === 'dots') {
    const dot = isDark ? 'rgba(232,207,180,0.12)' : 'rgba(112,82,58,0.13)';
    return {
      image: `radial-gradient(${dot} 1.3px, transparent 1.3px)`,
      size: '20px 20px',
    };
  }

  if (pattern === 'grid') {
    const line = isDark ? 'rgba(232,207,180,0.08)' : 'rgba(138,105,78,0.095)';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
      <path d="M24 0H0V24" fill="none" stroke="${line}" stroke-width="1"/>
    </svg>`;
    return { image: encodeSvgDataUrl(svg), size: '24px 24px' };
  }

  if (pattern === 'cats') {
    // 两只斜向错落的手绘小猫头，带小尖耳、豆豆眼、w小嘴与胡须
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
): string {
  const mode = bgMode ?? 'solid';
  if (mode === 'image') return '自定义照片';
  if (mode === 'pattern') {
    const p = BG_PATTERN_PRESETS.find((x) => x.key === (bgPattern ?? 'cats'));
    return p ? p.label : '可爱图案';
  }
  const c = BG_COLOR_PRESETS.find((x) => x.key === (bgColor ?? 'cream'));
  return c ? `纯色 · ${c.label}` : '纯色 · 自定义';
}
