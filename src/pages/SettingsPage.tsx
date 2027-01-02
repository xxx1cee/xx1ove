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
import { createT, getLanguageLabel, LANGUAGE_OPTIONS } from '../i18n';
import {
  BUNDLED_APP_VERSION,
  formatVersionTag,
  type AppUpdateCheckResult,
} from '../storage/appUpdateService';
import {
  exportBackupZip,
  importBackupZip,
  inspectBackupZip,
  type BackupImportMode,
  type BackupInspection,
} from '../storage/backupService';
import {
  DEFAULT_CLOUD_SYNC_URL,
  logoutCloud,
} from '../storage/cloudSyncService';
import {
  ANNIVERSARY_COLORS,
  clearDemoData,
  createId,
  getAnniversaryColorPreset,
  getCurrentActor,
  settingsRepo,
} from '../storage/db';
import {
  PHOTO_QUALITY_OPTIONS,
  saveImageBlob,
  useMediaUrl,
} from '../storage/mediaService';
import type {
  AnniversaryColorKey,
  AnniversaryItem,
  AnniversaryMode,
  AppLanguage,
  AppSettings,
  BgMode,
  BgPatternKey,
  FontFamilyMode,
  FontScaleMode,
  JournalBook,
  PhotoQualityMode,
  StickerStyle,
  ThemeMode,
} from '../types/models';
import {
  BG_BLUR_OPTIONS,
  BG_COLOR_PRESETS,
  BG_PATTERN_PRESETS,
  buildBgPatternDataUrl,
  buildPhotoWallpaperVisuals,
  getBgColorRawHexForPicker,
  getBgSummaryLabel,
  resolveBgColorHex,
} from '../utils/backgroundPresets';
import { getAnniversaryBannerDisplay, getTodayStr } from '../utils/dateUtils';
import {
  canManageBookLock,
  isPartnerLockedBook,
} from '../utils/journalAccess';
import { hashJournalPassword, verifyJournalPassword } from '../utils/passcode';
import { useIsDarkTheme } from '../utils/useIsDarkTheme';

export const APP_VERSION = formatVersionTag(BUNDLED_APP_VERSION);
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
  lockedBookIds?: Set<string>;
  updateInfo?: AppUpdateCheckResult | null;
  checkingUpdate?: boolean;
  onCheckUpdate?: () => Promise<AppUpdateCheckResult | null>;
  onOpenUpdateModal?: () => void;
  onUnlockBook?: (book: JournalBook) => void;
  onSyncTrigger?: () => void;
  onNavigateSubPage: (sub: SettingsSubPage) => void;
  onBack: () => void;
}

