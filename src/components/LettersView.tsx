import {
  Check,
  Edit3,
  Lock,
  MailOpen,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  ANNIVERSARY_COLORS,
  createId,
  getAnniversaryColorPreset,
} from '../storage/db';
import type { AnniversaryColorKey, LoveLetter } from '../types/models';
import { diffDays, getTodayStr } from '../utils/dateUtils';
import { useIsDarkTheme } from '../utils/useIsDarkTheme';
import { AuthorStamp } from './CollabWidgets';
import { CookieColorPicker } from './CookieColorPicker';
import { CookieDatePicker } from './CookieDatePicker';
import {
  CuteTiltCheckIcon,
  ScrapbookCard,
  WASHI_TRIO,
  WashiTape,
  WavyRule,
} from './CuteIcons';
import { ImeSafeTextarea } from './ImeSafeField';

interface LettersViewProps {
  letters: LoveLetter[];
  activeJournalId: string;
  currentUserId?: string;
  partnerNickname?: string;
  editorOpen: boolean;
  onCloseEditor: () => void;
  onOpenNewEditor: () => void;
  onSaveLetter: (letter: LoveLetter) => Promise<void>;
  onDeleteLetter: (letterId: string) => Promise<void>;
}

const SEAL_ICONS = ['💌', '💕', '🌸', '🎂', '🌙', '✨'];

function formatWrittenDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

