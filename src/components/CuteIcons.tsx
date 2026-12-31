import type { ReactNode } from 'react';
import type { JournalIconKey } from '../types/models';

export type WashiVariant = 'peach' | 'sky' | 'butter';
export type CardFrameVariant = 'stitch' | 'scallop' | 'double' | 'corners';

export const WASHI_TRIO: WashiVariant[] = ['peach', 'sky', 'butter'];
export const CARD_FRAMES: CardFrameVariant[] = [
  'stitch',
  'scallop',
  'double',
  'corners',
];

function hashSeed(seed: string | number): number {
  const s = String(seed);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** 根据卡片标识稳定分配三色和纸胶带（粉白 / 蓝白 / 黄白） */
export function pickWashiVariant(seed: string | number): WashiVariant {
  return WASHI_TRIO[hashSeed(seed) % WASHI_TRIO.length];
}

/** 根据卡片标识稳定分配 4 种奶油手账边框 */
export function pickFrameVariant(seed: string | number): CardFrameVariant {
  return CARD_FRAMES[hashSeed(`${seed}_frame`) % CARD_FRAMES.length];
}

interface WashiTapeProps {
  variant?: WashiVariant;
  size?: 'sm' | 'md';
  position?: 'top-center' | 'top-left' | 'top-right';
  className?: string;
}

export function WashiTape({
  variant = 'peach',
  size = 'md',
  position = 'top-center',
  className = '',
}: WashiTapeProps) {
  const colorCls =
    variant === 'sky'
      ? 'washi-sky'
      : variant === 'butter'
        ? 'washi-butter'
        : 'washi-peach';

  const sizeCls = size === 'sm' ? 'h-[14px] w-[56px]' : 'h-[18px] w-[84px]';

  const posCls =
    position === 'top-left'
      ? '-top-[7px] left-5 -rotate-[3deg]'
      : position === 'top-right'
        ? '-top-[7px] right-5 rotate-[3deg]'
        : '-top-[9px] left-1/2 -translate-x-1/2 -rotate-[2deg]';

  return (
    <span
      aria-hidden="true"
      className={`washi-tape ${colorCls} ${sizeCls} ${posCls} ${className}`}
    />
  );
}

/** 多样式手账纸卡片容器：4 种奶油手账边框（缝线/波浪花边/双层奶盖/票根缺口）+ 三色贴纸 */
interface ScrapbookCardProps {
  variant?: CardFrameVariant;
  tape?: WashiVariant | false;
  tapeSize?: 'sm' | 'md';
  tapePosition?: 'top-center' | 'top-left' | 'top-right';
  className?: string;
  innerClassName?: string;
  children: ReactNode;
  onClick?: () => void;
  role?: string;
  tabIndex?: number;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
}

export function ScrapbookCard({
  variant = 'stitch',
  tape = false,
  tapeSize = 'sm',
  tapePosition = 'top-center',
  className = '',
  innerClassName = '',
  children,
  onClick,
  role,
  tabIndex,
  onKeyDown,
}: ScrapbookCardProps) {
  const outerCls =
    variant === 'scallop'
      ? 'scrapbook-frame-scallop rounded-[24px]'
      : variant === 'double'
        ? 'scrapbook-frame-double rounded-[26px] p-[6px]'
        : variant === 'corners'
          ? 'scrapbook-frame-corners rounded-[24px]'
          : 'scrapbook-frame-stitch rounded-[24px]';

  return (
    <div
      onClick={onClick}
      role={role}
      tabIndex={tabIndex}
      onKeyDown={onKeyDown}
      className={`relative ${outerCls} ${className}`}
    >
      {tape && (
        <WashiTape variant={tape} size={tapeSize} position={tapePosition} />
      )}

      {/* 缝线花边内框装饰 */}
      {variant === 'stitch' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[5px] z-[1] rounded-[19px] border-[1.4px] border-dashed border-[#DFC7AF]"
        />
      )}

      {/* 蕾丝小波浪上下饰边 */}
      {variant === 'scallop' && (
        <>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-[5px] z-[2] h-[7px] w-[calc(100%-2rem)]"
            viewBox="0 0 240 8"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M0 4 Q 6 0.8, 12 4 T 24 4 T 36 4 T 48 4 T 60 4 T 72 4 T 84 4 T 96 4 T 108 4 T 120 4 T 132 4 T 144 4 T 156 4 T 168 4 T 180 4 T 192 4 T 204 4 T 216 4 T 228 4 T 240 4"
              stroke="#DFC1A9"
              strokeWidth="1.6"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-[5px] z-[2] h-[7px] w-[calc(100%-2rem)]"
            viewBox="0 0 240 8"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M0 4 Q 6 7.2, 12 4 T 24 4 T 36 4 T 48 4 T 60 4 T 72 4 T 84 4 T 96 4 T 108 4 T 120 4 T 132 4 T 144 4 T 156 4 T 168 4 T 180 4 T 192 4 T 204 4 T 216 4 T 228 4 T 240 4"
              stroke="#DFC1A9"
              strokeWidth="1.6"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </>
      )}

      {/* 手账复古相片四角折痕饰边（无圆缺口，细腻耐看） */}
      {variant === 'corners' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-[7px] top-[7px] z-[6] h-3.5 w-3.5 rounded-tl-[8px] border-l-[2px] border-t-[2px] border-[#DFC0A3]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-[7px] top-[7px] z-[6] h-3.5 w-3.5 rounded-tr-[8px] border-r-[2px] border-t-[2px] border-[#DFC0A3]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[7px] left-[7px] z-[6] h-3.5 w-3.5 rounded-bl-[8px] border-b-[2px] border-l-[2px] border-[#DFC0A3]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[7px] right-[7px] z-[6] h-3.5 w-3.5 rounded-br-[8px] border-b-[2px] border-r-[2px] border-[#DFC0A3]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[5px] z-[1] rounded-[19px] border border-[#EDE0D0]"
          />
        </>
      )}

      {variant === 'double' ? (
        <div
          className={`relative z-[2] h-full w-full rounded-[20px] border-[1.5px] border-[#E5D3BE] bg-[#FFFDF9] ${innerClassName}`}
        >
          {children}
        </div>
      ) : (
        <div className={`relative z-[2] h-full w-full ${innerClassName}`}>
          {children}
        </div>
      )}
    </div>
  );
}

/** 封面图底部奶油波浪花边剪裁条（底部加厚 2px 并启用独立合成层，自动适配浅色/深色主题，杜绝亚像素黑线） */
export function PhotoWaveBottom({ fill }: { fill?: string }) {
  const resolvedFill = !fill || fill === '#FFFDF9' ? 'var(--bg-card)' : fill;
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 -bottom-[2px] z-[6] block h-[13px] w-full [transform:translateZ(0)]"
      viewBox="0 0 360 14"
      preserveAspectRatio="none"
      fill="none"
    >
      <path
        d="M0 7 Q 10 1, 20 7 T 40 7 T 60 7 T 80 7 T 100 7 T 120 7 T 140 7 T 160 7 T 180 7 T 200 7 T 220 7 T 240 7 T 260 7 T 280 7 T 300 7 T 320 7 T 340 7 T 360 7 L 360 14 L 0 14 Z"
        fill={resolvedFill}
      />
      <path
        d="M0 7 Q 10 1, 20 7 T 40 7 T 60 7 T 80 7 T 100 7 T 120 7 T 140 7 T 160 7 T 180 7 T 200 7 T 220 7 T 240 7 T 260 7 T 280 7 T 300 7 T 320 7 T 340 7 T 360 7"
        stroke="var(--frame-caramel)"
        strokeWidth="1.5"
        fill="none"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** 已复盘右侧迷你倾斜描边淡绿小勾（与顶部倾斜描边大数字呼应，更小巧精致） */
export function CuteTiltCheckIcon({ className = 'h-[16px] w-[16px]' }: { className?: string }) {
  return (
    <svg
      className={`inline-block shrink-0 -rotate-[8deg] drop-shadow-[1px_1.2px_0_#4B362A] ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4.2 12.8L9.6 18.2L20 6.2"
        stroke="#4B362A"
        strokeWidth="5.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.2 12.8L9.6 18.2L20 6.2"
        stroke="#88DA96"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 手绘感可爱奶油波浪分隔线 */
export function WavyRule({
  color = '#D9C3AC',
  className = 'flex-1 h-[9px]',
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 180 10"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M0 5 Q 7.5 1, 15 5 T 30 5 T 45 5 T 60 5 T 75 5 T 90 5 T 105 5 T 120 5 T 135 5 T 150 5 T 165 5 T 180 5"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** 标题下可爱小波浪丝带点缀 */
export function CuteWaveUnderline({
  color = '#FF9A8B',
  className = 'w-12 h-[7px]',
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 60 8"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2 5.5 Q 9 1, 16 5.5 T 30 5.5 T 44 5.5 T 58 5.5"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* =====================================================================
   底部导航栏 4 枚统一精细手绘奶油风图标（同比例、同粗细、同圆润高光质感）
   ===================================================================== */

/** 1. 手账：圆润奶油活页恋爱本 + 书签小尾巴 + 封面立体爱心 */
export function CuteBookIcon({ active = false }: { active?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {/* 底部露出一点小缎带书签 */}
      <path
        d="M19.5 24.5V29L22 27.3L24.5 29V24.5"
        fill="#FFE38D"
        stroke="#5A4032"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* 本子圆润主体 */}
      <rect
        x="6"
        y="4.5"
        width="20.5"
        height="21.5"
        rx="5.5"
        fill={active ? '#FFF9E8' : '#FFF4EE'}
        stroke="#5A4032"
        strokeWidth="2"
      />
      {/* 左侧浅蜜桃/奶油书脊 */}
      <path
        d="M11 4.8V25.7H10.5C7.9 25.7 6 23.8 6 21.2V9.3C6 6.7 7.9 4.8 10.5 4.8H11Z"
        fill={active ? '#FFE38D' : '#FFD6CC'}
      />
      <path d="M11.2 4.8V25.7" stroke="#5A4032" strokeWidth="1.8" />
      {/* 左侧两个可爱装订小扣 */}
      <path d="M4.2 10.5H7.8M4.2 19.5H7.8" stroke="#5A4032" strokeWidth="2.1" strokeLinecap="round" />
      {/* 封面高光小圆点 */}
      <path d="M14.5 8.2H17" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
      {/* 封面饱满小爱心 */}
      <path
        d="M19 19.4C19 19.4 14.3 16.5 14.3 13.5C14.3 11.9 15.5 10.8 16.9 10.8C17.8 10.8 18.6 11.3 19 12.1C19.4 11.3 20.2 10.8 21.1 10.8C22.5 10.8 23.7 11.9 23.7 13.5C23.7 16.5 19 19.4 19 19.4Z"
        fill={active ? '#FF8F7E' : '#FFA99C'}
        stroke="#5A4032"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 2. 日历：圆润台历本 + 双金属环 + 奶油顶栏 + 爱心纪念标 */
export function CuteCalendarIcon({ active = false }: { active?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {/* 台历圆润主体 */}
      <rect
        x="4.8"
        y="6.8"
        width="22.4"
        height="20.2"
        rx="5.8"
        fill="#FFFDF8"
        stroke="#5A4032"
        strokeWidth="2"
      />
      {/* 顶部蜜桃/奶油色栏 */}
      <path
        d="M5 12.8H27V12.2C27 9.2 24.6 7 21.6 7H10.4C7.4 7 5 9.2 5 12.2V12.8Z"
        fill={active ? '#FFE38D' : '#FFD9A8'}
        stroke="#5A4032"
        strokeWidth="1.8"
      />
      {/* 顶部高光 */}
      <path d="M9 9.7H12" stroke="#FFFDF8" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
      {/* 两个圆润装订小环 */}
      <rect x="9.5" y="3.5" width="3" height="5.5" rx="1.5" fill="#FFFDF8" stroke="#5A4032" strokeWidth="1.8" />
      <rect x="19.5" y="3.5" width="3" height="5.5" rx="1.5" fill="#FFFDF8" stroke="#5A4032" strokeWidth="1.8" />
      {/* 中间小爱心日期标记 + 两侧小圆点 */}
      <path
        d="M16 23.2C16 23.2 12.1 20.8 12.1 18.3C12.1 17 13.1 16 14.3 16C15.1 16 15.7 16.4 16 17.1C16.3 16.4 16.9 16 17.7 16C18.9 16 19.9 17 19.9 18.3C19.9 20.8 16 23.2 16 23.2Z"
        fill={active ? '#FF8F7E' : '#FFA99C'}
        stroke="#5A4032"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="9.2" cy="19.5" r="1.3" fill="#F2C6B8" />
      <circle cx="22.8" cy="19.5" r="1.3" fill="#F2C6B8" />
    </svg>
  );
}

/** 3. 计划：同系列圆润手账便签贴纸 + 顶头小纸胶带 + 星星与小勾 */
export function CutePlanIcon({ active = false }: { active?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {/* 圆润奶油便签纸主体 */}
      <rect
        x="5.5"
        y="6.2"
        width="21"
        height="21.2"
        rx="5.6"
        fill={active ? '#FFF9E8' : '#FFFDF8'}
        stroke="#5A4032"
        strokeWidth="2"
      />
      {/* 顶头一小段斜贴可爱纸胶带 */}
      <rect
        x="10.2"
        y="3.6"
        width="11.6"
        height="4.8"
        rx="2"
        transform="rotate(-3 16 6)"
        fill={active ? '#FFE38D' : '#CBE5F9'}
        stroke="#5A4032"
        strokeWidth="1.7"
      />
      {/* 第一行：蜜桃小对勾 + 圆润横线 */}
      <path
        d="M9.8 14.3L11.6 16.2L14.8 12.6"
        stroke="#E26255"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M17.2 14.6H22.2" stroke="#5A4032" strokeWidth="2" strokeLinecap="round" />
      {/* 第二行：圆润奶油小圆星 + 横线 */}
      <circle
        cx="12"
        cy="21"
        r="2.3"
        fill="#FFE38D"
        stroke="#5A4032"
        strokeWidth="1.5"
      />
      <path d="M17.2 21H22.2" stroke="#5A4032" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** 4. 我的：与前三个同系列的圆润奶油个人手账名片（统一文具卡片轮廓、顶扣与可爱小人徽章） */
export function CuteProfileIcon({ active = false }: { active?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {/* 顶部小吊环扣 */}
      <rect
        x="12"
        y="3.6"
        width="8"
        height="4.4"
        rx="2.2"
        fill={active ? '#FFE38D' : '#FFD9A8'}
        stroke="#5A4032"
        strokeWidth="1.8"
      />
      {/* 圆润奶油名片卡主体（与手账/日历/计划完全同轮廓体量） */}
      <rect
        x="4.8"
        y="6.8"
        width="22.4"
        height="20.4"
        rx="5.6"
        fill={active ? '#FFF9E8' : '#FFFDF8'}
        stroke="#5A4032"
        strokeWidth="2"
      />
      {/* 左侧可爱小头像框 */}
      <circle
        cx="12.2"
        cy="14.6"
        r="2.6"
        fill={active ? '#FF8F7E' : '#FFA99C'}
        stroke="#5A4032"
        strokeWidth="1.65"
      />
      <path
        d="M8.3 22.4C8.6 19.7 10.2 18.4 12.2 18.4C14.2 18.4 15.8 19.7 16.1 22.4"
        fill={active ? '#FFE38D' : '#FFD6CC'}
        stroke="#5A4032"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* 右侧手账名片信息小横线 + 迷你小点 */}
      <path d="M18.6 13.8H23.2" stroke="#5A4032" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M18.6 17.8H22.2" stroke="#5A4032" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="20.2" cy="21.4" r="1.4" fill="#FFE38D" stroke="#5A4032" strokeWidth="1.3" />
    </svg>
  );
}

/** 照片墙角落手绘小图钉（三色奶油钉帽 + 高光点 + 微型针脚投影） */
export function CutePushpinIcon({
  variant = 'peach',
  tilt = 'left',
  className = 'h-6 w-6',
}: {
  variant?: WashiVariant;
  tilt?: 'left' | 'right';
  className?: string;
}) {
  const headFill =
    variant === 'sky'
      ? '#9AD0F5'
      : variant === 'butter'
        ? '#FFE07A'
        : '#FF9B8C';
  const rimFill =
    variant === 'sky'
      ? '#74B5E3'
      : variant === 'butter'
        ? '#F2C550'
        : '#EA7A6B';

  return (
    <svg
      className={`${className} ${tilt === 'left' ? '-rotate-[16deg]' : 'rotate-[16deg]'} drop-shadow-[0_2px_2px_rgba(75,54,42,0.22)]`}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
    >
      {/* 小针脚 */}
      <path
        d="M14 17.5L14 24.5"
        stroke="#7D6252"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* 针座小阴影椭圆 */}
      <ellipse cx="14" cy="24.5" rx="2.6" ry="1.1" fill="rgba(75,54,42,0.22)" />
      {/* 图钉下层小底座 */}
      <ellipse
        cx="14"
        cy="16.5"
        rx="6.2"
        ry="2.8"
        fill={rimFill}
        stroke="#5A4032"
        strokeWidth="1.7"
      />
      {/* 圆润饱满图钉大头 */}
      <circle
        cx="14"
        cy="11.2"
        r="6.2"
        fill={headFill}
        stroke="#5A4032"
        strokeWidth="1.8"
      />
      {/* 奶油高光小弧 */}
      <path
        d="M10.8 9.2C11.4 7.9 12.6 7.3 13.9 7.3"
        stroke="#FFFDF9"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 7 枚手绘奶油风纪念日/倒数日专属图标（无缝兼容旧数据 Emoji 键名，彻底告别违和系统 Emoji） */
export const ANNIVERSARY_ICON_OPTIONS: Array<{ key: string; label: string }> = [
  { key: '💕', label: '双心' },
  { key: '🎂', label: '蛋糕' },
  { key: '💍', label: '戒指' },
  { key: '✈️', label: '旅行' },
  { key: '🌸', label: '樱花' },
  { key: '🎉', label: '礼物' },
  { key: '🏔️', label: '山景' },
];

export function AnniversaryBadgeIcon({
  icon,
  size = 18,
  className = '',
}: {
  icon?: string;
  size?: number;
  className?: string;
}) {
  const key = icon || '💕';

  // 🎂 手绘草莓奶油小蛋糕
  if (key === '🎂') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        className={`inline-block shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M14 4.2C15.3 5.7 15.3 7.4 14 8.2C12.7 7.4 12.7 5.7 14 4.2Z" fill="#FFB24C" stroke="#5A4032" strokeWidth="1.35" />
        <path d="M14 8.2V11" stroke="#5A4032" strokeWidth="1.7" strokeLinecap="round" />
        <rect x="5" y="11.2" width="18" height="11.8" rx="3.8" fill="#FFFDF8" stroke="#5A4032" strokeWidth="1.7" />
        <path
          d="M5 15.3C6.7 16.8 8.5 16.8 10 15.3C11.5 16.8 13 16.8 14 15.3C15 16.8 16.5 16.8 18 15.3C19.5 16.8 21.3 16.8 23 15.3V14.4C23 12.6 21.6 11.2 19.8 11.2H8.2C6.4 11.2 5 12.6 5 14.4V15.3Z"
          fill="#FFA395"
          stroke="#5A4032"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 💍 手绘奶油小钻戒
  if (key === '💍') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        className={`inline-block shrink-0 ${className}`}
        aria-hidden="true"
      >
        <circle cx="14" cy="17.2" r="7" stroke="#E5B74F" strokeWidth="3.2" />
        <circle cx="14" cy="17.2" r="7" stroke="#5A4032" strokeWidth="1.5" />
        <path
          d="M10.4 8.2L12.1 5.5H15.9L17.6 8.2L14 11.5L10.4 8.2Z"
          fill="#CBE7FA"
          stroke="#5A4032"
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
        <path d="M12.4 7.5H15.6" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }

  // ✈️ 手绘晴空纸飞机
  if (key === '✈️') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        className={`inline-block shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M23.5 5.4L5 12.2C4.1 12.5 4.2 13.8 5.1 14.1L11.4 16L14.2 22.1C14.6 23 15.9 22.9 16.3 22L23.8 6.4C24 5.8 23.9 5.2 23.5 5.4Z"
          fill="#BFE0F7"
          stroke="#5A4032"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M11.4 16L22.6 6.5" stroke="#5A4032" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  // 🌸 手绘五瓣奶油樱花
  if (key === '🌸') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        className={`inline-block shrink-0 ${className}`}
        aria-hidden="true"
      >
        <g transform="translate(14 14)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <path
              key={deg}
              transform={`rotate(${deg})`}
              d="M0 0 C-2.8 -2.8 -4.3 -7.4 -1.8 -9.7 L0 -8.2 L1.8 -9.7 C4.3 -7.4 2.8 -2.8 0 0Z"
              fill="#FFD0DC"
              stroke="#5A4032"
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
          ))}
        </g>
        <circle cx="14" cy="14" r="2.6" fill="#FFE38D" stroke="#5A4032" strokeWidth="1.4" />
      </svg>
    );
  }

  // 🎉 手绘奶油小礼物盒
  if (key === '🎉') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        className={`inline-block shrink-0 ${className}`}
        aria-hidden="true"
      >
        <rect x="6" y="12.5" width="16" height="10.5" rx="3" fill="#FFFDF8" stroke="#5A4032" strokeWidth="1.7" />
        <rect x="4.8" y="9.2" width="18.4" height="4.2" rx="1.8" fill="#FFE38D" stroke="#5A4032" strokeWidth="1.65" />
        <path d="M14 9.5V22.8" stroke="#FF9A8B" strokeWidth="2.8" />
        <path d="M14 9.5V22.8" stroke="#5A4032" strokeWidth="1.3" />
        <path
          d="M14 9.2C12.2 6.4 9.2 6.2 9.4 8.2C9.6 9.5 11.8 9.4 14 9.2ZM14 9.2C15.8 6.4 18.8 6.2 18.6 8.2C18.4 9.5 16.2 9.4 14 9.2Z"
          fill="#FFA495"
          stroke="#5A4032"
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 🏔️ 手绘暖阳雪顶小山峰
  if (key === '🏔️') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        className={`inline-block shrink-0 ${className}`}
        aria-hidden="true"
      >
        <circle cx="20.4" cy="8.2" r="3" fill="#FFE07A" stroke="#5A4032" strokeWidth="1.45" />
        <path
          d="M4.5 22L12.2 8.8L17.4 17.4L19.8 14L24 22H4.5Z"
          fill="#E8C7A5"
          stroke="#5A4032"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M9.7 13.1L12.2 8.8L14.5 12.7L12.8 12.1L11.6 13.3L9.7 13.1Z"
          fill="#FFFDF9"
          stroke="#5A4032"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 默认 💕：手绘奶油双心（柔和珊瑚主心 + 奶油黄迷你副心 + 白色高光，与整体奶油手账 100% 协调）
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      className={`inline-block shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12.6 22.8C12.6 22.8 4.4 17.6 4.4 11.4C4.4 8.3 6.7 6.2 9.4 6.2C11 6.2 12.1 7.1 12.6 8.3C13.1 7.1 14.2 6.2 15.8 6.2C18.5 6.2 20.8 8.3 20.8 11.4C20.8 17.6 12.6 22.8 12.6 22.8Z"
        fill="#FF9D8E"
        stroke="#5A4032"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M7.6 10.6C7.8 9.2 8.8 8.4 10 8.3" stroke="#FFFDF9" strokeWidth="1.7" strokeLinecap="round" />
      <path
        d="M21.2 12.4C21.2 12.4 17.6 10.1 17.6 7.4C17.6 6 18.6 5 19.8 5C20.5 5 21 5.4 21.2 6C21.4 5.4 21.9 5 22.6 5C23.8 5 24.8 6 24.8 7.4C24.8 10.1 21.2 12.4 21.2 12.4Z"
        fill="#FFE38D"
        stroke="#5A4032"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 可爱小爱心图标 */
export function CuteMiniHeart({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 16.5C10 16.5 3.5 12.4 3.5 7.7C3.5 5.4 5.3 3.7 7.4 3.7C8.7 3.7 9.6 4.4 10 5.3C10.4 4.4 11.3 3.7 12.6 3.7C14.7 3.7 16.5 5.4 16.5 7.7C16.5 12.4 10 16.5 10 16.5Z"
        fill="#FF9A8B"
        stroke="#5A4032"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* =====================================================================
   8 枚手绘奶油风多手账本专属贴纸图标（柔和底色阴影、高光、腮红与细节插画）
   ===================================================================== */
export const JOURNAL_ICON_OPTIONS: Array<{ key: JournalIconKey; label: string }> = [
  { key: 'bear', label: '奶油熊' },
  { key: 'heart', label: '草莓心' },
  { key: 'sakura', label: '奶油樱' },
  { key: 'cat', label: '布丁猫' },
  { key: 'camera', label: '拍立得' },
  { key: 'cake', label: '小蛋糕' },
  { key: 'plane', label: '去旅行' },
  { key: 'cloud', label: '软绵云' },
];

export function JournalBookIcon({
  icon,
  size = 24,
}: {
  icon: JournalIconKey;
  size?: number;
}) {
  if (icon === 'bear') {
    // 软糯日系奶油小熊（干净圆润麻薯脸型、低眼位水灵点睛、粉颊微笑，小尺寸也超级耐看）
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        {/* 圆滚滚双耳 */}
        <circle cx="9.6" cy="11.2" r="4.4" fill="#F0CCA6" stroke="#5A4032" strokeWidth="1.85" />
        <circle cx="9.6" cy="11.4" r="2" fill="#FFB9AE" />
        <circle cx="26.4" cy="11.2" r="4.4" fill="#F0CCA6" stroke="#5A4032" strokeWidth="1.85" />
        <circle cx="26.4" cy="11.4" r="2" fill="#FFB9AE" />
        {/* 胖嘟嘟下宽上圆小熊麻薯脸 */}
        <path
          d="M18 10C11.4 10 6.8 14.3 6.8 20.6C6.8 26.2 11.4 29.6 18 29.6C24.6 29.6 29.2 26.2 29.2 20.6C29.2 14.3 24.6 10 18 10Z"
          fill="#FFF4E0"
          stroke="#5A4032"
          strokeWidth="1.85"
          strokeLinejoin="round"
        />
        {/* 柔光小嘴椭圆 */}
        <ellipse cx="18" cy="23.4" rx="4.2" ry="3" fill="#FFFFFF" />
        {/* 宽距低眼位萌眼 + 亮点 */}
        <circle cx="13" cy="19.8" r="1.5" fill="#4B362A" />
        <circle cx="12.5" cy="19.2" r="0.5" fill="#FFFFFF" />
        <circle cx="23" cy="19.8" r="1.5" fill="#4B362A" />
        <circle cx="22.5" cy="19.2" r="0.5" fill="#FFFFFF" />
        {/* 软嫩椭圆形腮红 */}
        <ellipse cx="10.2" cy="22.4" rx="2.1" ry="1.2" fill="#FFA497" opacity="0.82" />
        <ellipse cx="25.8" cy="22.4" rx="2.1" ry="1.2" fill="#FFA497" opacity="0.82" />
        {/* 小巧圆鼻与治愈微笑 */}
        <ellipse cx="18" cy="22" rx="1.35" ry="0.95" fill="#5A4032" />
        <path
          d="M16.2 23.8C17 24.7 19 24.7 19.8 23.8"
          stroke="#5A4032"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (icon === 'heart') {
    // 软蓬草莓奶油双层爱心 + 亮面高光 + 漂浮小爱心
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path
          d="M17.5 29.4C17.5 29.4 6 22.2 6 13.8C6 9.6 9.1 6.6 12.9 6.6C15.1 6.6 16.8 7.8 17.5 9.5C18.2 7.8 19.9 6.6 22.1 6.6C25.9 6.6 29 9.6 29 13.8C29 22.2 17.5 29.4 17.5 29.4Z"
          fill="#FFA395"
          stroke="#5A4032"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        {/* 奶油内芯柔光 */}
        <path
          d="M10.4 13.2C10.5 11.1 11.9 9.8 13.8 9.6"
          stroke="#FFFDF8"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="10.2" cy="16.4" r="1" fill="#FFFDF8" />
        {/* 笑眼小腮红增加手绘温度 */}
        <circle cx="14.5" cy="16.5" r="1.1" fill="#5A4032" />
        <circle cx="20.5" cy="16.5" r="1.1" fill="#5A4032" />
        <path d="M16.2 18.6C16.9 19.4 18.1 19.4 18.8 18.6" stroke="#5A4032" strokeWidth="1.4" strokeLinecap="round" />
        {/* 右上漂浮迷你奶油心 */}
        <path
          d="M29.4 10.6C29.4 10.6 26.8 8.9 26.8 7.1C26.8 6.1 27.6 5.4 28.4 5.4C28.9 5.4 29.2 5.7 29.4 6.1C29.6 5.7 29.9 5.4 30.4 5.4C31.2 5.4 32 6.1 32 7.1C32 8.9 29.4 10.6 29.4 10.6Z"
          fill="#FFE38D"
          stroke="#5A4032"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (icon === 'sakura') {
    // 手绘五瓣缺口小樱花 + 金黄花蕊 + 飘落花瓣
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <g transform="translate(18 18)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <path
              key={deg}
              transform={`rotate(${deg})`}
              d="M0 0 C-3.6 -3.5 -5.4 -9.5 -2.2 -12.4 L0 -10.5 L2.2 -12.4 C5.4 -9.5 3.6 -3.5 0 0Z"
              fill="#FFD1DC"
              stroke="#5A4032"
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
          ))}
        </g>
        {/* 奶油嫩粉内蕊晕染 */}
        <circle cx="18" cy="18" r="4.3" fill="#FF9EB4" opacity="0.5" />
        <circle cx="18" cy="18" r="3" fill="#FFE38D" stroke="#5A4032" strokeWidth="1.6" />
        <circle cx="17.2" cy="17.2" r="0.8" fill="#FFFDF8" />
        {/* 右下小叶 */}
        <path
          d="M27.2 26.8C29.6 26.2 31.2 27.4 31.4 29.4C29.4 29.8 27.8 28.8 27.2 26.8Z"
          fill="#B6DFB8"
          stroke="#5A4032"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (icon === 'cat') {
    // 软乎乎奶油布丁团子猫（圆润猫耳、单侧暖焦糖斑点、宽距萌眼与温柔小粉鼻，清爽零杂乱）
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        {/* 柔和圆角猫耳 + 团子脸轮廓 */}
        <path
          d="M8.6 15.2C7.4 11.4 8.2 7.8 10.4 7.8C12 7.8 13.8 9.6 15 11.2C16 11 17 10.9 18 10.9C19 10.9 20 11 21 11.2C22.2 9.6 24 7.8 25.6 7.8C27.8 7.8 28.6 11.4 27.4 15.2C28.8 17.1 29.5 19.3 29.5 21.4C29.5 26.4 24.5 29.6 18 29.6C11.5 29.6 6.5 26.4 6.5 21.4C6.5 19.3 7.2 17.1 8.6 15.2Z"
          fill="#FFFDF9"
          stroke="#5A4032"
          strokeWidth="1.85"
          strokeLinejoin="round"
        />
        {/* 右上耳一抹焦糖奶油布丁斑 */}
        <path
          d="M21.2 11.8C22.6 10.3 24.1 8.8 25.3 8.9C26.7 9 27.2 11.6 26.4 14.5C24.5 14.4 22.3 13.4 21.2 11.8Z"
          fill="#F5D3A8"
        />
        {/* 左耳软粉内耳 */}
        <path
          d="M10.4 13.5C9.8 11.5 10.2 10 11.1 10C11.8 10 12.8 11.1 13.3 12.2Z"
          fill="#FFB9AE"
        />
        {/* 宽距水灵大萌眼 */}
        <circle cx="13.2" cy="20.4" r="1.5" fill="#4B362A" />
        <circle cx="12.7" cy="19.8" r="0.5" fill="#FFFFFF" />
        <circle cx="22.8" cy="20.4" r="1.5" fill="#4B362A" />
        <circle cx="22.3" cy="19.8" r="0.5" fill="#FFFFFF" />
        {/* 粉嫩椭圆形腮红 */}
        <ellipse cx="10.2" cy="22.8" rx="2" ry="1.15" fill="#FFA497" opacity="0.82" />
        <ellipse cx="25.8" cy="22.8" rx="2" ry="1.15" fill="#FFA497" opacity="0.82" />
        {/* 小粉鼻与可爱猫嘴 */}
        <ellipse cx="18" cy="21.8" rx="1.1" ry="0.75" fill="#FF9A8B" />
        <path
          d="M16 23.4C16.7 24.2 17.5 24 18 23.2C18.5 24 19.3 24.2 20 23.4"
          stroke="#5A4032"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (icon === 'camera') {
    // 奶油复古拍立得相机（奶油机身、蜜桃饰带、双层海盐镜头与高光闪光灯）
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        {/* 顶部快门小按钮 */}
        <rect x="8.2" y="6.2" width="4.4" height="3" rx="1.4" fill="#FFA495" stroke="#5A4032" strokeWidth="1.6" />
        {/* 机身圆润主体 */}
        <rect x="5" y="8.6" width="26" height="20.4" rx="5.5" fill="#FFFBF2" stroke="#5A4032" strokeWidth="1.9" />
        {/* 中间蜜桃色复古饰带 */}
        <rect x="6" y="16.2" width="24" height="5.6" fill="#FFD9D0" />
        {/* 左侧闪光灯 */}
        <rect x="8.2" y="11.4" width="5" height="3.2" rx="1.4" fill="#FFE38D" stroke="#5A4032" strokeWidth="1.4" />
        {/* 中央复古圆镜头 */}
        <circle cx="19" cy="19.2" r="6.4" fill="#FFFDF8" stroke="#5A4032" strokeWidth="1.9" />
        <circle cx="19" cy="19.2" r="4.2" fill="#BFE0F7" stroke="#5A4032" strokeWidth="1.5" />
        <circle cx="17.4" cy="17.5" r="1.4" fill="#FFFFFF" />
        <circle cx="20.6" cy="20.8" r="0.7" fill="#FFFFFF" opacity="0.85" />
        {/* 右上小爱心取景窗 */}
        <circle cx="27" cy="12.6" r="1.3" fill="#FF9A8B" />
      </svg>
    );
  }

  if (icon === 'cake') {
    // 奶油草莓小蛋糕（滴落草莓酱 + 顶上大草莓与绿叶 + 软绵蛋糕胚）
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        {/* 小蛋糕盘底影 */}
        <ellipse cx="18" cy="29.2" rx="12" ry="2.2" fill="#E8D3BD" />
        {/* 蛋糕主体 */}
        <rect x="7" y="15.5" width="22" height="13.2" rx="4.5" fill="#FFFBF2" stroke="#5A4032" strokeWidth="1.9" />
        {/* 夹心奶黄层 */}
        <path d="M8 23.6H28" stroke="#FFE38D" strokeWidth="2.8" strokeLinecap="round" />
        {/* 波浪滴落草莓奶油顶 */}
        <path
          d="M7 19.6C8.8 21.4 10.8 21.4 12.5 19.6C14.2 21.4 16.2 21.4 18 19.6C19.8 21.4 21.8 21.4 23.5 19.6C25.2 21.4 27.2 21.4 29 19.6V18.2C29 16.1 27.3 14.5 25.2 14.5H10.8C8.7 14.5 7 16.1 7 18.2V19.6Z"
          fill="#FFA596"
          stroke="#5A4032"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        {/* 顶上奶油团 + 小草莓 */}
        <path
          d="M15.2 13.8C15.2 10.4 16.6 8.2 18 8.2C19.4 8.2 20.8 10.4 20.8 13.8C20.8 14.8 19.6 15.2 18 15.2C16.4 15.2 15.2 14.8 15.2 13.8Z"
          fill="#FF7D6E"
          stroke="#5A4032"
          strokeWidth="1.6"
        />
        <path d="M18 8.4L15.4 6.8M18 8.4L20.6 6.8" stroke="#76B882" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="17.2" cy="11.2" r="0.6" fill="#FFFDF8" />
        <circle cx="19" cy="12.5" r="0.6" fill="#FFFDF8" />
      </svg>
    );
  }

  if (icon === 'plane') {
    // 手绘圆润小纸飞机 + 软绵小白云 + 虚线航迹
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        {/* 左下柔和奶油小云朵 */}
        <path
          d="M7.5 29.2H16.2C18 29.2 19.4 27.8 19.4 26.2C19.4 24.6 18.1 23.4 16.6 23.3C16.1 21.1 14.2 19.6 11.9 19.6C9.5 19.6 7.5 21.3 7.1 23.5C5.6 23.8 4.5 25 4.5 26.5C4.5 28 5.8 29.2 7.5 29.2Z"
          fill="#FFFDF8"
          stroke="#5A4032"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* 虚线小航迹 */}
        <path
          d="M17.5 21.5C19 20.4 20.5 19.8 21.6 18.8"
          stroke="#EB9789"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeDasharray="2.2 3.2"
        />
        {/* 圆润晴空蓝小纸飞机 */}
        <path
          d="M30 7.2L10.4 14.6C9.3 15 9.4 16.6 10.5 16.9L17.4 19L20.5 25.6C21 26.6 22.5 26.5 22.9 25.4L30.5 8.3C30.8 7.6 30.6 7 30 7.2Z"
          fill="#BFE0F7"
          stroke="#5A4032"
          strokeWidth="1.85"
          strokeLinejoin="round"
        />
        <path d="M17.4 19L29.4 8.2" stroke="#5A4032" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M17.4 19L20.2 24.4" stroke="#89BEE6" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  // cloud：蓬松微笑软绵云 + 迷你彩虹弯弧
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      {/* 右上探出一点奶油小彩虹 */}
      <path d="M19.5 13.8A7.5 7.5 0 0 1 30.8 17.5" stroke="#FFA495" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M21 14.8A5.4 5.4 0 0 1 28.8 17.5" stroke="#FFE38D" strokeWidth="2.2" strokeLinecap="round" />
      {/* 蓬松软云本体 */}
      <path
        d="M10.4 27.6H25.2C28.4 27.6 31 25.1 31 22C31 19.2 28.8 16.8 26 16.5C25.2 12.4 21.7 9.4 17.5 9.4C13.3 9.4 9.8 12.5 9 16.6C6.4 17.1 4.5 19.4 4.5 22.1C4.5 25.2 7.1 27.6 10.4 27.6Z"
        fill="#FFFDF9"
        stroke="#5A4032"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* 云朵柔和奶蓝底影 */}
      <path d="M10.6 25.6H24.8" stroke="#E5F2FC" strokeWidth="2.6" strokeLinecap="round" />
      {/* 微笑小表情 + 腮红 */}
      <circle cx="14.4" cy="20.4" r="1.4" fill="#4B362A" />
      <circle cx="21.6" cy="20.4" r="1.4" fill="#4B362A" />
      <ellipse cx="11.8" cy="22.4" rx="1.7" ry="1" fill="#FFA699" opacity="0.82" />
      <ellipse cx="24.2" cy="22.4" rx="1.7" ry="1" fill="#FFA699" opacity="0.82" />
      <path d="M16.4 22.2C17.2 23.2 18.8 23.2 19.6 22.2" stroke="#5A4032" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
