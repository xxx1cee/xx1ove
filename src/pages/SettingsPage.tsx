import {
  ArrowLeft,
  Check,
  ChevronRight,
  Cloud,
  Globe,
  Image as ImageIcon,
  Info,
  Lock,
  Palette,
  Type,
} from 'lucide-react';
import { useState } from 'react';
import { CuteMiniHeart } from '../components/CuteIcons';
import { settingsRepo } from '../storage/db';
import { PHOTO_QUALITY_OPTIONS } from '../storage/mediaService';
import type { AppSettings, PhotoQualityMode } from '../types/models';

export const APP_VERSION = 'v1.0.0';
export const APP_PACKAGE_ID = 'com.xxlove.xxlove';

interface SettingsPageProps {
  settings: AppSettings;
  onBack: () => void;
  onOpenBannerManager: () => void;
}

export function SettingsPage({
  settings,
  onBack,
  onOpenBannerManager,
}: SettingsPageProps) {
  const [toast, setToast] = useState('');
  const [qualityExpanded, setQualityExpanded] = useState(false);

  const currentQuality: PhotoQualityMode = settings.photoQuality ?? 'balanced';
  const currentQualityOption =
    PHOTO_QUALITY_OPTIONS.find((o) => o.mode === currentQuality) ??
    PHOTO_QUALITY_OPTIONS[0];

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
  };

  const handleSelectQuality = async (mode: PhotoQualityMode) => {
    if (mode === currentQuality) {
      setQualityExpanded(false);
      return;
    }
    await settingsRepo.save({ photoQuality: mode });
    const picked = PHOTO_QUALITY_OPTIONS.find((o) => o.mode === mode);
    showToast(`照片清晰度已切换为「${picked?.label ?? mode}」`);
    setQualityExpanded(false);
  };

  return (
    <div className="min-h-dvh pb-14">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b-[1.6px] border-[#DFCAB4] bg-[#FCF5E8]/96 px-4 pb-3 pt-safe backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回我的"
          className="cookie-btn-sm flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4B362A]"
        >
          <ArrowLeft className="h-4.5 w-4.5" strokeWidth={2.6} />
        </button>
        <h1 className="text-[15.5px] font-black text-[#4B362A]">设置</h1>
        <span className="h-9 w-9" aria-hidden="true" />
      </header>

      <div className="space-y-4 px-4 pt-4">
        {toast && (
          <div className="animate-fade-up rounded-2xl border-[1.7px] border-[#DFBE68] bg-[#FFF4C9] px-4 py-2.5 text-[12.5px] font-extrabold text-[#5D431E] shadow-[0_3px_0_#E6CE82]">
            {toast}
          </div>
        )}

        {/* 1. 外观与显示 */}
        <section className="cookie-card-warm overflow-hidden rounded-[22px]">
          <div className="border-b-[1.5px] border-dashed border-[#E6D6C2] bg-[#FFF9EC] px-4 py-2.5">
            <h2 className="text-[13px] font-extrabold text-[#6B5345]">
              外观与显示
            </h2>
          </div>

          <div className="divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
            <button
              type="button"
              onClick={onOpenBannerManager}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#DFBE68] bg-[#FFE89E]">
                  <CuteMiniHeart className="h-4.5 w-4.5" />
                </span>
                <div>
                  <div className="text-[13.5px] font-extrabold text-[#4B362A]">
                    顶部纪念日与倒数日
                  </div>
                  <div className="text-[11.5px] font-medium text-[#8A7060]">
                    自定义日历底色与顶部展示
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
            </button>

            <button
              type="button"
              onClick={() => showToast('主题配色扩展入口已就绪，后续可添加更多主题')}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#EB9789] bg-[#FFB3A6]">
                  <Palette className="h-4 w-4 text-[#4B362A]" />
                </span>
                <div>
                  <div className="text-[13.5px] font-extrabold text-[#4B362A]">
                    外观主题
                  </div>
                  <div className="text-[11.5px] font-medium text-[#8A7060]">
                    奶油手账风
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-[#DFCAB4] bg-[#FFF7D6] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#6B5345]">
                待扩展
              </span>
            </button>

            <button
              type="button"
              onClick={() => showToast('字体与贴纸扩展入口已就绪')}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#E4BC7A] bg-[#FFECC7]">
                  <Type className="h-4 w-4 text-[#4B362A]" />
                </span>
                <div>
                  <div className="text-[13.5px] font-extrabold text-[#4B362A]">
                    字体与贴纸风格
                  </div>
                  <div className="text-[11.5px] font-medium text-[#8A7060]">
                    默认圆润手账体
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-[#DFCAB4] bg-[#FFF7D6] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#6B5345]">
                待扩展
              </span>
            </button>

            {/* 照片清晰度设置（展开三档单选） */}
            <div>
              <button
                type="button"
                onClick={() => setQualityExpanded((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#95C99C] bg-[#DFF3E2]">
                    <ImageIcon className="h-4 w-4 text-[#2F6638]" />
                  </span>
                  <div>
                    <div className="text-[13.5px] font-extrabold text-[#4B362A]">
                      照片保存清晰度
                    </div>
                    <div className="text-[11.5px] font-medium text-[#8A7060]">
                      当前为 {currentQualityOption.label}
                    </div>
                  </div>
                </div>
                <ChevronRight
                  className={`h-4.5 w-4.5 text-[#8A7060] transition-transform duration-200 ${
                    qualityExpanded ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {qualityExpanded && (
                <div className="animate-fade-up space-y-2 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3">
                  {PHOTO_QUALITY_OPTIONS.map((opt) => {
                    const active = currentQuality === opt.mode;
                    return (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => handleSelectQuality(opt.mode)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-[14px] border-[1.6px] px-3 py-2 text-left transition ${
                          active
                            ? 'border-[#5A4032] bg-[#FFF4CC] shadow-[0_2px_0_#5A4032]'
                            : 'border-[#E5D3BE] bg-[#FFFDF9] hover:bg-[#FFF9EC]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[12.5px] font-extrabold text-[#4B362A]">
                              {opt.label}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.2 text-[10px] font-extrabold ${
                                active
                                  ? 'bg-[#FFA495] text-[#4B362A]'
                                  : 'bg-[#FAF1E4] text-[#8A7060]'
                              }`}
                            >
                              {opt.badge}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] font-medium text-[#7D6658]">
                            {opt.desc}
                          </p>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.6px] ${
                            active
                              ? 'border-[#5A4032] bg-[#5A4032] text-[#FFFDF9]'
                              : 'border-[#CDB7A0] bg-[#FFFDF9]'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => showToast('当前语言为简体中文，多语言切换入口已预留')}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#B89BDF] bg-[#EDE1FA]">
                  <Globe className="h-4 w-4 text-[#5A3E82]" />
                </span>
                <div>
                  <div className="text-[13.5px] font-extrabold text-[#4B362A]">
                    语言
                  </div>
                  <div className="text-[11.5px] font-medium text-[#8A7060]">
                    简体中文
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
            </button>
          </div>
        </section>

        {/* 2. 账号与安全 */}
        <section className="cookie-card-warm overflow-hidden rounded-[22px]">
          <div className="border-b-[1.5px] border-dashed border-[#E6D6C2] bg-[#FFF9EC] px-4 py-2.5">
            <h2 className="text-[13px] font-extrabold text-[#6B5345]">
              账号与安全
            </h2>
          </div>

          <div className="divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
            <button
              type="button"
              onClick={() => showToast('双人中转同步将在下一步接入 Cloudflare 免费中转站')}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#89BEE6] bg-[#DCF0FD]">
                  <Cloud className="h-4 w-4 text-[#2B5B80]" />
                </span>
                <div>
                  <div className="text-[13.5px] font-extrabold text-[#4B362A]">
                    账号与双人同步
                  </div>
                  <div className="text-[11.5px] font-medium text-[#8A7060]">
                    未绑定 · 仅本机使用
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-[#DFCAB4] bg-[#FFF7D6] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#6B5345]">
                待接入
              </span>
            </button>

            <button
              type="button"
              onClick={() => showToast('隐私密码锁入口已预留，后续可扩展开启')}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#8CBEE4] bg-[#C6E2F6]">
                  <Lock className="h-4 w-4 text-[#4B362A]" />
                </span>
                <div>
                  <div className="text-[13.5px] font-extrabold text-[#4B362A]">
                    隐私密码锁
                  </div>
                  <div className="text-[11.5px] font-medium text-[#8A7060]">
                    未开启
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-[#DFCAB4] bg-[#FFF7D6] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#6B5345]">
                待扩展
              </span>
            </button>
          </div>
        </section>

        {/* 3. 关于应用 */}
        <section className="cookie-card-warm overflow-hidden rounded-[22px]">
          <div className="border-b-[1.5px] border-dashed border-[#E6D6C2] bg-[#FFF9EC] px-4 py-2.5">
            <h2 className="text-[13px] font-extrabold text-[#6B5345]">
              关于应用
            </h2>
          </div>

          <div className="divide-y-[1.5px] divide-dashed divide-[#EFE5D7] px-4 text-[13px]">
            <div className="flex items-center justify-between py-3">
              <span className="inline-flex items-center gap-2 font-bold text-[#6B5345]">
                <Info className="h-4 w-4 text-[#A4856B]" />
                <span>应用名称</span>
              </span>
              <span className="font-extrabold text-[#4B362A]">小小手账</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="font-bold text-[#6B5345]">版本号</span>
              <span className="font-journal-num font-extrabold text-[#4B362A]">
                {APP_VERSION}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="font-bold text-[#6B5345]">应用标识</span>
              <span className="font-journal-num text-[12px] font-bold text-[#8A7060]">
                {APP_PACKAGE_ID}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="font-bold text-[#6B5345]">数据存储</span>
              <span className="font-bold text-[#8A7060]">本机离线优先</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