export function LettersView({
  letters,
  activeJournalId,
  currentUserId = 'local_me',
  partnerNickname,
  editorOpen,
  onCloseEditor,
  onOpenNewEditor,
  onSaveLetter,
  onDeleteLetter,
}: LettersViewProps) {
  const todayStr = getTodayStr();
  const [editingLetter, setEditingLetter] = useState<LoveLetter | null>(null);
  const [readingLetterId, setReadingLetterId] = useState<string | null>(null);
  const [sealedPreview, setSealedPreview] = useState<LoveLetter | null>(null);
  const [pendingDelete, setPendingDelete] = useState<LoveLetter | null>(null);

  // 编辑器表单状态
  const [title, setTitle] = useState('');
  const [toName, setToName] = useState('');
  const [fromName, setFromName] = useState('');
  const [content, setContent] = useState('');
  const [hasUnlockDate, setHasUnlockDate] = useState(false);
  const [unlockDate, setUnlockDate] = useState(todayStr);
  const [envelopeColor, setEnvelopeColor] = useState<AnniversaryColorKey>('peach');
  const [sealIcon, setSealIcon] = useState('💌');
  const [saving, setSaving] = useState(false);
  const [confirmUnsavedLetter, setConfirmUnsavedLetter] = useState(false);

  const isModalVisible = editorOpen || Boolean(editingLetter);
  const readingLetter = readingLetterId
    ? letters.find((l) => l.id === readingLetterId) ?? null
    : null;

  const openEditModal = (letter: LoveLetter) => {
    setReadingLetterId(null);
    setSealedPreview(null);
    setEditingLetter(letter);
    setTitle(letter.title);
    setToName(letter.toName ?? '');
    setFromName(letter.fromName ?? '');
    setContent(letter.content);
    setHasUnlockDate(Boolean(letter.unlockDate));
    setUnlockDate(letter.unlockDate || todayStr);
    setEnvelopeColor(letter.envelopeColor ?? 'peach');
    setSealIcon(letter.sealIcon ?? '💌');
  };

  const closeAllEditor = () => {
    setConfirmUnsavedLetter(false);
    setEditingLetter(null);
    setTitle('');
    setToName('');
    setFromName('');
    setContent('');
    setHasUnlockDate(false);
    setUnlockDate(todayStr);
    setEnvelopeColor('peach');
    setSealIcon('💌');
    onCloseEditor();
  };

  const isLetterFormDirty = editingLetter
    ? title.trim() !== editingLetter.title.trim() ||
      toName.trim() !== (editingLetter.toName ?? '').trim() ||
      fromName.trim() !== (editingLetter.fromName ?? '').trim() ||
      content.trim() !== editingLetter.content.trim() ||
      hasUnlockDate !== Boolean(editingLetter.unlockDate) ||
      (hasUnlockDate && unlockDate !== (editingLetter.unlockDate || todayStr)) ||
      envelopeColor !== (editingLetter.envelopeColor ?? 'peach') ||
      sealIcon !== (editingLetter.sealIcon ?? '💌')
    : Boolean(title.trim() || content.trim() || toName.trim() || fromName.trim());

  const requestCloseLetterEditor = () => {
    if (isLetterFormDirty) {
      setConfirmUnsavedLetter(true);
      return;
    }
    closeAllEditor();
  };

  const saveLetterForm = async (): Promise<boolean> => {
    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    if (!cleanTitle || !cleanContent) return false;
    setSaving(true);
    try {
      const now = Date.now();
      const nextLetter: LoveLetter = editingLetter
        ? {
            ...editingLetter,
            title: cleanTitle,
            toName: toName.trim() || undefined,
            fromName: fromName.trim() || undefined,
            content: cleanContent,
            unlockDate: hasUnlockDate ? unlockDate : undefined,
            envelopeColor,
            sealIcon,
            updatedAt: now,
          }
        : {
            id: createId('ltr'),
            journalId: activeJournalId,
            title: cleanTitle,
            toName: toName.trim() || undefined,
            fromName: fromName.trim() || undefined,
            content: cleanContent,
            unlockDate: hasUnlockDate ? unlockDate : undefined,
            envelopeColor,
            sealIcon,
            isDemo: false,
            createdAt: now,
            updatedAt: now,
          };
      await onSaveLetter(nextLetter);
      closeAllEditor();
      return true;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveLetterForm();
  };

  const handleOpenEnvelope = async (letter: LoveLetter, forceUnlock = false) => {
    const isLocked = Boolean(letter.unlockDate && letter.unlockDate > todayStr);
    if (isLocked && !forceUnlock) {
      setSealedPreview(letter);
      return;
    }
    setSealedPreview(null);
    if (!letter.openedAt) {
      await onSaveLetter({
        ...letter,
        openedAt: Date.now(),
        updatedAt: Date.now(),
      });
    }
    setReadingLetterId(letter.id);
  };

  const isDark = useIsDarkTheme();
  const selectedEnvPreset = getAnniversaryColorPreset(envelopeColor, isDark);

  return (
    <div className="space-y-4">
      {letters.length === 0 ? (
        <ScrapbookCard
          variant="stitch"
          tape="peach"
          tapeSize="md"
          className="mt-4"
          innerClassName="px-6 py-12 text-center"
        >
          <p className="text-[14.5px] font-extrabold text-[#4B362A]">
            信箱还是空的
          </p>
          <button
            type="button"
            onClick={onOpenNewEditor}
            className="cookie-btn mt-4 inline-flex items-center gap-1 rounded-full bg-[#FFA495] px-4 py-1.5 text-[12.5px] font-extrabold text-[#4B362A]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
            <span>写第一封信</span>
          </button>
        </ScrapbookCard>
      ) : (
        <div className="space-y-4">
          {letters.map((letter, idx) => {
            const preset = getAnniversaryColorPreset(letter.envelopeColor ?? 'peach', isDark);
            const isLocked = Boolean(letter.unlockDate && letter.unlockDate > todayStr);
            const waitDays =
              isLocked && letter.unlockDate
                ? Math.max(1, diffDays(todayStr, letter.unlockDate))
                : 0;
            const tapeVariant = WASHI_TRIO[idx % WASHI_TRIO.length];

            return (
              <div key={letter.id} className="relative pt-1">
                <WashiTape
                  variant={tapeVariant}
                  size="sm"
                  position={idx % 2 === 0 ? 'top-right' : 'top-left'}
                />

                <article
                  onClick={() => handleOpenEnvelope(letter)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenEnvelope(letter);
                    }
                  }}
                  style={{
                    backgroundColor: preset.bg,
                    borderColor: preset.border,
                    boxShadow: `0 4px 0 ${preset.shadow}, 0 8px 18px rgba(105,76,52,0.07)`,
                  }}
                  className="group relative cursor-pointer overflow-hidden rounded-[22px] border-[1.8px] transition duration-150 hover:-translate-y-0.5"
                >
                  {/* 信封折痕 V 形折翼 SVG */}
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none block h-[34px] w-full"
                    viewBox="0 0 360 36"
                    preserveAspectRatio="none"
                    fill="none"
                  >
                    <path
                      d="M0 0 L180 31 L360 0"
                      fill="rgba(255,253,249,0.52)"
                      stroke={preset.border}
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>

                  {/* 居中火漆印章圆章 */}
                  <div
                    style={{
                      borderColor: preset.border,
                      backgroundColor: '#FFFDF9',
                    }}
                    className="pointer-events-none absolute left-1/2 top-[15px] flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border-[1.8px] text-[16px] shadow-[0_2px_0_rgba(90,64,50,0.16)] transition-transform group-hover:scale-105"
                  >
                    {letter.sealIcon ?? '💌'}
                  </div>

                  {/* 右上角快捷删除 */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPendingDelete(letter);
                    }}
                    aria-label={`删除信件「${letter.title}」`}
                    className="absolute right-2.5 top-2.5 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#FFFDF9]/85 text-[#9B8577] transition hover:bg-[#FFFDF9] hover:text-[#E26255]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  {/* 信封正面标题与状态 */}
                  <div className="px-4 pb-4 pt-3 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      <h2 className="truncate text-[16px] font-black text-[#4B362A]">
                        {letter.title}
                      </h2>
                      {!isLocked && letter.openedAt && (
                        <CuteTiltCheckIcon className="h-[14px] w-[14px]" />
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold text-[#755B4C]">
                      {letter.toName && <span>To · {letter.toName}</span>}
                      <span className="font-journal-num opacity-80">
                        {formatWrittenDate(letter.createdAt)}
                      </span>
                    </div>

                    <div className="mt-2.5 flex justify-center">
                      {isLocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full border-[1.4px] border-[#DFCAB4] bg-[#FFFDF9]/92 px-3 py-1 text-[11px] font-extrabold text-[#7D5A36]">
                          <Lock className="h-3 w-3 text-[#C87D4B]" />
                          <span className="font-journal-num">
                            {letter.unlockDate?.replace(/-/g, '.')} 拆封 · 还有 {waitDays} 天
                          </span>
                        </span>
                      ) : letter.openedAt ? (
                        <span className="inline-flex items-center gap-1 rounded-full border-[1.3px] border-[#95C99C] bg-[#DFF3E2] px-3 py-0.5 text-[11px] font-extrabold text-[#2F6638]">
                          <MailOpen className="h-3 w-3" />
                          <span>已拆阅{letter.replyNote?.trim() ? ' · 有回信' : ''}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border-[1.4px] border-[#5A4032] bg-[#FFFDF9] px-3.5 py-0.5 text-[11px] font-extrabold text-[#4B362A] shadow-[0_2px_0_#5A4032]">
                          <span>轻点拆开信封</span>
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex justify-center">
                      <AuthorStamp
                        compact
                        createdBy={letter.createdBy}
                        updatedBy={letter.updatedBy}
                        createdAt={letter.createdAt}
                        updatedAt={letter.updatedAt}
                        currentUserId={currentUserId}
                        partnerNickname={partnerNickname}
                      />
                    </div>
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      )}

      {/* 未到拆封日期的定时信提示弹层 */}
      {sealedPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/45 px-6 backdrop-blur-[2px]"
          onClick={() => setSealedPreview(null)}
          role="dialog"
          aria-modal="true"
          aria-label="定时信封尚未到拆封日"
        >
          <div
            className="cookie-card animate-fade-up relative w-full max-w-[330px] rounded-[26px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <WashiTape variant="sky" size="sm" position="top-center" />
            <div className="mx-auto mt-1 flex h-13 w-13 items-center justify-center rounded-full border-[1.8px] border-[#C9AE93] bg-[#FFF4D6] text-[24px]">
              {sealedPreview.sealIcon ?? '💌'}
            </div>
            <h3 className="mt-3 text-[16px] font-black text-[#4B362A]">
              {sealedPreview.title}
            </h3>
            <p className="mt-1.5 text-[12.5px] font-bold text-[#7D6658]">
              约定在{' '}
              <span className="font-journal-num text-[#E26255]">
                {sealedPreview.unlockDate?.replace(/-/g, '.')}
              </span>{' '}
              拆封，还有{' '}
              <span className="font-journal-num text-[#E26255]">
                {sealedPreview.unlockDate
                  ? Math.max(1, diffDays(todayStr, sealedPreview.unlockDate))
                  : 0}
              </span>{' '}
              天～
            </p>

            <div className="mt-5 space-y-2">
              <button
                type="button"
                onClick={() => setSealedPreview(null)}
                className="cookie-btn w-full rounded-full bg-[#FFE38D] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                保留惊喜，再等等
              </button>
              <button
                type="button"
                onClick={() => handleOpenEnvelope(sealedPreview, true)}
                className="w-full cursor-pointer py-1 text-[11.5px] font-bold text-[#9A8170] hover:text-[#4B362A]"
              >
                提前拆开看看
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 拆封阅信信纸弹窗（带手账横线信纸 + 读后回信框） */}
      {readingLetter && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#33241B]/48 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setReadingLetterId(null)}
          role="dialog"
          aria-modal="true"
          aria-label={readingLetter.title}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cookie-card animate-fade-up relative max-h-[88dvh] w-full max-w-[420px] overflow-y-auto rounded-t-[28px] bg-[#FFFDF9] p-5 pb-safe sm:rounded-[28px]"
          >
            <WashiTape variant="peach" size="md" position="top-center" />

            <div className="flex items-center justify-between pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DFCAB4] bg-[#FFF9EC] px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#6B5345]">
                <span>{readingLetter.sealIcon ?? '💌'}</span>
                <span className="font-journal-num">
                  {formatWrittenDate(readingLetter.createdAt)}
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditModal(readingLetter)}
                  aria-label="编辑信件"
                  className="cookie-btn-soft flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF4C9] text-[#4B362A]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setReadingLetterId(null)}
                  aria-label="关闭信纸"
                  className="cookie-btn-soft flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF9EC] text-[#4B362A]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 rounded-[20px] border-[1.6px] border-[#E5D3BE] bg-[#FFFBF2] px-4 py-4">
              {readingLetter.toName && (
                <div className="text-[12.5px] font-extrabold text-[#8A6142]">
                  致 {readingLetter.toName}：
                </div>
              )}

              <h3 className="mt-1.5 text-[18px] font-black text-[#4B362A]">
                {readingLetter.title}
              </h3>

              <div
                className="mt-3 whitespace-pre-wrap text-[14px] leading-[2] text-[#4B362A]"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(transparent, transparent 27px, rgba(208, 186, 162, 0.35) 27px, rgba(208, 186, 162, 0.35) 28px)',
                }}
              >
                {readingLetter.content}
              </div>

              {readingLetter.fromName && (
                <div className="mt-4 text-right text-[12.5px] font-extrabold text-[#8A6142]">
                  —— {readingLetter.fromName}
                </div>
              )}
            </div>

            {/* 读后回信 / 小批注 */}
            <div className="mt-4 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-extrabold text-[#6B5345]">
                  写一句回信
                </span>
                <WavyRule color="#E2CEB7" className="h-[8px] flex-1" />
              </div>
              <ImeSafeTextarea
                rows={2}
                value={readingLetter.replyNote ?? ''}
                onCommit={async (nextReply) => {
                  await onSaveLetter({
                    ...readingLetter,
                    replyNote: nextReply,
                    updatedAt: Date.now(),
                  });
                }}
                placeholder="写点什么吧"
                className="w-full resize-none rounded-[14px] border-[1.5px] border-dashed border-[#DEC9B3] bg-[#FFFDF9] px-3 py-2 text-[13px] font-medium leading-relaxed text-[#4B362A] placeholder-[#B09B8B] outline-none focus:border-solid focus:border-[#B89878]"
              />
            </div>
          </div>
        </div>
      )}

      {/* 写信 / 编辑信件弹窗 */}
      {isModalVisible && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#33241B]/45 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={requestCloseLetterEditor}
          role="dialog"
          aria-modal="true"
          aria-label={editingLetter ? '编辑信件' : '写一封信'}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cookie-card animate-fade-up relative max-h-[88dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[28px] p-5 pb-safe sm:rounded-[28px]"
          >
            <WashiTape variant="butter" size="md" position="top-center" />

            <div className="flex items-center justify-between pb-3 pt-1">
              <h2 className="text-[16px] font-black text-[#4B362A]">
                {editingLetter ? '编辑信件' : '写一封信'}
              </h2>
              <button
                type="button"
                onClick={requestCloseLetterEditor}
                aria-label="关闭"
                className="cookie-btn-soft flex h-8 w-8 items-center justify-center rounded-full bg-[#FFF9EC] text-[#4B362A]"
              >
                <X className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-3.5">
              <input
                type="text"
                required
                maxLength={28}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="信件标题，比如：写给明年今日的我们"
                className="cookie-input w-full rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-bold"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={12}
                  value={toName}
                  onChange={(e) => setToName(e.target.value)}
                  placeholder="收信人"
                  className="cookie-input w-full rounded-[13px] px-3 py-2 text-[12.5px] font-bold"
                />
                <input
                  type="text"
                  maxLength={12}
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  placeholder="落款"
                  className="cookie-input w-full rounded-[13px] px-3 py-2 text-[12.5px] font-bold"
                />
              </div>

              <textarea
                rows={5}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="写点什么吧"
                className="cookie-input w-full resize-none rounded-[14px] px-3.5 py-2.5 text-[13.5px] leading-relaxed"
              />

              {/* 定时拆封日期 */}
              <div className="space-y-2 rounded-[15px] border border-[#E5D3BE] bg-[#FAF4E8]/80 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-extrabold text-[#4B362A]">
                    定时拆封日期
                  </span>
                  <button
                    type="button"
                    onClick={() => setHasUnlockDate((v) => !v)}
                    className={`cookie-btn-soft rounded-full px-3 py-0.5 text-[11px] font-extrabold ${
                      hasUnlockDate
                        ? 'bg-[#FFE38D] text-[#4B362A]'
                        : 'bg-[#FFFDF9] text-[#7D6658]'
                    }`}
                  >
                    {hasUnlockDate ? '✓ 到日子再拆' : '+ 设定拆封日'}
                  </button>
                </div>
                {hasUnlockDate && (
                  <CookieDatePicker
                    value={unlockDate}
                    minDate={todayStr}
                    ariaLabel="选择拆封日期"
                    onChange={setUnlockDate}
                  />
                )}
              </div>

              {/* 火漆印章小图标 */}
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-extrabold text-[#4B362A]">
                  火漆印章
                </span>
                <div className="flex items-center gap-1.5">
                  {SEAL_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setSealIcon(ic)}
                      className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-[1.6px] text-[15px] transition ${
                        sealIcon === ic
                          ? 'border-[#5A4032] bg-[#FFE38D] shadow-[0_2px_0_#5A4032]'
                          : 'border-[#DFCAB4] bg-[#FFFDF9]'
                      }`}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
              </div>

              {/* 信封配色 + 调色仪表盘 */}
              <div className="space-y-1.5">
                <span className="block text-[12px] font-extrabold text-[#4B362A]">
                  信封颜色
                </span>
                <CookieColorPicker
                  value={envelopeColor}
                  resolvedHex={selectedEnvPreset.swatch}
                  swatches={ANNIVERSARY_COLORS.map((c) => ({
                    key: c.key,
                    label: c.label,
                    color: c.swatch,
                  }))}
                  minLightness={66}
                  maxLightness={92}
                  onChange={setEnvelopeColor}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={requestCloseLetterEditor}
                  className="cookie-btn-soft rounded-full bg-[#FFFDF9] px-4 py-2 text-[12.5px] font-extrabold text-[#6B5345]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving || !title.trim() || !content.trim()}
                  className="cookie-btn-sm inline-flex items-center gap-1 rounded-full bg-[#FFA495] px-5 py-2 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-55"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                  <span>{editingLetter ? '保存修改' : '封口投递'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 写信未保存关闭确认弹层 */}
      {confirmUnsavedLetter && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setConfirmUnsavedLetter(false)}
          role="dialog"
          aria-modal="true"
          aria-label="编辑尚未保存"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[310px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[15.5px] font-black text-[#4B362A]">
              信件内容尚未保存
            </h3>
            <p className="mt-1.5 text-[12.5px] font-medium text-[#7D6658]">
              离开前要先保存这封信吗？
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                disabled={saving || !title.trim() || !content.trim()}
                onClick={async () => {
                  const ok = await saveLetterForm();
                  if (!ok) setConfirmUnsavedLetter(false);
                }}
                className="cookie-btn-sm w-full rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-55"
              >
                保存并返回
              </button>
              <button
                type="button"
                onClick={closeAllEditor}
                className="cookie-btn-soft w-full rounded-full bg-[#FDECE8] py-2 text-[12.5px] font-extrabold text-[#B84A3E]"
              >
                不保存直接离开
              </button>
              <button
                type="button"
                onClick={() => setConfirmUnsavedLetter(false)}
                className="w-full cursor-pointer py-1.5 text-[12px] font-bold text-[#8A7060] hover:text-[#4B362A]"
              >
                继续编辑
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 删除信件确认弹窗 */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/45 px-6 backdrop-blur-[2px]"
          onClick={() => setPendingDelete(null)}
          role="dialog"
          aria-modal="true"
          aria-label="确认删除信件"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[320px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-black text-[#4B362A]">
              确定删除这封信吗？
            </h3>
            <p className="mt-1.5 text-[13px] font-medium text-[#7D6658]">
              「{pendingDelete.title}」删除后无法恢复。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                先留着
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingDelete.id;
                  setPendingDelete(null);
                  if (readingLetterId === id) setReadingLetterId(null);
                  await onDeleteLetter(id);
                }}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
