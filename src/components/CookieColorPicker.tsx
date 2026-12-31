import { Check, Palette } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { hexToHsl, hslToHex, isHexColor } from '../utils/colorUtils';

export interface SwatchOption {
  key: string;
  label: string;
  color: string; // hex
}

interface CookieColorDialProps {
  hex: string;
  onChange: (nextHex: string) => void;
  minLightness?: number;
  maxLightness?: number;
  onClose?: () => void;
}

/** 奶油手账风圆形色轮调色仪表盘（支持鼠标与触屏顺滑拖拽调色） */
export function CookieColorDial({
  hex,
  onChange,
  minLightness = 60,
  maxLightness = 90,
  onClose,
}: CookieColorDialProps) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const initial = hexToHsl(hex);
  const [hue, setHue] = useState(initial.h);
  const [sat, setSat] = useState(Math.max(24, Math.min(92, initial.s || 72)));
  const [lig, setLig] = useState(
    Math.max(minLightness, Math.min(maxLightness, initial.l || 78)),
  );

  // 外部点预设色块时同步色盘指针
  useEffect(() => {
    if (!isHexColor(hex)) return;
    const parsed = hexToHsl(hex);
    setHue(parsed.h);
    setSat(Math.max(24, Math.min(92, parsed.s || 72)));
    setLig(Math.max(minLightness, Math.min(maxLightness, parsed.l || 78)));
  }, [hex, minLightness, maxLightness]);

  const emitColor = (nextH: number, nextS: number, nextL: number) => {
    const nextHex = hslToHex(nextH, nextS, nextL);
    onChange(nextHex);
  };

  const updateHueFromClientPoint = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    // 0 deg 在顶部 12 点钟方向，与 CSS conic-gradient 默认 0deg 完全对齐
    const rad = Math.atan2(clientY - cy, clientX - cx);
    const deg = ((rad * 180) / Math.PI + 90 + 360) % 360;
    const rounded = Math.round(deg) % 360;
    setHue(rounded);
    emitColor(rounded, sat, lig);
  };

  const currentHex = hslToHex(hue, sat, lig);
  const angleRad = ((hue - 90) * Math.PI) / 180;
  const ringRadius = 46; // 像素半径（外径 114px，中径约 46px）
  const knobX = 57 + Math.cos(angleRad) * ringRadius;
  const knobY = 57 + Math.sin(angleRad) * ringRadius;

  return (
    <div className="animate-fade-up mt-2.5 rounded-[20px] border-[1.7px] border-[#D4BDA5] bg-[#FFFDF9] p-3.5 shadow-[0_3.5px_0_#E8D7C4]">
      <div className="flex items-center gap-4">
        {/* 左侧：圆形奶油调色仪表盘 */}
        <div
          ref={wheelRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updateHueFromClientPoint(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1 || e.pointerType === 'touch') {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                updateHueFromClientPoint(e.clientX, e.clientY);
              }
            }
          }}
          role="slider"
          aria-label="拖动色环选择色相"
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={hue}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
              e.preventDefault();
              const nh = (hue + 10) % 360;
              setHue(nh);
              emitColor(nh, sat, lig);
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
              e.preventDefault();
              const nh = (hue + 350) % 360;
              setHue(nh);
              emitColor(nh, sat, lig);
            }
          }}
          className="relative h-[114px] w-[114px] shrink-0 cursor-pointer touch-none select-none rounded-full border-[2px] border-[#C9AE93] p-[3px] shadow-[inset_0_1px_3px_rgba(90,64,50,0.12),0_2.5px_0_#E6D3BE]"
          style={{
            background: `conic-gradient(
              hsl(0, ${sat}%, ${lig}%),
              hsl(45, ${sat}%, ${lig}%),
              hsl(90, ${sat}%, ${lig}%),
              hsl(135, ${sat}%, ${lig}%),
              hsl(180, ${sat}%, ${lig}%),
              hsl(225, ${sat}%, ${lig}%),
              hsl(270, ${sat}%, ${lig}%),
              hsl(315, ${sat}%, ${lig}%),
              hsl(360, ${sat}%, ${lig}%)
            )`,
          }}
        >
          {/* 表盘细腻刻度点 */}
          <div className="pointer-events-none absolute inset-[21px] rounded-full border-[1.8px] border-[#D7C0A8] bg-[#FFFDF9] p-1.5 shadow-inner">
            <div
              className="flex h-full w-full flex-col items-center justify-center rounded-full border-[1.6px] border-[#5A4032]/25 transition-colors"
              style={{ backgroundColor: currentHex }}
            >
              <span className="rounded-full bg-[#FFFDF9]/85 px-1.5 py-0.2 font-journal-num text-[9px] font-black text-[#4B362A]">
                {currentHex}
              </span>
            </div>
          </div>

          {/* 仪表盘拖拽圆钮 */}
          <span
            aria-hidden="true"
            style={{
              left: `${knobX}px`,
              top: `${knobY}px`,
              backgroundColor: currentHex,
            }}
            className="pointer-events-none absolute h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.4px] border-[#FFFDF9] shadow-[0_0_0_1.7px_#5A4032,0_2px_4px_rgba(75,54,42,0.28)]"
          />
        </div>

        {/* 右侧：奶油柔和度与明暗微调滑块 */}
        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-[#755B4C]">
              <span>粉嫩 / 浓郁</span>
              <span className="font-journal-num text-[#9A7D6B]">{sat}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={92}
              value={sat}
              onChange={(e) => {
                const nextS = Number(e.target.value);
                setSat(nextS);
                emitColor(hue, nextS, lig);
              }}
              className="cream-slider w-full"
              style={{
                background: `linear-gradient(90deg, ${hslToHex(hue, 20, lig)}, ${hslToHex(hue, 92, lig)})`,
              }}
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-[#755B4C]">
              <span>深浅明暗</span>
              <span className="font-journal-num text-[#9A7D6B]">{lig}%</span>
            </div>
            <input
              type="range"
              min={minLightness}
              max={maxLightness}
              value={lig}
              onChange={(e) => {
                const nextL = Number(e.target.value);
                setLig(nextL);
                emitColor(hue, sat, nextL);
              }}
              className="cream-slider w-full"
              style={{
                background: `linear-gradient(90deg, ${hslToHex(hue, sat, minLightness)}, ${hslToHex(hue, sat, maxLightness)})`,
              }}
            />
          </div>

          {onClose && (
            <div className="flex justify-end pt-0.5">
              <button
                type="button"
                onClick={onClose}
                className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FFF4C9] px-3 py-1 text-[11px] font-extrabold text-[#4B362A]"
              >
                <Check className="h-3 w-3" strokeWidth={2.8} />
                <span>选好了</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface CookieColorPickerProps {
  value: string; // preset key or #RRGGBB
  resolvedHex: string; // current display hex for the dial
  swatches: SwatchOption[];
  onChange: (nextValue: string) => void;
  minLightness?: number;
  maxLightness?: number;
  compact?: boolean;
}

/** 快捷色点 + 奶油调色仪表盘触发按钮的组合选择器 */
export function CookieColorPicker({
  value,
  resolvedHex,
  swatches,
  onChange,
  minLightness = 60,
  maxLightness = 90,
  compact = false,
}: CookieColorPickerProps) {
  const [dialOpen, setDialOpen] = useState(false);
  const isCustomHex = isHexColor(value) && !swatches.some((s) => s.key.toUpperCase() === value.toUpperCase());

  return (
    <div>
      <div className={`flex flex-wrap items-center ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {swatches.map((sw) => {
          const active = value.toUpperCase() === sw.key.toUpperCase();
          return (
            <button
              key={sw.key}
              type="button"
              title={sw.label}
              aria-label={`选择${sw.label}`}
              onClick={() => onChange(sw.key)}
              style={{ backgroundColor: sw.color }}
              className={`${compact ? 'h-5 w-5' : 'h-6.5 w-6.5'} flex items-center justify-center rounded-full border transition ${
                active
                  ? 'scale-110 border-[1.8px] border-[#4B362A] shadow-[0_2px_0_#4B362A]'
                  : 'border-[#5A4032]/30 hover:scale-105'
              }`}
            >
              {active && (
                <Check
                  className="h-3 w-3"
                  style={{ color: '#3B281E' }}
                  strokeWidth={3}
                />
              )}
            </button>
          );
        })}

        {/* 奶油色轮仪表盘按钮 */}
        <button
          type="button"
          onClick={() => setDialOpen((v) => !v)}
          aria-expanded={dialOpen}
          aria-label="打开自定义调色盘"
          title="调色盘"
          className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-full border-[1.7px] transition ${
            compact ? 'h-5.5 px-1.5 text-[10px]' : 'h-6.5 px-2.5 text-[11px]'
          } font-extrabold ${
            dialOpen || isCustomHex
              ? 'border-[#4B362A] shadow-[0_2px_0_#4B362A]'
              : 'border-[#C9AE93] hover:border-[#5A4032]'
          }`}
          style={
            isCustomHex
              ? { backgroundColor: resolvedHex, color: '#3B281E' }
              : {
                  background:
                    'linear-gradient(135deg, #FFD3CC 0%, #FFF0B8 35%, #C5E5C6 68%, #C6E2F6 100%)',
                  color: '#3B281E',
                }
          }
        >
          <Palette className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} strokeWidth={2.3} />
          {!compact && <span>调色盘</span>}
        </button>
      </div>

      {dialOpen && (
        <CookieColorDial
          hex={resolvedHex}
          onChange={onChange}
          minLightness={minLightness}
          maxLightness={maxLightness}
          onClose={() => setDialOpen(false)}
        />
      )}
    </div>
  );
}
