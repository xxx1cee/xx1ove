import {
  Check,
  ChevronRight,
  Download,
  Edit3,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  AnniversaryBadgeIcon,
  CuteMiniHeart,
  CuteWaveUnderline,
  ScrapbookCard,
  WavyRule,
} from '../components/CuteIcons';
import { JournalBookCoverThumb } from '../components/JournalBookCoverThumb';
import { JournalBookModal } from '../components/JournalBookModal';
import {
  exportBackupZip,
  importBackupZip,
  inspectBackupZip,
  type BackupImportMode,
  type BackupInspection,
} from '../storage/backupService';
import { clearDemoData, getJournalCoverPreset, settingsRepo } from '../storage/db';
import { PHOTO_QUALITY_OPTIONS } from '../storage/mediaService';
import type { AppSettings, JournalBook, PhotoQualityMode } from '../types/models';
import { getAnniversaryBannerDisplay } from '../utils/dateUtils';

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface ProfilePageProps {
  settings: AppSettings;
  activeJournal: JournalBook;
  eventsCount: number;
  plansCount: number;
  journalEventCounts: Record<string, number>;
  hasDemoItems: boolean;
  onSwitchJournal: (journalId: string) => Promise<void>;
  onSaveJournalBook: (book: JournalBook, isNew: boolean) => Promise<void>;
  onDeleteJournalBook: (journalId: string) => Promise<void>;
  onOpenBannerManager: () => void;
}

