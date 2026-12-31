import {
  ArrowLeft,
  CalendarHeart,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Info,
  Layers,
  Lock,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  Trash2,
  Type,
  Unlock,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { CookieColorPicker } from '../components/CookieColorPicker';
import { CookieDatePicker } from '../components/CookieDatePicker';
import { AnniversaryBadgeIcon } from '../components/CuteIcons';
import { JournalBookCoverThumb } from '../components/JournalBookCoverThumb';
import {
  exportBackupZip,
  importBackupZip,
  inspectBackupZip,
  type BackupImportMode,
  type BackupInspection,
} from '../storage/backupService';
import {
  ANNIVERSARY_COLORS,
  clearDemoData,
  createId,
  getAnniversaryColorPreset,
  settingsRepo,
} from '../storage/db';
import { PHOTO_QUALITY_OPTIONS } from '../storage/mediaService';
import type {
  AnniversaryColorKey,
  AnniversaryItem,
  AnniversaryMode,
  AppSettings,
  FontFamilyMode,
  FontScaleMode,
  JournalBook,
  PhotoQualityMode,
  StickerStyle,
  ThemeMode,
} from '../types/models';
import { getAnniversaryBannerDisplay, getTodayStr } from '../utils/dateUtils';
import { hashJournalPassword, verifyJournalPassword } from '../utils/passcode';

export const APP_VERSION = 'v1.0.0';
export const APP_PACKAGE_ID = 'com.xxlove.xxlove';

export type SettingsSubPage =
  | 'root'
  | 'appearance'
  | 'font'
  | 'anniversaries'
  | 'journalLock'
  | 'backup'
  | 'about';

interface SettingsPageProps {
  subPage: SettingsSubPage;
  settings: AppSettings;
  hasDemoItems: boolean;
  onNavigateSubPage: (sub: SettingsSubPage) => void;
  onBack: () => void;
  onLockJournalNow?: (journalId: string) => void;
}

const THEME_LABELS: Record<ThemeMode, string> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
};

const STICKER_LABELS: Record<StickerStyle, string> = {
  washi: '纸胶带',
  minimal: '柔和纯色',
  none: '关闭贴纸',
};

const FONT_FAMILY_LABELS: Record<FontFamilyMode, string> = {
  system: '与系统一致',
  rounded: '圆润手账',
  serif: '优雅宋体',
};

const FONT_SCALE_LABELS: Record<FontScaleMode, string> = {
  sm: '偏小',
  md: '标准',
  lg: '偏大',
};

const ANNIVERSARY_ICONS = ['💕', '🎂', '💍', '✈️', '🌸', '🎁', '⛰️'];

