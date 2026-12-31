import { Check, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import {
  ANNIVERSARY_COLORS,
  createId,
  getAnniversaryColorPreset,
} from '../storage/db';
import type {
  AnniversaryColorKey,
  AnniversaryItem,
  AnniversaryMode,
  AppSettings,
} from '../types/models';
import { getAnniversaryBannerDisplay, getTodayStr } from '../utils/dateUtils';
import { useIsDarkTheme } from '../utils/useIsDarkTheme';
import { CookieColorPicker } from './CookieColorPicker';
import { CookieDatePicker } from './CookieDatePicker';
import {
  ANNIVERSARY_ICON_OPTIONS,
  AnniversaryBadgeIcon,
  CuteMiniHeart,
  WashiTape,
} from './CuteIcons';

interface BannerAnniversaryModalProps {
  settings: AppSettings;
  onClose: () => void;
  onSaveSettings: (patch: Partial<Omit<AppSettings, 'id'>>) => Promise<void>;
}

export function BannerAnniversaryModal({
  settings,
  onClose,
  onSaveSettings,
}: BannerAnniversaryModalProps) {
  const [label, setLabel] = useState('');
  const [date, setDate] = useState(getTodayStr());
  const [mode, setMode] = useState<AnniversaryMode>('countdown');
  const [icon, setIcon] = useState('🎂');
  const [color, setColor] = useState<AnniversaryColorKey>('peach');
  const [setAsFeatured, setSetAsFeatured] = useState(true);
  const [limitTip, setLimitTip] = useState('');
  const isDark = useIsDarkTheme();

  const currentFeaturedIds = Array.isArray(settings.featuredBannerIds)
    ? settings.featuredBannerIds
    : settings.featuredBannerId
      ? [settings.featuredBannerId]
      : [];

  const handleToggleFeatured = async (id: string) => {
    setLimitTip('');
    if (currentFeaturedIds.includes(id)) {
      const next = currentFeaturedIds.filter((x) => x !== id);
      await onSaveSettings({
        featuredBannerIds: next,
        featuredBannerId: next[0],
      });
      return;
    }
    if (currentFeaturedIds.length >= 3) {
      setLimitTip('顶部最多同时展示 3 个纪念日');
      return;
    }
    const next = [...currentFeaturedIds, id];
    await onSaveSettings({
      featuredBannerIds: next,
      featuredBannerId: next[0],
    });
  };

  const handleHideAllFeatured = async () => {
    setLimitTip('');
    await onSaveSettings({
      featuredBannerIds: [],
      featuredBannerId: undefined,
    });
  };

  const handleUpdateColor = async (id: string, nextColor: AnniversaryColorKey) => {
    const nextList = settings.anniversaries.map((item) =>
      item.id === id ? { ...item, color: nextColor } : item,
    );
    await onSaveSettings({ anniversaries: nextList });
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = label.trim();
    if (!clean || !date) return;
    const newItem: AnniversaryItem = {
      id: createId('ann'),
      label: clean,
      date,
      monthDay: date.slice(5),
      mode,
      icon,
      color,
    };
    const nextList = [...settings.anniversaries, newItem];
    const nextFeatured =
      setAsFeatured && currentFeaturedIds.length < 3
        ? [...currentFeaturedIds, newItem.id]
        : currentFeaturedIds;
    await onSaveSettings({
      anniversaries: nextList,
      featuredBannerIds: nextFeatured,
      featuredBannerId: nextFeatured[0],
    });
    setLabel('');
  };

  const handleDelete = async (id: string) => {
    const nextList = settings.anniversaries.filter((a) => a.id !== id);
    const nextFeatured = currentFeaturedIds.filter((x) => x !== id);
    await onSaveSettings({
      anniversaries: nextList,
      featuredBannerIds: nextFeatured,
      featuredBannerId: nextFeatured[0],
    });
  };

  const selectedPreset = getAnniversaryColorPreset(color, isDark);

  const previewText = label.trim()
    ? getAnniversaryBannerDisplay({ label: label.trim(), date, mode }).fullText
    : mode === 'countdown'
      ? '她的生日还有 11 天'
      : '在一起已经 590 天';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#33241B]/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="纪念日与倒数日"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="cookie-card animate-fade-up relative max-h-[88dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[28px] p-5 pb-safe sm:rounded-[28px]"
      >
        <WashiTape variant="butter" size="md" position="top-center" />

        <div className="flex items-center justify-between pb-3 pt-1">
          <div className="flex items-center gap-1.5">
            <CuteMiniHeart className="h-4.5 w-4.5" />
            <h2 className="text-[16px] font-black text-[#4B362A]">
              纪念日 / 倒数日
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="cookie-btn-soft flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF9EC] text-[#4B362A]"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="font-journal-num text-[11.5px] font-extrabold text-[#7D6658]">
            顶部展示 · {currentFeaturedIds.length} / 3
          </span>
          <button
            type="button"
            onClick={handleHideAllFeatured}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
              currentFeaturedIds.length === 0
                ? 'border-[#5A4032] bg-[#FFE38D] text-[#4B362A]'
                : 'border-[#DFCAB4] bg-[#FFFDF9] text-[#7D6658]'
            }`}
          >
            {currentFeaturedIds.length === 0 ? '✓ 顶部已隐藏' : '顶部不显示'}
          </button>
        </div>

        {limitTip && (
          <div className="mb-2 rounded-xl bg-[#FFF4C9] px-3 py-1.5 text-[11.5px] font-extrabold text-[#7A5413]">
            {limitTip}
          </div>
        )}

        <div className="space-y-2.5">
          {settings.anniversaries.length === 0 ? (
            <div className="rounded-2xl border-[1.8px] border-dashed border-[#DFCBB5] bg-[#FAF4E8] px-4 py-5 text-center text-[12.5px] font-medium text-[#8C7362]">
              暂无纪念日或倒数日
            </div>
          ) : (
            settings.anniversaries.map((item) => {
              const info = getAnniversaryBannerDisplay(item);
              const isFeatured = currentFeaturedIds.includes(item.id);
              const preset = getAnniversaryColorPreset(item.color, isDark);

              return (
                <div
                  key={item.id}
                  onClick={() => handleToggleFeatured(item.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleFeatured(item.id);
                    }
                  }}
                  style={{
                    backgroundColor: preset.bg,
                    borderColor: isFeatured ? '#5A4032' : preset.border,
                    boxShadow: isFeatured
                      ? '0 3px 0 #5A4032'
                      : `0 2px 0 ${preset.shadow}`,
                  }}
                  className="cursor-pointer rounded-[18px] border-[1.8px] px-3.5 py-2.5 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <AnniversaryBadgeIcon icon={item.icon} size={18} />
                        <span className="truncate text-[13.5px] font-extrabold text-[#4B362A]">
                          {info.fullText}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 pl-5 text-[11px] font-bold text-[#7A6152]">
                        <span className="font-journal-num">{item.date}</span>
                        <span className="rounded-full bg-[#FFFDF9]/85 px-1.5 py-0.2 text-[10px] text-[#5B4539]">
                          {item.mode === 'countdown' ? '倒数日' : '纪念日'}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {isFeatured ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full border-[1.5px] border-[#5A4032] bg-[#FFA495] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#4B362A]">
                          <Check className="h-3 w-3" strokeWidth={2.8} />
                          <span>顶部</span>
                        </span>
                      ) : (
                        <span className="rounded-full border border-[#C9AE93] bg-[#FFFDF9]/90 px-2.5 py-0.5 text-[10.5px] font-bold text-[#6B5345]">
                          展示
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(item.id);
                        }}
                        aria-label="删除这条记录"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFFDF9]/75 text-[#8F7668] hover:bg-[#FFFDF9] hover:text-[#E26255]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 日历同色快速切换 + 调色盘仪表盘 */}
                  <div
                    className="mt-2 pl-5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <CookieColorPicker
                      compact
                      value={item.color ?? 'peach'}
                      resolvedHex={preset.swatch}
                      swatches={ANNIVERSARY_COLORS.map((c) => ({
                        key: c.key,
                        label: c.label,
                        color: c.swatch,
                      }))}
                      minLightness={64}
                      maxLightness={90}
                      onChange={(nextColor) => handleUpdateColor(item.id, nextColor)}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 新增表单：支持图标、模式、日期选盘与日历配色选择 */}
        <form
          onSubmit={handleAdd}
          className="mt-4 space-y-3 rounded-[20px] border-[1.8px] border-dashed border-[#CDB7A0] bg-[#FAF4E8] p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[12.5px] font-extrabold text-[#4B362A]">
              新增一条
            </span>
            <span
              style={{
                backgroundColor: selectedPreset.bg,
                borderColor: selectedPreset.border,
                color: selectedPreset.text,
              }}
              className="inline-flex items-center gap-1 rounded-full border-[1.4px] px-2.5 py-0.5 text-[11px] font-extrabold"
            >
              <AnniversaryBadgeIcon icon={icon} size={14} />
              <span>{previewText}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {ANNIVERSARY_ICON_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                title={opt.label}
                aria-label={opt.label}
                onClick={() => setIcon(opt.key)}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-[1.6px] transition ${
                  icon === opt.key
                    ? 'border-[#5A4032] bg-[#FFE38D] shadow-[0_2px_0_#5A4032]'
                    : 'border-[#DFCBB5] bg-[#FFFDF9] hover:border-[#B89878]'
                }`}
              >
                <AnniversaryBadgeIcon icon={opt.key} size={20} />
              </button>
            ))}
          </div>

          {/* 纪念日配色选择（8 款奶油预设 + 圆形调色仪表盘） */}
          <div className="space-y-2 rounded-[14px] border border-[#E5D3BE] bg-[#FFFDF9] p-3">
            <span className="block text-[11.5px] font-extrabold text-[#6B5345]">
              日历底色
            </span>
            <CookieColorPicker
              value={color}
              resolvedHex={selectedPreset.swatch}
              swatches={ANNIVERSARY_COLORS.map((c) => ({
                key: c.key,
                label: c.label,
                color: c.swatch,
              }))}
              minLightness={64}
              maxLightness={90}
              onChange={(nextColor) => setColor(nextColor)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('memorial')}
              className={`cookie-btn-soft rounded-[13px] py-2 text-[12px] font-extrabold ${
                mode === 'memorial'
                  ? 'bg-[#FFA495] text-[#4B362A]'
                  : 'bg-[#FFFDF9] text-[#7D6658]'
              }`}
            >
              纪念日 · 已经几天
            </button>
            <button
              type="button"
              onClick={() => setMode('countdown')}
              className={`cookie-btn-soft rounded-[13px] py-2 text-[12px] font-extrabold ${
                mode === 'countdown'
                  ? 'bg-[#FFE38D] text-[#4B362A]'
                  : 'bg-[#FFFDF9] text-[#7D6658]'
              }`}
            >
              倒数日 · 还有几天
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              required
              maxLength={14}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={mode === 'countdown' ? '如：她的生日' : '如：在一起'}
              className="cookie-input w-full rounded-[13px] px-3 py-2 text-[13px] font-bold"
            />
            <CookieDatePicker
              value={date}
              onChange={setDate}
              ariaLabel="选择日期"
            />
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] font-bold text-[#6B5345]">
              <input
                type="checkbox"
                checked={setAsFeatured}
                onChange={(e) => setSetAsFeatured(e.target.checked)}
                className="h-4 w-4 accent-[#E26255]"
              />
              <span>设为顶部展示</span>
            </label>

            <button
              type="submit"
              className="cookie-btn-sm inline-flex items-center gap-1 rounded-full bg-[#FFA495] px-4 py-1.5 text-[12.5px] font-extrabold text-[#4B362A]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.8} />
              <span>添加</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