export function ProfilePage({
  settings,
  activeJournal,
  eventsCount,
  plansCount,
  journalEventCounts,
  hasDemoItems,
  onSwitchJournal,
  onSaveJournalBook,
  onDeleteJournalBook,
  onOpenBannerManager,
}: ProfilePageProps) {
  const [statusToast, setStatusToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyText, setBusyText] = useState('');
  const [pendingImport, setPendingImport] = useState<{
    file: File;
    info: BackupInspection;
  } | null>(null);
  const [importMode, setImportMode] = useState<BackupImportMode>('overwrite');
  const [editingModal, setEditingModal] = useState<
    | { mode: 'create' }
    | { mode: 'edit'; book: JournalBook }
    | null
  >(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const currentQuality: PhotoQualityMode = settings.photoQuality ?? 'balanced';

  const featuredItem =
    settings.anniversaries.find((a) => a.id === settings.featuredBannerId) ??
    settings.anniversaries[0];
  const featuredInfo = featuredItem
    ? getAnniversaryBannerDisplay(featuredItem)
    : null;

  const showToast = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast(''), 3200);
  };

  const handleSelectBook = async (book: JournalBook) => {
    if (book.id === activeJournal.id) return;
    await onSwitchJournal(book.id);
    showToast(`已切换到「${book.name}」`);
  };

  const handleExport = async () => {
    setBusy(true);
    setBusyText('正在打包备份...');
    try {
      const res = await exportBackupZip();
      showToast(
        `备份完成：${res.filename}（${formatByteSize(res.sizeBytes)}，${res.mediaCount} 张图，耗时 ${(res.elapsedMs / 1000).toFixed(1)}s）`,
      );
    } catch {
      showToast('导出备份失败，请重试');
    } finally {
      setBusy(false);
      setBusyText('');
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setBusyText('正在读取备份包...');
    try {
      const info = await inspectBackupZip(file);
      setImportMode('overwrite');
      setPendingImport({ file, info });
    } catch (err) {
      showToast(err instanceof Error ? err.message : '读取备份包失败');
    } finally {
      setBusy(false);
      setBusyText('');
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    const { file } = pendingImport;
    const mode = importMode;
    setBusy(true);
    setBusyText(mode === 'overwrite' ? '正在覆盖恢复...' : '正在智能合并...');
    try {
      const res = await importBackupZip(file, mode, (done, total) => {
        if (total > 0) {
          setBusyText(`正在恢复照片 ${done}/${total}...`);
        }
      });
      setPendingImport(null);
      if (res.mode === 'overwrite') {
        showToast(
          `覆盖恢复完成：${res.eventsCount} 篇事件、${res.plansCount} 份计划、${res.notesCount} 条随笔、${res.mediaCount} 张图（${(res.elapsedMs / 1000).toFixed(1)}s）`,
        );
      } else {
        showToast(
          `智能合并完成：现有 ${res.eventsCount} 篇事件、新入库 ${res.mediaCount} 张图，已自动去重 ${res.skippedDuplicates} 条记录与 ${res.skippedMediaCount} 张图`,
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入失败');
    } finally {
      setBusy(false);
      setBusyText('');
    }
  };

  const handleChangePhotoQuality = async (mode: PhotoQualityMode) => {
    if (mode === currentQuality) return;
    await settingsRepo.save({ photoQuality: mode });
    const picked = PHOTO_QUALITY_OPTIONS.find((o) => o.mode === mode);
    showToast(`照片清晰度已切换为「${picked?.label ?? mode}」（对之后上传的新照片生效）`);
  };

  const handleClearDemo = async () => {
    setBusy(true);
    try {
      const res = await clearDemoData();
      showToast(`已清空 ${res.removedEvents} 篇示例手账和 ${res.removedPlans} 份示例计划`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh pb-28">
      <header className="px-4 pb-3 pt-safe">
        <h1 className="text-[19px] font-black tracking-tight text-[#4B362A]">
          我的
        </h1>
        <CuteWaveUnderline color="#FF9A8B" className="mt-0.5 h-[6px] w-10" />
      </header>

      <div className="space-y-5 px-4 pt-1">
        {statusToast && (
          <div className="animate-fade-up rounded-2xl border-[1.7px] border-[#DFBE68] bg-[#FFF4C9] px-4 py-2.5 text-[12.5px] font-extrabold text-[#5D431E] shadow-[0_3px_0_#E6CE82]">
            {statusToast}
          </div>
        )}

        {/* 1. 我的手账本：当前本子概览 + 多手账本切换、编辑名称/图标与新建 */}
        <ScrapbookCard
          variant="stitch"
          tape="peach"
          tapeSize="sm"
          tapePosition="top-right"
          innerClassName="p-4"
        >
          {/* 当前正在使用的手账本 */}
          <div className="flex items-center gap-3">
            <JournalBookCoverThumb
              book={activeJournal}
              sizeClass="h-13 w-13"
              iconSize={28}
              roundedClass="rounded-[18px]"
              className="shadow-[0_3px_0_rgba(90,64,50,0.2)]"
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-[16.5px] font-black text-[#4B362A]">
                  {activeJournal.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingModal({ mode: 'edit', book: activeJournal })}
                  aria-label="编辑当前手账本名称与图标"
                  className="flex h-6.5 w-6.5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#DFCAB4] bg-[#FFF9EC] text-[#7A6152] transition hover:border-[#5A4032] hover:text-[#4B362A]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] font-bold text-[#7D6658]">
                {featuredInfo ? (
                  <>
                    <AnniversaryBadgeIcon icon={featuredItem?.icon} size={15} />
                    <span className="truncate">{featuredInfo.fullText}</span>
                  </>
                ) : (
                  '点击下方设置纪念日'
                )}
              </p>
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-3 gap-2">
            <div className="rounded-[15px] border-[1.5px] border-[#DFCAB4] bg-[#FFF9EC] py-2.5 text-center shadow-[0_2px_0_#EDE0D0]">
              <div className="font-journal-num text-[18px] font-black text-[#4B362A]">
                {eventsCount}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-[#8A7060]">篇手账</div>
            </div>
            <div className="rounded-[15px] border-[1.5px] border-[#E8CE96] bg-[#FFF4D6] py-2.5 text-center shadow-[0_2px_0_#EFE0B8]">
              <div className="font-journal-num text-[18px] font-black text-[#4B362A]">
                {plansCount}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-[#8A6142]">份计划</div>
            </div>
            <div className="rounded-[15px] border-[1.5px] border-[#F0C1B8] bg-[#FDECE8] py-2.5 text-center shadow-[0_2px_0_#F5D5CE]">
              <div className="font-journal-num text-[18px] font-black text-[#E26255]">
                {settings.anniversaries.length}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-[#A5584E]">个纪念日</div>
            </div>
          </div>

          {/* 书架分隔线 + 多手账本切换与新建 */}
          <div className="mb-2.5 mt-4 flex items-center gap-2">
            <span className="text-[12px] font-extrabold text-[#6B5345]">
              切换手账本（{settings.journals.length}）
            </span>
            <WavyRule color="#E4D2BE" className="h-[8px] flex-1" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {settings.journals.map((book) => {
              const isActive = book.id === activeJournal.id;
              const cover = getJournalCoverPreset(book.coverColor);
              const count = journalEventCounts[book.id] ?? 0;

              return (
                <div
                  key={book.id}
                  onClick={() => handleSelectBook(book)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectBook(book);
                    }
                  }}
                  style={{
                    backgroundColor: isActive ? cover.softBg : '#FFFDF9',
                    borderColor: isActive ? '#5A4032' : '#DFCAB4',
                    boxShadow: isActive ? '0 3px 0 #5A4032' : '0 2px 0 #EDE0D0',
                  }}
                  className="relative flex cursor-pointer items-center gap-2.5 rounded-[16px] border-[1.7px] p-2.5 transition active:translate-y-0.5"
                >
                  <JournalBookCoverThumb
                    book={book}
                    sizeClass="h-10 w-10"
                    iconSize={22}
                    roundedClass="rounded-[13px]"
                  />

                  <div className="min-w-0 flex-1 pr-6">
                    <div className="truncate text-[12.5px] font-extrabold text-[#4B362A]">
                      {book.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10.5px] font-bold text-[#8A7060]">
                      <span className="font-journal-num">{count} 篇</span>
                      {isActive && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FFA495] px-1.5 py-0.2 text-[9px] font-black text-[#4B362A]">
                          <Check className="h-2.5 w-2.5" strokeWidth={3} />
                          当前
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 单本手账编辑按钮（改名、换图标、改配色、删除） */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingModal({ mode: 'edit', book });
                    }}
                    aria-label={`编辑「${book.name}」`}
                    className="absolute right-1.5 top-1.5 flex h-5.5 w-5.5 items-center justify-center rounded-full bg-[#FFFDF9]/92 text-[#8A7060] hover:bg-[#FFE38D] hover:text-[#4B362A]"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}

            {/* 添加新手账本按钮 */}
            <button
              type="button"
              onClick={() => setEditingModal({ mode: 'create' })}
              className="flex min-h-[62px] cursor-pointer items-center justify-center gap-1.5 rounded-[16px] border-[1.7px] border-dashed border-[#CDB7A0] bg-[#FAF4E8]/80 px-3 py-2.5 text-[12.5px] font-extrabold text-[#6B5345] transition hover:border-[#5A4032] hover:bg-[#FFF9EC]"
            >
              <Plus className="h-4 w-4 text-[#E26255]" strokeWidth={2.6} />
              <span>添加手账本</span>
            </button>
          </div>
        </ScrapbookCard>

        {/* 2. 个性与外观设置 */}
        <section className="cookie-card-warm overflow-hidden rounded-[22px]">
          <div className="border-b-[1.5px] border-dashed border-[#E6D6C2] bg-[#FFF9EC] px-4 py-2.5">
            <h2 className="text-[13.5px] font-extrabold text-[#4B362A]">
              个性与外观设置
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
              onClick={() => showToast('主题配色扩展入口已预留，后续一起添加更多配色')}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#FFF9EC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] border-[1.6px] border-[#EB9789] bg-[#FFB3A6]">
                  <Palette className="h-4 w-4 text-[#4B362A]" />
                </span>
                <div>
                  <div className="text-[13.5px] font-extrabold text-[#4B362A]">
                    主题配色与手账风格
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
              onClick={() => showToast('字体与贴纸自定义入口已预留')}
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
                    手写圆体 / 贴纸花色
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-[#DFCAB4] bg-[#FFF7D6] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#6B5345]">
                待扩展
              </span>
            </button>

            <button
              type="button"
              onClick={() => showToast('隐私密码锁入口已预留，打包 APK 前一起完善')}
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
                    保护私密手账内容
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-[#DFCAB4] bg-[#FFF7D6] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#6B5345]">
                待扩展
              </span>
            </button>
          </div>
        </section>

        {/* 3. 照片保存画质设置 */}
        <section className="cookie-card-warm space-y-2.5 rounded-[22px] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4.5 w-4.5 text-[#5A4032]" />
              <h2 className="text-[13.5px] font-extrabold text-[#4B362A]">
                照片保存清晰度
              </h2>
            </div>
            <span className="rounded-full border border-[#DFCAB4] bg-[#FFF9EC] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#7D6658]">
              导入导出 0 二次压缩
            </span>
          </div>

          <div className="space-y-2">
            {PHOTO_QUALITY_OPTIONS.map((opt) => {
              const active = currentQuality === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => handleChangePhotoQuality(opt.mode)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-[15px] border-[1.6px] px-3 py-2.5 text-left transition ${
                    active
                      ? 'border-[#5A4032] bg-[#FFF4CC] shadow-[0_2.5px_0_#5A4032]'
                      : 'border-[#E5D3BE] bg-[#FFFDF9] hover:bg-[#FFF9EC]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-extrabold text-[#4B362A]">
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
        </section>

        {/* 4. 纯本地存储与 ZIP 整包备份 */}
        <section className="cookie-card-warm space-y-3 rounded-[22px] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4.5 w-4.5 text-[#5A4032]" />
              <h2 className="text-[13.5px] font-extrabold text-[#4B362A]">
                本地数据与 ZIP 备份
              </h2>
            </div>
            {busyText && (
              <span className="text-[11px] font-extrabold text-[#D96857]">
                {busyText}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleExport}
              className="cookie-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-[15px] bg-[#FFE38D] py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
            >
              <Download className="h-4 w-4" strokeWidth={2.4} />
              <span>导出 ZIP 备份</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => importInputRef.current?.click()}
              className="cookie-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-[15px] bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-60"
            >
              <Upload className="h-4 w-4" strokeWidth={2.4} />
              <span>导入 ZIP 恢复</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(e) => handleImportFile(e.target.files?.[0])}
            />
          </div>

          {hasDemoItems && (
            <button
              type="button"
              disabled={busy}
              onClick={handleClearDemo}
              className="cookie-btn-soft mt-1 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[15px] bg-[#FDECE8] py-2 text-[12.5px] font-extrabold text-[#B74A3E]"
            >
              <Trash2 className="h-4 w-4" />
              <span>清空内置示例数据</span>
            </button>
          )}
        </section>
      </div>

      {/* 导入 ZIP 预览与覆盖/合并选择弹窗 */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#33241B]/48 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => {
            if (!busy) setPendingImport(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="选择 ZIP 导入方式"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cookie-card animate-fade-up w-full max-w-[410px] rounded-t-[28px] p-5 pb-safe sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16.5px] font-black text-[#4B362A]">
                导入手账备份包
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingImport(null)}
                aria-label="关闭"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF1E4] text-[#4B362A] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 rounded-[16px] border-[1.5px] border-dashed border-[#DFCAB4] bg-[#FFF9EC] px-3.5 py-2.5 text-[12px] text-[#6B5345]">
              <div className="flex items-center justify-between font-bold">
                <span className="truncate">{pendingImport.file.name}</span>
                <span className="shrink-0 font-journal-num text-[#B07A3B]">
                  {formatByteSize(pendingImport.info.fileSizeBytes)}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5 font-journal-num text-[11px] font-extrabold text-[#4B362A]">
                <span className="rounded-full bg-[#FFFDF9] px-2 py-0.5">
                  {pendingImport.info.journalsCount} 本手账
                </span>
                <span className="rounded-full bg-[#FFFDF9] px-2 py-0.5">
                  {pendingImport.info.eventsCount} 篇事件
                </span>
                <span className="rounded-full bg-[#FFFDF9] px-2 py-0.5">
                  {pendingImport.info.plansCount} 份计划
                </span>
                <span className="rounded-full bg-[#FFFDF9] px-2 py-0.5">
                  {pendingImport.info.notesCount} 条随笔
                </span>
                <span className="rounded-full bg-[#FFFDF9] px-2 py-0.5">
                  {pendingImport.info.lettersCount} 封信
                </span>
                <span className="rounded-full bg-[#FFE89E] px-2 py-0.5">
                  {pendingImport.info.mediaCount} 张照片
                </span>
              </div>
            </div>

            <div className="mt-3.5 space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setImportMode('overwrite')}
                className={`flex w-full cursor-pointer items-start gap-2.5 rounded-[16px] border-[1.7px] p-3 text-left transition ${
                  importMode === 'overwrite'
                    ? 'border-[#5A4032] bg-[#FFE89E]/75 shadow-[0_3px_0_#5A4032]'
                    : 'border-[#E5D3BE] bg-[#FFFDF9]'
                }`}
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4B362A]">
                  <RefreshCw className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13.5px] font-black text-[#4B362A]">
                      覆盖当前数据
                    </span>
                    <span className="rounded-full bg-[#FFA495] px-2 py-0.2 text-[10px] font-extrabold text-[#4B362A]">
                      推荐
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#70584A]">
                    用这份 ZIP 完整替换本机现有手账与照片，最适合换机或整机还原，不带回已删旧记录。
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => setImportMode('merge')}
                className={`flex w-full cursor-pointer items-start gap-2.5 rounded-[16px] border-[1.7px] p-3 text-left transition ${
                  importMode === 'merge'
                    ? 'border-[#5A4032] bg-[#DFF3E2] shadow-[0_3px_0_#5A4032]'
                    : 'border-[#E5D3BE] bg-[#FFFDF9]'
                }`}
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFFDF9] text-[#2F6638]">
                  <Layers className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-black text-[#4B362A]">
                    智能合并（去重追加）
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#70584A]">
                    保留本机已有内容，把备份包里新增的事件、随笔与照片合进来；完全一样的自动去重只留一份。
                  </p>
                </div>
              </button>
            </div>

            {busy && busyText && (
              <div className="mt-3 text-center text-[12px] font-extrabold text-[#D96857]">
                {busyText}
              </div>
            )}

            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingImport(null)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2.5 text-[13px] font-extrabold text-[#6B5345] disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmImport}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-60"
              >
                {busy
                  ? '正在导入...'
                  : importMode === 'overwrite'
                    ? '确认覆盖恢复'
                    : '确认智能合并'}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingModal && (
        <JournalBookModal
          initialBook={editingModal.mode === 'edit' ? editingModal.book : undefined}
          canDelete={settings.journals.length > 1}
          onClose={() => setEditingModal(null)}
          onSave={async (book, isNew) => {
            await onSaveJournalBook(book, isNew);
            showToast(isNew ? `已新建并切换到「${book.name}」` : `已更新「${book.name}」`);
          }}
          onDelete={async (bookId) => {
            await onDeleteJournalBook(bookId);
            showToast('已删除该手账本');
          }}
        />
      )}
    </div>
  );
}