const SUBPAGE_TITLES: Record<SettingsSubPage, string> = {
  root: '设置',
  appearance: '外观',
  font: '字体',
  anniversaries: '纪念日与倒数日',
  journalLock: '手账密码',
  backup: '本地导出与备份',
  about: '关于应用',
};

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function SettingsPage({
  subPage,
  settings,
  hasDemoItems,
  onNavigateSubPage,
  onBack,
  onLockJournalNow,
}: SettingsPageProps) {
  const [toast, setToast] = useState('');

  // 下拉菜单展开状态（全页面无浮层弹窗编辑）
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  // 退出登录确认弹窗（破坏性操作保留确认弹窗）
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  // 纪念日内嵌新增状态
  const [annLabel, setAnnLabel] = useState('');
  const [annDate, setAnnDate] = useState(getTodayStr());
  const [annMode, setAnnMode] = useState<AnniversaryMode>('countdown');
  const [annIcon, setAnnIcon] = useState('🎂');
  const [annColor, setAnnColor] = useState<AnniversaryColorKey>('peach');
  const [annSetFeatured, setAnnSetFeatured] = useState(true);

  // 手账密码内嵌下拉面板状态
  const [expandedBookId, setExpandedBookId] = useState<string | null>(null);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [lockError, setLockError] = useState('');

  // 本地导出与备份状态（完全内嵌，不弹窗）
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupBusyText, setBackupBusyText] = useState('');
  const [pendingImport, setPendingImport] = useState<{
    file: File;
    info: BackupInspection;
  } | null>(null);
  const [importMode, setImportMode] = useState<BackupImportMode>('overwrite');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const currentTheme: ThemeMode = settings.themeMode ?? 'light';
  const currentSticker: StickerStyle = settings.stickerStyle ?? 'washi';
  const currentFontFamily: FontFamilyMode = settings.fontFamily ?? 'system';
  const currentFontScale: FontScaleMode = settings.fontScale ?? 'md';
  const currentQuality: PhotoQualityMode = settings.photoQuality ?? 'balanced';
  const currentQualityLabel =
    PHOTO_QUALITY_OPTIONS.find((o) => o.mode === currentQuality)?.label ?? '高清平衡';
  const lockedBooksCount = settings.journals.filter((j) => Boolean(j.passwordHash)).length;
  const isLoggedIn = Boolean(settings.accountSpace?.account);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
  };

  const toggleDropdown = (key: string) => {
    setOpenDropdown((curr) => (curr === key ? null : key));
  };

  const handleLogoutConfirm = async () => {
    setConfirmLogoutOpen(false);
    await settingsRepo.save({
      accountSpace: {
        account: null,
        partner: null,
        pendingInvite: null,
      },
    });
    showToast('已退出登录');
  };

  // === 纪念日管理操作 ===
  const handleAddAnniversary = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = annLabel.trim();
    if (!clean || !annDate) return;
    const item: AnniversaryItem = {
      id: createId('ann'),
      label: clean,
      date: annDate,
      monthDay: annDate.slice(5),
      mode: annMode,
      icon: annIcon,
      color: annColor,
    };
    const nextList = [...settings.anniversaries, item];
    await settingsRepo.save({
      anniversaries: nextList,
      featuredBannerId: annSetFeatured
        ? item.id
        : settings.featuredBannerId ?? item.id,
    });
    setAnnLabel('');
    showToast(`已添加「${clean}」`);
  };

  const handleUpdateAnnColor = async (id: string, color: AnniversaryColorKey) => {
    await settingsRepo.save({
      anniversaries: settings.anniversaries.map((a) =>
        a.id === id ? { ...a, color } : a,
      ),
    });
  };

  const handleSetFeaturedAnn = async (id: string) => {
    await settingsRepo.save({ featuredBannerId: id });
    showToast('已设为顶部展示');
  };

  const handleDeleteAnn = async (id: string) => {
    const nextList = settings.anniversaries.filter((a) => a.id !== id);
    await settingsRepo.save({
      anniversaries: nextList,
      featuredBannerId:
        settings.featuredBannerId === id ? nextList[0]?.id : settings.featuredBannerId,
    });
    showToast('已删除');
  };

  // === 手账本密码操作 ===
  const resetLockInputs = () => {
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setLockError('');
  };

  const handleSetBookPassword = async (book: JournalBook) => {
    const p1 = newPinInput.trim();
    const p2 = confirmPinInput.trim();
    if (p1.length < 4) {
      setLockError('请至少输入 4 位密码');
      return;
    }
    if (p1 !== p2) {
      setLockError('两次输入的密码不一致');
      return;
    }
    if (book.passwordHash) {
      const ok = await verifyJournalPassword(currentPinInput, book.passwordHash);
      if (!ok) {
        setLockError('当前密码不正确');
        return;
      }
    }
    const hash = await hashJournalPassword(p1);
    const nextJournals = settings.journals.map((j) =>
      j.id === book.id ? { ...j, passwordHash: hash } : j,
    );
    await settingsRepo.save({ journals: nextJournals });
    resetLockInputs();
    setExpandedBookId(null);
    showToast(`已为「${book.name}」设置密码`);
  };

  const handleRemoveBookPassword = async (book: JournalBook) => {
    if (!book.passwordHash) return;
    const ok = await verifyJournalPassword(currentPinInput, book.passwordHash);
    if (!ok) {
      setLockError('请输入正确的当前密码以关闭');
      return;
    }
    const nextJournals = settings.journals.map((j) =>
      j.id === book.id ? { ...j, passwordHash: undefined } : j,
    );
    await settingsRepo.save({ journals: nextJournals });
    resetLockInputs();
    setExpandedBookId(null);
    showToast(`已关闭「${book.name}」的密码`);
  };

  // === 本地导出与备份操作 ===
  const handleExportZip = async () => {
    setBackupBusy(true);
    setBackupBusyText('正在打包备份...');
    try {
      const res = await exportBackupZip();
      showToast(
        `备份完成：${formatByteSize(res.sizeBytes)} · ${res.mediaCount} 张图`,
      );
    } catch {
      showToast('导出备份失败，请重试');
    } finally {
      setBackupBusy(false);
      setBackupBusyText('');
    }
  };

  const handlePickImportZip = async (file: File | undefined) => {
    if (!file) return;
    setBackupBusy(true);
    setBackupBusyText('正在读取备份包...');
    try {
      const info = await inspectBackupZip(file);
      setImportMode('overwrite');
      setPendingImport({ file, info });
    } catch (err) {
      showToast(err instanceof Error ? err.message : '读取备份包失败');
    } finally {
      setBackupBusy(false);
      setBackupBusyText('');
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const handleConfirmImportZip = async () => {
    if (!pendingImport) return;
    const { file } = pendingImport;
    const mode = importMode;
    setBackupBusy(true);
    setBackupBusyText(mode === 'overwrite' ? '正在覆盖恢复...' : '正在智能合并...');
    try {
      const res = await importBackupZip(file, mode, (done, total) => {
        if (total > 0) setBackupBusyText(`正在恢复照片 ${done}/${total}...`);
      });
      setPendingImport(null);
      if (res.mode === 'overwrite') {
        showToast(
          `恢复完成：${res.eventsCount} 篇事件 · ${res.mediaCount} 张图`,
        );
      } else {
        showToast(
          `合并完成：新增 ${res.mediaCount} 张图 · 去重 ${res.skippedDuplicates} 条`,
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入失败');
    } finally {
      setBackupBusy(false);
      setBackupBusyText('');
    }
  };

  const handleClearDemo = async () => {
    setBackupBusy(true);
    try {
      const res = await clearDemoData();
      showToast(`已清空 ${res.removedEvents} 篇示例与 ${res.removedPlans} 份示例计划`);
    } finally {
      setBackupBusy(false);
    }
  };

  const annNewColorPreset = getAnniversaryColorPreset(annColor);

  return (
    <div className="min-h-dvh pb-14">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b-[1.6px] border-[#DFCAB4] bg-[#FCF5E8]/96 px-4 pb-3 pt-safe backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回上一页"
          className="cookie-btn-sm flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4B362A]"
        >
          <ArrowLeft className="h-4.5 w-4.5" strokeWidth={2.6} />
        </button>
        <h1 className="text-[15.5px] font-black text-[#4B362A]">
          {SUBPAGE_TITLES[subPage]}
        </h1>
        <span className="h-9 w-9" aria-hidden="true" />
      </header>

      <div className="space-y-4 px-4 pt-4">
        {toast && (
          <div className="animate-fade-up rounded-2xl border-[1.7px] border-[#DFBE68] bg-[#FFF4C9] px-4 py-2.5 text-[12.5px] font-extrabold text-[#5D431E] shadow-[0_3px_0_#E6CE82]">
            {toast}
          </div>
        )}

        {/* ==================== 一级设置主列表 ==================== */}
        {subPage === 'root' && (
          <>
            <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
              <button
                type="button"
                onClick={() => onNavigateSubPage('appearance')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#EB9789] bg-[#FFB3A6]">
                    <Palette className="h-4 w-4 text-[#4B362A]" />
                  </span>
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    外观
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-bold text-[#8A7060]">
                    {THEME_LABELS[currentTheme]}
                  </span>
                  <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSubPage('font')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#E4BC7A] bg-[#FFECC7]">
                    <Type className="h-4 w-4 text-[#4B362A]" />
                  </span>
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    字体
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-bold text-[#8A7060]">
                    {FONT_FAMILY_LABELS[currentFontFamily]} · {FONT_SCALE_LABELS[currentFontScale]}
                  </span>
                  <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSubPage('anniversaries')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#DFBE68] bg-[#FFE89E]">
                    <CalendarHeart className="h-4 w-4 text-[#4B362A]" />
                  </span>
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    纪念日与倒数日
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-journal-num text-[12px] font-bold text-[#8A7060]">
                    {settings.anniversaries.length} 条
                  </span>
                  <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSubPage('journalLock')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#8CBEE4] bg-[#C6E2F6]">
                    <Lock className="h-4 w-4 text-[#4B362A]" />
                  </span>
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    手账密码
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-bold text-[#8A7060]">
                    {lockedBooksCount > 0 ? `${lockedBooksCount} 本已加密` : '未开启'}
                  </span>
                  <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
                </div>
              </button>
            </section>

            <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
              {/* 照片清晰度：下拉选择 */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleDropdown('quality')}
                  className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#95C99C] bg-[#DFF3E2]">
                      <ImageIcon className="h-4 w-4 text-[#2F6638]" />
                    </span>
                    <span className="text-[14px] font-extrabold text-[#4B362A]">
                      照片清晰度
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-bold text-[#8A7060]">
                      {currentQualityLabel}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                        openDropdown === 'quality' ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {openDropdown === 'quality' && (
                  <div className="animate-fade-up space-y-1.5 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3">
                    {PHOTO_QUALITY_OPTIONS.map((opt) => {
                      const active = currentQuality === opt.mode;
                      return (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={async () => {
                            await settingsRepo.save({ photoQuality: opt.mode });
                            setOpenDropdown(null);
                            showToast(`已切换为「${opt.label}」`);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between rounded-[13px] border-[1.5px] px-3 py-2 text-left transition ${
                            active
                              ? 'border-[#5A4032] bg-[#FFF4CC]'
                              : 'border-[#E5D3BE] bg-[#FFFDF9]'
                          }`}
                        >
                          <span className="text-[13px] font-extrabold text-[#4B362A]">
                            {opt.label}
                          </span>
                          {active && <Check className="h-4 w-4 text-[#4B362A]" strokeWidth={2.8} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 本地导出与备份 */}
              <button
                type="button"
                onClick={() => onNavigateSubPage('backup')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#DFCBB5] bg-[#FFF4D6]">
                    <HardDrive className="h-4 w-4 text-[#5A4032]" />
                  </span>
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    本地导出与备份
                  </span>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
              </button>

              {/* 语言：下拉选择 */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleDropdown('language')}
                  className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#B89BDF] bg-[#EDE1FA]">
                      <Globe className="h-4 w-4 text-[#5A3E82]" />
                    </span>
                    <span className="text-[14px] font-extrabold text-[#4B362A]">
                      语言
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-bold text-[#8A7060]">
                      简体中文
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                        openDropdown === 'language' ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {openDropdown === 'language' && (
                  <div className="animate-fade-up border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(null)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-[13px] border-[1.5px] border-[#5A4032] bg-[#FFF4CC] px-3 py-2 text-left"
                    >
                      <span className="text-[13px] font-extrabold text-[#4B362A]">
                        简体中文
                      </span>
                      <Check className="h-4 w-4 text-[#4B362A]" strokeWidth={2.8} />
                    </button>
                  </div>
                )}
              </div>

              {/* 关于应用 */}
              <button
                type="button"
                onClick={() => onNavigateSubPage('about')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#DFCAB4] bg-[#FFF9EC]">
                    <Info className="h-4 w-4 text-[#7A6152]" />
                  </span>
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    关于应用
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-journal-num text-[12px] font-bold text-[#8A7060]">
                    {APP_VERSION}
                  </span>
                  <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
                </div>
              </button>
            </section>

            {/* 最底部：退出登录 */}
            <button
              type="button"
              onClick={() => {
                if (!isLoggedIn) {
                  showToast('当前尚未登录账号');
                  return;
                }
                setConfirmLogoutOpen(true);
              }}
              className={`cookie-card-warm flex w-full cursor-pointer items-center justify-center gap-2 rounded-[20px] py-3.5 text-[14px] font-black transition ${
                isLoggedIn
                  ? 'text-[#C84A3E] hover:bg-[#FDECE8]'
                  : 'text-[#A69282]'
              }`}
            >
              <LogOut className="h-4 w-4" strokeWidth={2.4} />
              <span>退出登录</span>
            </button>
          </>
        )}

        {/* ==================== 二级页：外观 ==================== */}
        {subPage === 'appearance' && (
          <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
            {/* 深色 / 浅色模式 下拉 */}
            <div>
              <button
                type="button"
                onClick={() => toggleDropdown('themeMode')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <span className="text-[14px] font-extrabold text-[#4B362A]">
                  深浅模式
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-bold text-[#8A7060]">
                    {THEME_LABELS[currentTheme]}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                      openDropdown === 'themeMode' ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </button>
              {openDropdown === 'themeMode' && (
                <div className="animate-fade-up space-y-1.5 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3">
                  {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => {
                    const active = currentTheme === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={async () => {
                          await settingsRepo.save({ themeMode: mode });
                          setOpenDropdown(null);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-[13px] border-[1.5px] px-3 py-2 text-left transition ${
                          active
                            ? 'border-[#5A4032] bg-[#FFF4CC]'
                            : 'border-[#E5D3BE] bg-[#FFFDF9]'
                        }`}
                      >
                        <span className="text-[13px] font-extrabold text-[#4B362A]">
                          {THEME_LABELS[mode]}
                        </span>
                        {active && <Check className="h-4 w-4 text-[#4B362A]" strokeWidth={2.8} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 主题配色 下拉 */}
            <div>
              <button
                type="button"
                onClick={() => toggleDropdown('themePalette')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <span className="text-[14px] font-extrabold text-[#4B362A]">
                  主题配色
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-bold text-[#8A7060]">
                    奶油手账
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                      openDropdown === 'themePalette' ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </button>
              {openDropdown === 'themePalette' && (
                <div className="animate-fade-up border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setOpenDropdown(null)}
                    className="flex w-full cursor-pointer items-center justify-between rounded-[13px] border-[1.5px] border-[#5A4032] bg-[#FFF4CC] px-3 py-2 text-left"
                  >
                    <span className="text-[13px] font-extrabold text-[#4B362A]">
                      奶油手账
                    </span>
                    <Check className="h-4 w-4 text-[#4B362A]" strokeWidth={2.8} />
                  </button>
                </div>
              )}
            </div>

            {/* 贴纸风格（归入外观） 下拉 */}
            <div>
              <button
                type="button"
                onClick={() => toggleDropdown('stickerStyle')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <span className="text-[14px] font-extrabold text-[#4B362A]">
                  贴纸风格
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-bold text-[#8A7060]">
                    {STICKER_LABELS[currentSticker]}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                      openDropdown === 'stickerStyle' ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </button>
              {openDropdown === 'stickerStyle' && (
                <div className="animate-fade-up space-y-1.5 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3">
                  {(['washi', 'minimal', 'none'] as StickerStyle[]).map((style) => {
                    const active = currentSticker === style;
                    return (
                      <button
                        key={style}
                        type="button"
                        onClick={async () => {
                          await settingsRepo.save({ stickerStyle: style });
                          setOpenDropdown(null);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-[13px] border-[1.5px] px-3 py-2 text-left transition ${
                          active
                            ? 'border-[#5A4032] bg-[#FFF4CC]'
                            : 'border-[#E5D3BE] bg-[#FFFDF9]'
                        }`}
                      >
                        <span className="text-[13px] font-extrabold text-[#4B362A]">
                          {STICKER_LABELS[style]}
                        </span>
                        {active && <Check className="h-4 w-4 text-[#4B362A]" strokeWidth={2.8} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==================== 二级页：字体 ==================== */}
        {subPage === 'font' && (
          <div className="space-y-4">
            <div className="cookie-card-warm rounded-[22px] p-4">
              <div className="text-[16px] font-black text-[#4B362A]">
                今天也想和你一起记下小日常
              </div>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#70584A]">
                把每一次出发、每一顿晚饭和每一个纪念日，都安安静静夹进小小手账里。
              </p>
            </div>

            <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
              {/* 字体样式 下拉 */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleDropdown('fontFamily')}
                  className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
                >
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    字体样式
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12.5px] font-bold text-[#8A7060]">
                      {FONT_FAMILY_LABELS[currentFontFamily]}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                        openDropdown === 'fontFamily' ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>
                {openDropdown === 'fontFamily' && (
                  <div className="animate-fade-up space-y-1.5 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3">
                    {(['system', 'rounded', 'serif'] as FontFamilyMode[]).map((f) => {
                      const active = currentFontFamily === f;
                      return (
                        <button
                          key={f}
                          type="button"
                          onClick={async () => {
                            await settingsRepo.save({ fontFamily: f });
                            setOpenDropdown(null);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between rounded-[13px] border-[1.5px] px-3 py-2 text-left transition ${
                            active
                              ? 'border-[#5A4032] bg-[#FFF4CC]'
                              : 'border-[#E5D3BE] bg-[#FFFDF9]'
                          }`}
                        >
                          <span className="text-[13px] font-extrabold text-[#4B362A]">
                            {FONT_FAMILY_LABELS[f]}
                          </span>
                          {active && <Check className="h-4 w-4 text-[#4B362A]" strokeWidth={2.8} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 字体大小 下拉 */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleDropdown('fontScale')}
                  className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
                >
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    字体大小
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12.5px] font-bold text-[#8A7060]">
                      {FONT_SCALE_LABELS[currentFontScale]}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                        openDropdown === 'fontScale' ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>
                {openDropdown === 'fontScale' && (
                  <div className="animate-fade-up space-y-1.5 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3">
                    {(['sm', 'md', 'lg'] as FontScaleMode[]).map((s) => {
                      const active = currentFontScale === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={async () => {
                            await settingsRepo.save({ fontScale: s });
                            setOpenDropdown(null);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between rounded-[13px] border-[1.5px] px-3 py-2 text-left transition ${
                            active
                              ? 'border-[#5A4032] bg-[#FFF4CC]'
                              : 'border-[#E5D3BE] bg-[#FFFDF9]'
                          }`}
                        >
                          <span className="text-[13px] font-extrabold text-[#4B362A]">
                            {FONT_SCALE_LABELS[s]}
                          </span>
                          {active && <Check className="h-4 w-4 text-[#4B362A]" strokeWidth={2.8} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ==================== 二级页：纪念日与倒数日（内嵌无弹窗） ==================== */}
        {subPage === 'anniversaries' && (
          <div className="space-y-4">
            {settings.anniversaries.length > 0 && (
              <div className="space-y-2.5">
                {settings.anniversaries.map((item) => {
                  const info = getAnniversaryBannerDisplay(item);
                  const preset = getAnniversaryColorPreset(item.color);
                  const isFeatured =
                    (settings.featuredBannerId ?? settings.anniversaries[0]?.id) === item.id;

                  return (
                    <div
                      key={item.id}
                      style={{
                        backgroundColor: preset.bg,
                        borderColor: preset.border,
                      }}
                      className="rounded-[18px] border-[1.6px] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[14px] font-black text-[#4B362A]">
                            <AnniversaryBadgeIcon icon={item.icon} size={17} />
                            <span className="truncate">{info.fullText}</span>
                          </div>
                          <div className="mt-0.5 font-journal-num text-[11.5px] font-bold text-[#6B5345]">
                            {item.date} · {item.mode === 'countdown' ? '倒数日' : '纪念日'}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSetFeaturedAnn(item.id)}
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                              isFeatured
                                ? 'border-[#5A4032] bg-[#FFA495] text-[#4B362A]'
                                : 'border-[#DFCAB4] bg-[#FFFDF9] text-[#6B5345]'
                            }`}
                          >
                            {isFeatured ? '✓ 顶部' : '展示'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAnn(item.id)}
                            aria-label={`删除 ${item.label}`}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#FFFDF9]/90 text-[#9A8170] hover:text-[#C84A3E]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2.5">
                        <CookieColorPicker
                          compact
                          value={item.color ?? 'peach'}
                          resolvedHex={preset.swatch}
                          swatches={ANNIVERSARY_COLORS.map((c) => ({
                            key: c.key,
                            label: c.label,
                            color: c.swatch,
                          }))}
                          minLightness={66}
                          maxLightness={92}
                          onChange={(c) => handleUpdateAnnColor(item.id, c)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={handleAddAnniversary}
              className="cookie-card-warm space-y-3 rounded-[22px] p-4"
            >
              <div className="text-[13.5px] font-black text-[#4B362A]">
                新增一条
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {ANNIVERSARY_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setAnnIcon(ic)}
                    className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.6px] transition ${
                      annIcon === ic
                        ? 'border-[#5A4032] bg-[#FFE38D] shadow-[0_2px_0_#5A4032]'
                        : 'border-[#DFCAB4] bg-[#FFFDF9]'
                    }`}
                  >
                    <AnniversaryBadgeIcon icon={ic} size={18} />
                  </button>
                ))}
              </div>

              <CookieColorPicker
                value={annColor}
                resolvedHex={annNewColorPreset.swatch}
                swatches={ANNIVERSARY_COLORS.map((c) => ({
                  key: c.key,
                  label: c.label,
                  color: c.swatch,
                }))}
                minLightness={66}
                maxLightness={92}
                onChange={setAnnColor}
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAnnMode('memorial')}
                  className={`cookie-btn-soft rounded-[13px] py-2 text-[12px] font-extrabold ${
                    annMode === 'memorial'
                      ? 'bg-[#FFA495] text-[#4B362A]'
                      : 'bg-[#FFFDF9] text-[#7D6658]'
                  }`}
                >
                  纪念日 · 已经几天
                </button>
                <button
                  type="button"
                  onClick={() => setAnnMode('countdown')}
                  className={`cookie-btn-soft rounded-[13px] py-2 text-[12px] font-extrabold ${
                    annMode === 'countdown'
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
                  value={annLabel}
                  onChange={(e) => setAnnLabel(e.target.value)}
                  placeholder={annMode === 'countdown' ? '如：她的生日' : '如：在一起'}
                  className="cookie-input w-full rounded-[13px] px-3 py-2 text-[13px] font-bold"
                />
                <CookieDatePicker
                  value={annDate}
                  onChange={setAnnDate}
                  ariaLabel="选择日期"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-[12px] font-bold text-[#6B5345]">
                  <input
                    type="checkbox"
                    checked={annSetFeatured}
                    onChange={(e) => setAnnSetFeatured(e.target.checked)}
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
        )}

        {/* ==================== 二级页：手账密码（按单本手账加密，下拉展开） ==================== */}
        {subPage === 'journalLock' && (
          <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
            {settings.journals.map((book) => {
              const hasLock = Boolean(book.passwordHash);
              const isOpen = expandedBookId === book.id;

              return (
                <div key={book.id}>
                  <button
                    type="button"
                    onClick={() => {
                      resetLockInputs();
                      setExpandedBookId(isOpen ? null : book.id);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <JournalBookCoverThumb
                        book={book}
                        sizeClass="h-9.5 w-9.5"
                        iconSize={20}
                        roundedClass="rounded-[12px]"
                      />
                      <span className="truncate text-[14px] font-extrabold text-[#4B362A]">
                        {book.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                          hasLock
                            ? 'bg-[#FFE89E] text-[#5D431E]'
                            : 'bg-[#FAF1E4] text-[#8A7060]'
                        }`}
                      >
                        {hasLock ? '已加密' : '未加密'}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="animate-fade-up space-y-2.5 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3.5">
                      {hasLock && (
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={12}
                          value={currentPinInput}
                          onChange={(e) => {
                            setCurrentPinInput(e.target.value);
                            setLockError('');
                          }}
                          placeholder="输入当前密码"
                          className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                        />
                      )}

                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={12}
                        value={newPinInput}
                        onChange={(e) => {
                          setNewPinInput(e.target.value);
                          setLockError('');
                        }}
                        placeholder={hasLock ? '输入新密码，至少 4 位' : '设置密码，至少 4 位'}
                        className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                      />

                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={12}
                        value={confirmPinInput}
                        onChange={(e) => {
                          setConfirmPinInput(e.target.value);
                          setLockError('');
                        }}
                        placeholder="再次确认密码"
                        className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                      />

                      {lockError && (
                        <div className="text-[12px] font-extrabold text-[#C84A3E]">
                          {lockError}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleSetBookPassword(book)}
                          className="cookie-btn-sm inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>{hasLock ? '修改密码' : '开启密码'}</span>
                        </button>

                        {hasLock && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleRemoveBookPassword(book)}
                              className="cookie-btn-soft inline-flex items-center justify-center gap-1 rounded-full bg-[#FDECE8] px-3.5 py-2 text-[12px] font-extrabold text-[#B84A3E]"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              <span>关闭密码</span>
                            </button>
                            {onLockJournalNow && (
                              <button
                                type="button"
                                onClick={() => {
                                  onLockJournalNow(book.id);
                                  showToast(`「${book.name}」已立即上锁`);
                                }}
                                className="cookie-btn-soft rounded-full bg-[#FFFDF9] px-3 py-2 text-[12px] font-extrabold text-[#5A4032]"
                              >
                                立即上锁
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* ==================== 二级页：本地导出与备份（全内嵌无弹窗） ==================== */}
        {subPage === 'backup' && (
          <div className="space-y-4">
            <section className="cookie-card-warm space-y-3 rounded-[22px] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-black text-[#4B362A]">
                  ZIP 备份包
                </span>
                {backupBusyText && (
                  <span className="text-[11.5px] font-extrabold text-[#D96857]">
                    {backupBusyText}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={handleExportZip}
                  className="cookie-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-[15px] bg-[#FFE38D] py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
                >
                  <Download className="h-4 w-4" strokeWidth={2.4} />
                  <span>导出 ZIP</span>
                </button>

                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => importInputRef.current?.click()}
                  className="cookie-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-[15px] bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
                >
                  <Upload className="h-4 w-4" strokeWidth={2.4} />
                  <span>导入 ZIP</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={(e) => handlePickImportZip(e.target.files?.[0])}
                />
              </div>

              {hasDemoItems && (
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={handleClearDemo}
                  className="cookie-btn-soft flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[15px] bg-[#FDECE8] py-2 text-[12.5px] font-extrabold text-[#B74A3E]"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>清空内置示例数据</span>
                </button>
              )}
            </section>

            {/* 内嵌导入预览与覆盖/合并选择面板 */}
            {pendingImport && (
              <section className="cookie-card-warm animate-fade-up space-y-3 rounded-[22px] p-4">
                <div className="flex items-center justify-between gap-2 text-[12.5px] font-extrabold text-[#4B362A]">
                  <span className="truncate">{pendingImport.file.name}</span>
                  <span className="shrink-0 font-journal-num text-[#B07A3B]">
                    {formatByteSize(pendingImport.info.fileSizeBytes)}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 font-journal-num text-[11px] font-extrabold text-[#4B362A]">
                  <span className="rounded-full bg-[#FFF9EC] px-2.5 py-0.5">
                    {pendingImport.info.journalsCount} 本手账
                  </span>
                  <span className="rounded-full bg-[#FFF9EC] px-2.5 py-0.5">
                    {pendingImport.info.eventsCount} 篇事件
                  </span>
                  <span className="rounded-full bg-[#FFF9EC] px-2.5 py-0.5">
                    {pendingImport.info.plansCount} 份计划
                  </span>
                  <span className="rounded-full bg-[#FFF9EC] px-2.5 py-0.5">
                    {pendingImport.info.notesCount} 条随笔
                  </span>
                  <span className="rounded-full bg-[#FFE89E] px-2.5 py-0.5">
                    {pendingImport.info.mediaCount} 张照片
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => setImportMode('overwrite')}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-[14px] border-[1.6px] py-2.5 text-[12.5px] font-extrabold transition ${
                      importMode === 'overwrite'
                        ? 'border-[#5A4032] bg-[#FFE89E] text-[#4B362A]'
                        : 'border-[#E5D3BE] bg-[#FFFDF9] text-[#7D6658]'
                    }`}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>覆盖当前数据</span>
                  </button>

                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => setImportMode('merge')}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-[14px] border-[1.6px] py-2.5 text-[12.5px] font-extrabold transition ${
                      importMode === 'merge'
                        ? 'border-[#5A4032] bg-[#DFF3E2] text-[#2F6638]'
                        : 'border-[#E5D3BE] bg-[#FFFDF9] text-[#7D6658]'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>智能合并</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => setPendingImport(null)}
                    className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#6B5345]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={handleConfirmImportZip}
                    className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                  >
                    {importMode === 'overwrite' ? '确认覆盖恢复' : '确认智能合并'}
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* ==================== 二级页：关于应用 ==================== */}
        {subPage === 'about' && (
          <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7] px-4 text-[13.5px]">
            <div className="flex items-center justify-between py-3.5">
              <span className="font-bold text-[#6B5345]">应用名称</span>
              <span className="font-extrabold text-[#4B362A]">小小手账</span>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="font-bold text-[#6B5345]">版本号</span>
              <span className="font-journal-num font-extrabold text-[#4B362A]">
                {APP_VERSION}
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="font-bold text-[#6B5345]">应用标识</span>
              <span className="font-journal-num text-[12.5px] font-bold text-[#8A7060]">
                {APP_PACKAGE_ID}
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <span className="font-bold text-[#6B5345]">数据存储</span>
              <span className="font-bold text-[#8A7060]">本机离线优先</span>
            </div>
          </section>
        )}
      </div>

      {/* 退出登录确认弹窗 */}
      {confirmLogoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setConfirmLogoutOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="确认退出登录"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[310px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-black text-[#4B362A]">
              确定退出登录吗？
            </h3>
            <p className="mt-1.5 text-[12.5px] font-medium text-[#7D6658]">
              退出后本机手账内容依然保留。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(false)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleLogoutConfirm}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认退出
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