const ANNIVERSARY_ICONS = ['💕', '🎂', '💍', '✈️', '🌸', '🎁', '⛰️'];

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
  lockedBookIds,
  updateInfo,
  checkingUpdate,
  onCheckUpdate,
  onOpenUpdateModal,
  onUnlockBook,
  onSyncTrigger,
  onNavigateSubPage,
  onBack,
}: SettingsPageProps) {
  const isDark = useIsDarkTheme();
  const t = createT(settings.language);
  const currentActor = getCurrentActor(settings);
  const partnerNickname = settings.accountSpace?.partner?.nickname;
  const [toast, setToast] = useState('');
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  // 纪念日内嵌新增状态
  const [annLabel, setAnnLabel] = useState('');
  const [annDate, setAnnDate] = useState(getTodayStr());
  const [annMode, setAnnMode] = useState<AnniversaryMode>('countdown');
  const [annIcon, setAnnIcon] = useState('🎂');
  const [annColor, setAnnColor] = useState<AnniversaryColorKey>('peach');
  const [annSetFeatured, setAnnSetFeatured] = useState(true);

  // 手账密码状态：已加密手账默认只展示「修改密码」「关闭密码」，点击后再展开对应输入框
  const [expandedBookId, setExpandedBookId] = useState<string | null>(null);
  const [lockAction, setLockAction] = useState<'idle' | 'change' | 'disable'>('idle');
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [lockError, setLockError] = useState('');

  // 本地导出与备份状态（完全内嵌）
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupBusyText, setBackupBusyText] = useState('');
  const [pendingImport, setPendingImport] = useState<{
    file: File;
    info: BackupInspection;
  } | null>(null);
  const [importMode, setImportMode] = useState<BackupImportMode>('overwrite');
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const [bgUploading, setBgUploading] = useState(false);

  const currentTheme: ThemeMode = settings.themeMode ?? 'light';
  const currentBgMode: BgMode = settings.bgMode ?? 'solid';
  const currentBgColor = settings.bgColor ?? 'cream';
  const currentBgColorDark = settings.bgColorDark;
  const activeBgColorKey = isDark
    ? currentBgColorDark || currentBgColor
    : currentBgColor;
  const currentBgPattern: BgPatternKey = settings.bgPattern ?? 'cats';
  const currentBgOverlay = settings.bgImageOverlay ?? 0.72;
  const currentBgBlur = settings.bgImageBlur ?? 2;
  const currentBgDarkDim = settings.bgImageDarkDim ?? true;
  const bgImagePreviewUrl = useMediaUrl(settings.bgImageMediaId, 'thumb');
  const previewWallpaperVisuals = buildPhotoWallpaperVisuals({
    isDark,
    overlay: currentBgOverlay,
    blurPx: currentBgBlur,
    darkAutoDim: currentBgDarkDim,
  });
  const currentSticker: StickerStyle = settings.stickerStyle ?? 'washi';
  const currentFontFamily: FontFamilyMode = settings.fontFamily ?? 'system';
  const currentFontScale: FontScaleMode = settings.fontScale ?? 'md';
  const currentQuality: PhotoQualityMode = settings.photoQuality ?? 'balanced';
  const currentLanguage: AppLanguage = settings.language ?? 'zh-CN';

  const themeLabels: Record<ThemeMode, string> = {
    light: t('themeLight'),
    dark: t('themeDark'),
    system: t('themeSystem'),
  };
  const stickerLabels: Record<StickerStyle, string> = {
    washi: t('stickerWashi'),
    minimal: t('stickerMinimal'),
    none: t('stickerNone'),
  };
  const fontFamilyLabels: Record<FontFamilyMode, string> = {
    system: t('fontSystem'),
    rounded: t('fontRounded'),
    serif: t('fontSerif'),
  };
  const fontScaleLabels: Record<FontScaleMode, string> = {
    sm: t('fontSm'),
    md: t('fontMd'),
    lg: t('fontLg'),
  };
  const subpageTitles: Record<SettingsSubPage, string> = {
    root: t('settings'),
    appearance: t('setAppearance'),
    font: t('setFont'),
    anniversaries: t('setAnniversaries'),
    journalLock: t('setJournalLock'),
    backup: t('setBackup'),
    about: t('setAbout'),
  };

  const currentQualityLabel =
    PHOTO_QUALITY_OPTIONS.find((o) => o.mode === currentQuality)?.label ?? '高清平衡';
  const lockedBooksCount = settings.journals.filter((j) => Boolean(j.passwordHash)).length;
  const isLoggedIn = Boolean(settings.accountSpace?.account);

  const featuredBannerIds = Array.isArray(settings.featuredBannerIds)
    ? settings.featuredBannerIds
    : settings.featuredBannerId
      ? [settings.featuredBannerId]
      : [];

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
  };

  const toggleDropdown = (key: string) => {
    setOpenDropdown((curr) => (curr === key ? null : key));
  };

  const handleLogoutConfirm = async () => {
    setConfirmLogoutOpen(false);
    const cloud = settings.accountSpace?.cloudSync;
    if (cloud?.token) {
      await logoutCloud(cloud.serverUrl || DEFAULT_CLOUD_SYNC_URL, cloud.token);
    }
    await settingsRepo.save({
      accountSpace: {
        ...settings.accountSpace,
        account: null,
        partner: null,
        pendingInvite: null,
        cloudSync: cloud
          ? {
              serverUrl: cloud.serverUrl,
              deviceId: cloud.deviceId,
            }
          : null,
      },
    });
    showToast('已退出登录');
  };

  // === 纪念日管理（支持不显示，或最多同时展示 3 个） ===
  const handleToggleFeaturedAnn = async (id: string) => {
    if (featuredBannerIds.includes(id)) {
      const next = featuredBannerIds.filter((x) => x !== id);
      await settingsRepo.save({
        featuredBannerIds: next,
        featuredBannerId: next[0],
      });
      showToast(next.length === 0 ? '顶部已隐藏' : `顶部已选 ${next.length} / 3`);
      return;
    }
    if (featuredBannerIds.length >= 3) {
      showToast('顶部最多同时展示 3 个');
      return;
    }
    const next = [...featuredBannerIds, id];
    await settingsRepo.save({
      featuredBannerIds: next,
      featuredBannerId: next[0],
    });
    showToast(`顶部已选 ${next.length} / 3`);
  };

  const handleHideTopBanners = async () => {
    await settingsRepo.save({
      featuredBannerIds: [],
      featuredBannerId: undefined,
    });
    showToast('首页顶部已设为不显示');
  };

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
    const nextFeatured =
      annSetFeatured && featuredBannerIds.length < 3
        ? [...featuredBannerIds, item.id]
        : featuredBannerIds;
    await settingsRepo.save({
      anniversaries: nextList,
      featuredBannerIds: nextFeatured,
      featuredBannerId: nextFeatured[0],
    });
    onSyncTrigger?.();
    setAnnLabel('');
    showToast(`已添加「${clean}」`);
  };

  const handleUpdateAnnColor = async (id: string, color: AnniversaryColorKey) => {
    await settingsRepo.save({
      anniversaries: settings.anniversaries.map((a) =>
        a.id === id ? { ...a, color } : a,
      ),
    });
    onSyncTrigger?.();
  };

  const handleDeleteAnn = async (id: string) => {
    const nextList = settings.anniversaries.filter((a) => a.id !== id);
    const nextFeatured = featuredBannerIds.filter((x) => x !== id);
    await settingsRepo.save({
      anniversaries: nextList,
      featuredBannerIds: nextFeatured,
      featuredBannerId: nextFeatured[0],
    });
    onSyncTrigger?.();
    showToast('已删除');
  };

  // === 手账本密码操作 ===
  const resetLockInputs = () => {
    setLockAction('idle');
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setLockError('');
  };

  const handleSetBookPassword = async (book: JournalBook) => {
    if (!canManageBookLock(book, currentActor.userId)) {
      setLockError('仅该手账创建者可设置或修改密码');
      return;
    }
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
    const now = Date.now();
    const nextJournals = settings.journals.map((j) =>
      j.id === book.id
        ? {
            ...j,
            passwordHash: hash,
            ownerUserId:
              j.ownerUserId && j.ownerUserId !== 'local_me'
                ? j.ownerUserId
                : currentActor.userId,
            ownerNickname:
              j.ownerNickname && j.ownerNickname !== '我'
                ? j.ownerNickname
                : currentActor.nickname,
            lockUpdatedAt: now,
          }
        : j,
    );
    await settingsRepo.save({ journals: nextJournals });
    const updatedBook = nextJournals.find((j) => j.id === book.id);
    if (updatedBook) onUnlockBook?.(updatedBook);
    onSyncTrigger?.();
    resetLockInputs();
    setExpandedBookId(null);
    showToast(book.passwordHash ? `已修改「${book.name}」的密码` : `已为「${book.name}」开启密码`);
  };

  const handleRemoveBookPassword = async (book: JournalBook) => {
    if (!book.passwordHash) return;
    if (!canManageBookLock(book, currentActor.userId)) {
      setLockError('仅该手账创建者可关闭密码');
      return;
    }
    const ok = await verifyJournalPassword(currentPinInput, book.passwordHash);
    if (!ok) {
      setLockError('当前密码不正确');
      return;
    }
    const nextJournals = settings.journals.map((j) =>
      j.id === book.id
        ? {
            ...j,
            passwordHash: undefined,
            lockUpdatedAt: Date.now(),
          }
        : j,
    );
    await settingsRepo.save({ journals: nextJournals });
    const updatedBook = nextJournals.find((j) => j.id === book.id);
    if (updatedBook) onUnlockBook?.(updatedBook);
    onSyncTrigger?.();
    resetLockInputs();
    setExpandedBookId(null);
    showToast(`已关闭「${book.name}」的密码`);
  };

  const handleVerifyPartnerBookUnlock = async (book: JournalBook) => {
    if (!book.passwordHash) return;
    const ok = await verifyJournalPassword(currentPinInput, book.passwordHash);
    if (!ok) {
      setLockError('密码不正确，请重试');
      return;
    }
    onUnlockBook?.(book);
    resetLockInputs();
    setExpandedBookId(null);
    showToast(`已解锁「${book.name}」`);
  };

  // === 本地导出与备份操作 ===
  const handleExportZip = async () => {
    setBackupBusy(true);
    setBackupBusyText('正在打包备份...');
    try {
      const res = await exportBackupZip();
      showToast(`备份完成：${formatByteSize(res.sizeBytes)} · ${res.mediaCount} 张图`);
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
        showToast(`恢复完成：${res.eventsCount} 篇事件 · ${res.mediaCount} 张图`);
      } else {
        showToast(`合并完成：新增 ${res.mediaCount} 张图 · 去重 ${res.skippedDuplicates} 条`);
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

  const annNewColorPreset = getAnniversaryColorPreset(annColor, isDark);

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
          {subpageTitles[subPage]}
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
                    {t('setAppearance')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-bold text-[#8A7060]">
                    {themeLabels[currentTheme]}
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
                    {t('setFont')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-bold text-[#8A7060]">
                    {fontFamilyLabels[currentFontFamily]} · {fontScaleLabels[currentFontScale]}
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
                    {t('setAnniversaries')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-journal-num text-[12px] font-bold text-[#8A7060]">
                    {featuredBannerIds.length === 0
                      ? t('topHidden')
                      : `${featuredBannerIds.length} / 3`}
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
                    {t('setJournalLock')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-bold text-[#8A7060]">
                    {lockedBooksCount > 0 ? `${lockedBooksCount} 本${t('locked')}` : t('notEnabled')}
                  </span>
                  <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
                </div>
              </button>
            </section>

            <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
              {/* 照片清晰度：下拉选择 + 简洁自然解释 */}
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
                      {t('setPhotoQuality')}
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
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[13px] border-[1.5px] px-3 py-2 text-left transition ${
                            active
                              ? 'border-[#5A4032] bg-[#FFF4CC]'
                              : 'border-[#E5D3BE] bg-[#FFFDF9]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[13px] font-extrabold text-[#4B362A]">
                              {opt.label}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium text-[#8A7060]">
                              {opt.desc}
                            </div>
                          </div>
                          {active && <Check className="h-4 w-4 shrink-0 text-[#4B362A]" strokeWidth={2.8} />}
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
                    {t('setBackup')}
                  </span>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-[#8A7060]" />
              </button>

              {/* 语言：简繁英三语真实切换下拉 */}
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
                      {t('setLanguage')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-bold text-[#8A7060]">
                      {getLanguageLabel(currentLanguage)}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                        openDropdown === 'language' ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {openDropdown === 'language' && (
                  <div className="animate-fade-up space-y-1.5 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-2.5">
                    {LANGUAGE_OPTIONS.map((opt) => {
                      const active = currentLanguage === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={async () => {
                            await settingsRepo.save({ language: opt.code });
                            setOpenDropdown(null);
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
                    {t('setAbout')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {updateInfo?.hasUpdate ? (
                    <span className="rounded-full bg-[#FFA495] px-2 py-0.5 font-journal-num text-[11px] font-black text-[#4B362A]">
                      新版本 {formatVersionTag(updateInfo.latest.version)}
                    </span>
                  ) : (
                    <span className="font-journal-num text-[12px] font-bold text-[#8A7060]">
                      {updateInfo ? formatVersionTag(updateInfo.currentVersion) : APP_VERSION}
                    </span>
                  )}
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
              <span>{t('logout')}</span>
            </button>
          </>
        )}

        {/* ==================== 二级页：外观 ==================== */}
        {subPage === 'appearance' && (
          <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
            <div>
              <button
                type="button"
                onClick={() => toggleDropdown('themeMode')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <span className="text-[14px] font-extrabold text-[#4B362A]">
                  {t('themeMode')}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-bold text-[#8A7060]">
                    {themeLabels[currentTheme]}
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
                          {themeLabels[mode]}
                        </span>
                        {active && <Check className="h-4 w-4 text-[#4B362A]" strokeWidth={2.8} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => toggleDropdown('pageBackground')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <span className="text-[14px] font-extrabold text-[#4B362A]">
                  页面背景
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-bold text-[#8A7060]">
                    {getBgSummaryLabel(
                      currentBgMode,
                      currentBgColor,
                      currentBgPattern,
                      isDark,
                      currentBgColorDark,
                    )}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#8A7060] transition-transform duration-200 ${
                      openDropdown === 'pageBackground' ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </button>
              {openDropdown === 'pageBackground' && (
                <div className="animate-fade-up space-y-3.5 border-t border-dashed border-[#EFE5D7] bg-[#FAF4E8]/70 px-4 py-3.5">
                  {/* 背景类型切换：纯色 / 可爱图案 / 照片背景 */}
                  <div className="grid grid-cols-3 gap-1.5 rounded-[14px] border border-[#DFCAB4] bg-[#FFFDF9] p-1">
                    {(
                      [
                        { mode: 'solid', label: '纯色' },
                        { mode: 'pattern', label: '可爱图案' },
                        { mode: 'image', label: '上传照片' },
                      ] as const
                    ).map((tab) => {
                      const active = currentBgMode === tab.mode;
                      return (
                        <button
                          key={tab.mode}
                          type="button"
                          onClick={async () => {
                            await settingsRepo.save({ bgMode: tab.mode });
                          }}
                          className={`cursor-pointer rounded-[10px] py-1.5 text-[12px] font-extrabold transition ${
                            active
                              ? isDark
                                ? 'bg-[#3D3120] text-[#FFE08E] shadow-sm'
                                : 'bg-[#FFE38D] text-[#4B362A] shadow-sm'
                              : 'text-[#8A7060]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* 纯色色板 + 自定义色轮：浅色/深色各自记住专属配色 */}
                  {currentBgMode !== 'image' && (
                    <div className="space-y-2">
                      <span className="block text-[12px] font-extrabold text-[#6B5345]">
                        {isDark ? '深色背景底色' : '浅色背景底色'}
                      </span>
                      <CookieColorPicker
                        value={activeBgColorKey}
                        resolvedHex={getBgColorRawHexForPicker(
                          currentBgColor,
                          isDark,
                          currentBgColorDark,
                        )}
                        swatches={BG_COLOR_PRESETS.map((preset) => ({
                          key: preset.key,
                          label: isDark ? preset.darkLabel : preset.label,
                          color: isDark ? preset.darkSwatch : preset.swatch,
                        }))}
                        minLightness={isDark ? 10 : 74}
                        maxLightness={isDark ? 28 : 97}
                        onChange={(nextVal) => {
                          if (isDark) {
                            void settingsRepo.save({ bgColorDark: nextVal });
                          } else {
                            void settingsRepo.save({ bgColor: nextVal });
                          }
                        }}
                      />
                    </div>
                  )}

                  {/* 可爱预设图案画廊 */}
                  {currentBgMode === 'pattern' && (
                    <div className="space-y-2">
                      <span className="block text-[12px] font-extrabold text-[#6B5345]">
                        手绘底纹图案
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {BG_PATTERN_PRESETS.map((pat) => {
                          const active = currentBgPattern === pat.key;
                          const bgTile = buildBgPatternDataUrl(pat.key, isDark);
                          const baseHex = resolveBgColorHex(
                            currentBgColor,
                            isDark,
                            currentBgColorDark,
                          );
                          return (
                            <button
                              key={pat.key}
                              type="button"
                              onClick={() => {
                                void settingsRepo.save({
                                  bgMode: 'pattern',
                                  bgPattern: pat.key,
                                });
                              }}
                              className={`cursor-pointer overflow-hidden rounded-[14px] border-[1.8px] text-center transition ${
                                active
                                  ? isDark
                                    ? 'border-[#E6BE82] shadow-[0_2px_0_#140F0C]'
                                    : 'border-[#5A4032] shadow-[0_2px_0_#D8C2A8]'
                                  : 'border-[#DFCAB4]'
                              }`}
                            >
                              <div
                                className="h-14 w-full"
                                style={{
                                  backgroundColor: baseHex,
                                  backgroundImage: bgTile.image,
                                  backgroundSize: bgTile.size,
                                }}
                              />
                              <div
                                className={`py-1 text-[11px] font-extrabold ${
                                  active
                                    ? isDark
                                      ? 'bg-[#3D3120] text-[#FFE08E]'
                                      : 'bg-[#FFE38D] text-[#4B362A]'
                                    : 'bg-[#FFFDF9] text-[#6B5345]'
                                }`}
                              >
                                {pat.label}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 自定义图片背景 */}
                  {currentBgMode === 'image' && (
                    <div className="space-y-2.5">
                      <input
                        ref={bgFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setBgUploading(true);
                          try {
                            const saved = await saveImageBlob(file, undefined, 'balanced');
                            await settingsRepo.save({
                              bgMode: 'image',
                              bgImageMediaId: saved.id,
                            });
                            showToast('背景照片已更新');
                          } catch {
                            showToast('读取照片失败，请重试');
                          } finally {
                            setBgUploading(false);
                          }
                        }}
                      />

                      {bgImagePreviewUrl ? (
                        <div className="relative h-28 w-full overflow-hidden rounded-[16px] border-[1.6px] border-[#DFCAB4]">
                          <img
                            src={bgImagePreviewUrl}
                            alt="背景预览"
                            className="h-full w-full object-cover transition-[filter,transform] duration-200"
                            style={{
                              filter: previewWallpaperVisuals.imgFilter,
                              transform: previewWallpaperVisuals.imgTransform,
                            }}
                          />
                          <div
                            className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-3"
                            style={{
                              background: previewWallpaperVisuals.scrimBackground,
                            }}
                          >
                            <span
                              className={`rounded-full border px-3 py-1 text-[11.5px] font-extrabold backdrop-blur-md ${
                                isDark
                                  ? 'border-[#EBD4BC]/25 bg-[#221B17]/85 text-[#F5E9D9]'
                                  : 'border-[#DFCAB4] bg-[#FFFDF9]/90 text-[#4B362A]'
                              }`}
                            >
                              卡片文字清晰预览
                            </span>
                            <span
                              className={`text-[10.5px] font-bold ${
                                isDark ? 'text-[#E5D4C1]/90' : 'text-[#5A4032]/85'
                              }`}
                            >
                              {isDark && currentBgDarkDim
                                ? '深色已自动压暗壁纸'
                                : '当前亮度与遮罩效果'}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-[14px] border border-dashed border-[#DFCAB4] bg-[#FFFDF9] px-3 py-4 text-center text-[12px] font-bold text-[#8A7060]">
                          从相册选一张喜欢的壁纸或合照作为背景
                        </div>
                      )}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={bgUploading}
                          onClick={() => bgFileInputRef.current?.click()}
                          className="cookie-btn-sm flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FFE38D] py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {bgUploading
                              ? '处理中...'
                              : bgImagePreviewUrl
                                ? '更换照片'
                                : '选择背景照片'}
                          </span>
                        </button>
                        {settings.bgImageMediaId && (
                          <button
                            type="button"
                            onClick={async () => {
                              await settingsRepo.save({
                                bgMode: 'solid',
                                bgImageMediaId: undefined,
                              });
                              showToast('已恢复纯色背景');
                            }}
                            className="cookie-btn-soft inline-flex items-center justify-center gap-1 rounded-full bg-[#FFFDF9] px-3.5 py-2 text-[12px] font-extrabold text-[#B84A3E]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>清除</span>
                          </button>
                        )}
                      </div>

                      {bgImagePreviewUrl && (
                        <div className="space-y-3 rounded-[14px] border border-[#E5D3BE] bg-[#FFFDF9] px-3 py-3">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11.5px] font-extrabold text-[#6B5345]">
                              <span>柔化遮罩浓淡</span>
                              <span className="font-journal-num">
                                {Math.round(currentBgOverlay * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={35}
                              max={90}
                              step={1}
                              value={Math.round(currentBgOverlay * 100)}
                              onChange={(e) => {
                                const nextVal = Number(e.target.value) / 100;
                                void settingsRepo.save({ bgImageOverlay: nextVal });
                              }}
                              className="w-full accent-[#E88373]"
                            />
                          </div>

                          <div className="space-y-1.5 border-t border-dashed border-[#EFE5D7] pt-2.5">
                            <span className="block text-[11.5px] font-extrabold text-[#6B5345]">
                              背景模糊度
                            </span>
                            <div className="grid grid-cols-4 gap-1.5">
                              {BG_BLUR_OPTIONS.map((opt) => {
                                const active = currentBgBlur === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                      void settingsRepo.save({
                                        bgImageBlur: opt.value,
                                      });
                                    }}
                                    className={`cursor-pointer rounded-[10px] border py-1 text-[11.5px] font-extrabold transition ${
                                      active
                                        ? isDark
                                          ? 'border-[#E6BE82] bg-[#3D3120] text-[#FFE08E]'
                                          : 'border-[#5A4032] bg-[#FFE38D] text-[#4B362A]'
                                        : 'border-[#E5D3BE] bg-[#FAF4E8]/70 text-[#7A6152]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3 border-t border-dashed border-[#EFE5D7] pt-2.5">
                            <span className="text-[12px] font-extrabold text-[#4B362A]">
                              深色自动压暗壁纸
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={currentBgDarkDim}
                              aria-label="深色自动压暗壁纸"
                              onClick={() => {
                                void settingsRepo.save({
                                  bgImageDarkDim: !currentBgDarkDim,
                                });
                              }}
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                                currentBgDarkDim
                                  ? 'border-[#D97262] bg-[#FFA495]'
                                  : isDark
                                    ? 'border-[#5E4B3E] bg-[#382D26]'
                                    : 'border-[#D5BEA7] bg-[#E8DACA]'
                              }`}
                            >
                              <span
                                style={{ backgroundColor: '#FFFDF9' }}
                                className={`inline-block h-4.5 w-4.5 transform rounded-full shadow transition-transform ${
                                  currentBgDarkDim ? 'translate-x-5' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => toggleDropdown('stickerStyle')}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
              >
                <span className="text-[14px] font-extrabold text-[#4B362A]">
                  {t('stickerStyle')}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-bold text-[#8A7060]">
                    {stickerLabels[currentSticker]}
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
                          {stickerLabels[style]}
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
              <div>
                <button
                  type="button"
                  onClick={() => toggleDropdown('fontFamily')}
                  className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
                >
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    {t('fontStyle')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12.5px] font-bold text-[#8A7060]">
                      {fontFamilyLabels[currentFontFamily]}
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
                            {fontFamilyLabels[f]}
                          </span>
                          {active && <Check className="h-4 w-4 text-[#4B362A]" strokeWidth={2.8} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => toggleDropdown('fontScale')}
                  className="flex w-full cursor-pointer items-center justify-between px-4 py-3.5 text-left transition hover:bg-[#FFF9EC]"
                >
                  <span className="text-[14px] font-extrabold text-[#4B362A]">
                    {t('fontSize')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12.5px] font-bold text-[#8A7060]">
                      {fontScaleLabels[currentFontScale]}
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
                            {fontScaleLabels[s]}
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

        {/* ==================== 二级页：纪念日与倒数日（支持不显示 / 最多展示 3 个） ==================== */}
        {subPage === 'anniversaries' && (
          <div className="space-y-4">
            <div className="cookie-card-warm flex items-center justify-between rounded-[18px] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-extrabold text-[#4B362A]">
                  {t('topShow')}
                </span>
                <span className="rounded-full bg-[#FFF4D6] px-2 py-0.5 font-journal-num text-[11px] font-extrabold text-[#7A5413]">
                  {featuredBannerIds.length} / 3
                </span>
              </div>
              <button
                type="button"
                onClick={handleHideTopBanners}
                className={`cursor-pointer rounded-full border-[1.5px] px-3 py-1 text-[11.5px] font-extrabold transition ${
                  featuredBannerIds.length === 0
                    ? 'border-[#5A4032] bg-[#FFE38D] text-[#4B362A]'
                    : 'border-[#DFCAB4] bg-[#FFFDF9] text-[#7D6658]'
                }`}
              >
                {featuredBannerIds.length === 0 ? '✓ 已隐藏' : t('topHidden')}
              </button>
            </div>

            {settings.anniversaries.length > 0 && (
              <div className="space-y-2.5">
                {settings.anniversaries.map((item) => {
                  const info = getAnniversaryBannerDisplay(item);
                  const preset = getAnniversaryColorPreset(item.color, isDark);
                  const isFeatured = featuredBannerIds.includes(item.id);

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
                            onClick={() => handleToggleFeaturedAnn(item.id)}
                            className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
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
                  <span>同时展示在顶部</span>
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

        {/* ==================== 二级页：手账密码（仅创建者可设置/改密/关密；伴侣可验证解锁） ==================== */}
        {subPage === 'journalLock' && (
          <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7]">
            {settings.journals.map((book) => {
              const hasLock = Boolean(book.passwordHash);
              const isOwner = canManageBookLock(book, currentActor.userId);
              const isPartnerLocked = isPartnerLockedBook(book, currentActor.userId);
              const isStillLocked = lockedBookIds ? lockedBookIds.has(book.id) : hasLock;
              const ownerLabel =
                (book.ownerNickname && book.ownerNickname !== '我'
                  ? book.ownerNickname
                  : partnerNickname) || '对方';
              const isOpen = expandedBookId === book.id;

              const badgeText = !isOwner
                ? hasLock
                  ? isStillLocked
                    ? `${ownerLabel}已加密`
                    : '已解锁'
                  : `${ownerLabel}创建`
                : hasLock
                  ? t('locked')
                  : t('unlocked');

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
                          hasLock && isStillLocked
                            ? 'bg-[#FFE89E] text-[#5D431E]'
                            : hasLock && !isStillLocked
                              ? 'bg-[#DFF3E2] text-[#2F6638]'
                              : 'bg-[#FAF1E4] text-[#8A7060]'
                        }`}
                      >
                        {badgeText}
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
                      {!isOwner ? (
                        <>
                          <p className="text-[12px] font-medium leading-relaxed text-[#7D6658]">
                            {isPartnerLocked
                              ? `该手账由「${ownerLabel}」加密，仅创建者可修改或关闭密码。`
                              : `该手账由「${ownerLabel}」创建，仅创建者可设置加密。`}
                          </p>
                          {isPartnerLocked && isStillLocked && (
                            <>
                              <input
                                type="password"
                                inputMode="numeric"
                                maxLength={12}
                                value={currentPinInput}
                                onChange={(e) => {
                                  setCurrentPinInput(e.target.value);
                                  setLockError('');
                                }}
                                placeholder="输入对方手账密码以解锁"
                                className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                              />
                              {lockError && (
                                <div className="text-[12px] font-extrabold text-[#C84A3E]">
                                  {lockError}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => handleVerifyPartnerBookUnlock(book)}
                                className="cookie-btn-sm inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                              >
                                <Unlock className="h-3.5 w-3.5" />
                                <span>验证解锁</span>
                              </button>
                            </>
                          )}
                        </>
                      ) : !hasLock ? (
                        <>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={12}
                            value={newPinInput}
                            onChange={(e) => {
                              setNewPinInput(e.target.value);
                              setLockError('');
                            }}
                            placeholder="设置密码，至少 4 位"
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
                          <button
                            type="button"
                            onClick={() => handleSetBookPassword(book)}
                            className="cookie-btn-sm inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>{t('enablePassword')}</span>
                          </button>
                        </>
                      ) : lockAction === 'idle' ? (
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setLockError('');
                              setCurrentPinInput('');
                              setNewPinInput('');
                              setConfirmPinInput('');
                              setLockAction('change');
                            }}
                            className="cookie-btn-sm inline-flex items-center justify-center gap-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>{t('modifyPassword')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLockError('');
                              setCurrentPinInput('');
                              setLockAction('disable');
                            }}
                            className="cookie-btn-soft inline-flex items-center justify-center gap-1 rounded-full bg-[#FDECE8] py-2 text-[12.5px] font-extrabold text-[#B84A3E]"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            <span>{t('disablePassword')}</span>
                          </button>
                        </div>
                      ) : lockAction === 'change' ? (
                        <>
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
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={12}
                            value={newPinInput}
                            onChange={(e) => {
                              setNewPinInput(e.target.value);
                              setLockError('');
                            }}
                            placeholder="输入新密码，至少 4 位"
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
                            placeholder="再次确认新密码"
                            className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                          />
                          {lockError && (
                            <div className="text-[12px] font-extrabold text-[#C84A3E]">
                              {lockError}
                            </div>
                          )}
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={resetLockInputs}
                              className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#6B5345]"
                            >
                              {t('cancel')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetBookPassword(book)}
                              className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                            >
                              确认修改
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={12}
                            value={currentPinInput}
                            onChange={(e) => {
                              setCurrentPinInput(e.target.value);
                              setLockError('');
                            }}
                            placeholder="输入当前密码以关闭"
                            className="cookie-input w-full rounded-[13px] px-3.5 py-2 text-[13px] font-bold"
                          />
                          {lockError && (
                            <div className="text-[12px] font-extrabold text-[#C84A3E]">
                              {lockError}
                            </div>
                          )}
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={resetLockInputs}
                              className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#6B5345]"
                            >
                              {t('cancel')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveBookPassword(book)}
                              className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                            >
                              确认关闭
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* ==================== 二级页：本地导出与备份（自然简短解释） ==================== */}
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

              <p className="text-[12px] font-medium leading-relaxed text-[#7D6658]">
                把所有手账、日历、计划和照片打成一份压缩包，换手机或重装时直接导回来。
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={handleExportZip}
                  className="cookie-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-[15px] bg-[#FFE38D] py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
                >
                  <Download className="h-4 w-4" strokeWidth={2.4} />
                  <span>{t('exportZip')}</span>
                </button>

                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => importInputRef.current?.click()}
                  className="cookie-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-[15px] bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
                >
                  <Upload className="h-4 w-4" strokeWidth={2.4} />
                  <span>{t('importZip')}</span>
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

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => setImportMode('overwrite')}
                    className={`flex w-full cursor-pointer items-start gap-2.5 rounded-[14px] border-[1.6px] p-3 text-left transition ${
                      importMode === 'overwrite'
                        ? 'border-[#5A4032] bg-[#FFE89E]'
                        : 'border-[#E5D3BE] bg-[#FFFDF9]'
                    }`}
                  >
                    <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-[#4B362A]" />
                    <div>
                      <div className="text-[13px] font-black text-[#4B362A]">
                        {t('overwriteData')}
                      </div>
                      <div className="mt-0.5 text-[11.5px] font-medium text-[#70584A]">
                        用备份包替换现在的内容，适合换手机
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => setImportMode('merge')}
                    className={`flex w-full cursor-pointer items-start gap-2.5 rounded-[14px] border-[1.6px] p-3 text-left transition ${
                      importMode === 'merge'
                        ? 'border-[#5A4032] bg-[#DFF3E2]'
                        : 'border-[#E5D3BE] bg-[#FFFDF9]'
                    }`}
                  >
                    <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#2F6638]" />
                    <div>
                      <div className="text-[13px] font-black text-[#4B362A]">
                        {t('smartMerge')}
                      </div>
                      <div className="mt-0.5 text-[11.5px] font-medium text-[#70584A]">
                        保留现在的内容，只补进多出来的部分
                      </div>
                    </div>
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => setPendingImport(null)}
                    className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#6B5345]"
                  >
                    {t('cancel')}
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
          <div className="space-y-4">
            <section className="cookie-card-warm flex items-center gap-3.5 rounded-[22px] p-4">
              <img
                src="./icon-192.png"
                alt="小小手账"
                className="h-14 w-14 shrink-0 rounded-[16px] border-[1.8px] border-[#5A4032] bg-[#FFF8EB] object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-black text-[#4B362A]">小小手账</div>
                <div className="mt-0.5 font-journal-num text-[12.5px] font-bold text-[#8A7060]">
                  当前版本 {updateInfo ? formatVersionTag(updateInfo.currentVersion) : APP_VERSION}
                </div>
              </div>
              {updateInfo?.hasUpdate && (
                <span className="shrink-0 rounded-full bg-[#FFA495] px-2.5 py-1 font-journal-num text-[11px] font-black text-[#4B362A]">
                  可更新
                </span>
              )}
            </section>

            <section className="cookie-card-warm overflow-hidden rounded-[22px] divide-y-[1.5px] divide-dashed divide-[#EFE5D7] px-4 text-[13.5px]">
              <div className="flex items-center justify-between py-3.5">
                <span className="font-bold text-[#6B5345]">{t('appName')}</span>
                <span className="font-extrabold text-[#4B362A]">小小手账</span>
              </div>
              <div className="flex items-center justify-between py-3.5">
                <span className="font-bold text-[#6B5345]">{t('appVersion')}</span>
                <span className="font-journal-num font-extrabold text-[#4B362A]">
                  {updateInfo ? formatVersionTag(updateInfo.currentVersion) : APP_VERSION}
                </span>
              </div>
              <div className="flex items-center justify-between py-3.5">
                <span className="font-bold text-[#6B5345]">{t('appId')}</span>
                <span className="font-journal-num text-[12.5px] font-bold text-[#8A7060]">
                  {APP_PACKAGE_ID}
                </span>
              </div>
              <div className="flex items-center justify-between py-3.5">
                <span className="font-bold text-[#6B5345]">{t('appStorage')}</span>
                <span className="font-bold text-[#8A7060]">{t('localFirst')}</span>
              </div>
            </section>

            <section className="cookie-card-warm space-y-2.5 rounded-[22px] p-4">
              {updateInfo?.hasUpdate ? (
                <button
                  type="button"
                  onClick={() => onOpenUpdateModal?.()}
                  className="cookie-btn flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFA495] py-2.5 text-[13.5px] font-extrabold text-[#4B362A]"
                >
                  <Download className="h-4 w-4" />
                  <span>
                    发现新版本 {formatVersionTag(updateInfo.latest.version)} · 立即下载安装
                  </span>
                </button>
              ) : null}

              <button
                type="button"
                disabled={checkingUpdate}
                onClick={async () => {
                  if (!onCheckUpdate) return;
                  try {
                    const res = await onCheckUpdate();
                    if (res && !res.hasUpdate) {
                      showToast(
                        `当前已是最新版本 ${formatVersionTag(res.currentVersion)}`,
                      );
                    }
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : '检查更新失败',
                    );
                  }
                }}
                className="cookie-btn-sm flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFE38D] py-2.5 text-[13.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${checkingUpdate ? 'animate-spin' : ''}`} />
                <span>{checkingUpdate ? '正在检查新版本...' : '检查更新'}</span>
              </button>

              <p className="text-center text-[11.5px] font-medium text-[#8A7060]">
                启动应用时也会自动静默检测新版本，覆盖安装不影响本机手账数据。
              </p>
            </section>
          </div>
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
              {t('confirmLogout')}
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
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleLogoutConfirm}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                {t('confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
