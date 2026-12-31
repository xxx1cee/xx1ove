import { Camera, Check, Edit3, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ANNIVERSARY_COLORS,
  cleanupOrphanMedia,
  createId,
  getAnniversaryColorPreset,
} from '../storage/db';
import { saveImageBlob } from '../storage/mediaService';
import type { AnniversaryColorKey, QuickNote } from '../types/models';
import { getTodayStr } from '../utils/dateUtils';
import { useIsDarkTheme } from '../utils/useIsDarkTheme';
import { AuthorStamp, InteractionPanel } from './CollabWidgets';
import { CookieColorPicker } from './CookieColorPicker';
import { CookieDatePicker } from './CookieDatePicker';
import { ScrapbookCard, WASHI_TRIO, WashiTape } from './CuteIcons';
import { EventMediaImage } from './EventMediaImage';
import { PhotoLightbox } from './PhotoLightbox';

interface NotesStreamViewProps {
  notes: QuickNote[];
  activeJournalId: string;
  currentUserId: string;
  partnerNickname?: string;
  focusNoteId?: string | null;
  onConsumeFocusNoteId?: () => void;
  composerOpen: boolean;
  onToggleComposer: (open: boolean) => void;
  onSaveNote: (note: QuickNote) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onToggleNoteLike: (note: QuickNote) => Promise<void>;
  onAddNoteComment: (note: QuickNote, text: string) => Promise<void>;
  onDeleteNoteComment: (note: QuickNote, commentId: string) => Promise<void>;
}

const MOOD_EMOJIS = ['🧋', '🌸', '☕', '🍰', '🌙', '💕', '🐾', '✨'];

function formatNoteTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}.${dd} ${hh}:${mi}`;
}

function getNoteYearMonth(ts: number): { year: string; monthKey: string; month: number } {
  const d = new Date(ts);
  const year = String(d.getFullYear());
  const month = d.getMonth() + 1;
  return {
    year,
    month,
    monthKey: `${year}-${String(month).padStart(2, '0')}`,
  };
}

function timestampToDateStr(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function applyDateStrToTimestamp(dateStr: string, originalTs: number): number {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return originalTs;
  const orig = new Date(originalTs);
  const next = new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    orig.getHours(),
    orig.getMinutes(),
    orig.getSeconds(),
  );
  return Number.isNaN(next.getTime()) ? originalTs : next.getTime();
}

export function NotesStreamView({
  notes,
  activeJournalId,
  currentUserId,
  partnerNickname,
  focusNoteId,
  onConsumeFocusNoteId,
  composerOpen,
  onToggleComposer,
  onSaveNote,
  onDeleteNote,
  onToggleNoteLike,
  onAddNoteComment,
  onDeleteNoteComment,
}: NotesStreamViewProps) {
  const noteCardRefs = useRef<Record<string, HTMLElement | null>>({});
  const [highlightedNoteId, setHighlightedNoteId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');

  useEffect(() => {
    if (!focusNoteId) return;
    setSelectedYear('all');
    setSelectedMonth('all');
    setHighlightedNoteId(focusNoteId);
    const t1 = window.setTimeout(() => {
      noteCardRefs.current[focusNoteId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 100);
    const t2 = window.setTimeout(() => setHighlightedNoteId(null), 2600);
    onConsumeFocusNoteId?.();
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusNoteId, onConsumeFocusNoteId]);
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('🧋');
  const [paperColor, setPaperColor] = useState<AnniversaryColorKey>('butter');
  const [photoMediaId, setPhotoMediaId] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lightboxMediaId, setLightboxMediaId] = useState<string | null>(null);
  const [lightboxCaption, setLightboxCaption] = useState<string>('');
  const [pendingDeleteNote, setPendingDeleteNote] = useState<QuickNote | null>(null);

  // 编辑已有随笔弹层状态
  const [editingNote, setEditingNote] = useState<QuickNote | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editMood, setEditMood] = useState('🧋');
  const [editPaperColor, setEditPaperColor] = useState<AnniversaryColorKey>('butter');
  const [editDateStr, setEditDateStr] = useState(getTodayStr());
  const [editPhotoMediaId, setEditPhotoMediaId] = useState<string | undefined>(undefined);
  const [editUploading, setEditUploading] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [confirmRemoveEditPhoto, setConfirmRemoveEditPhoto] = useState(false);
  const [confirmUnsavedEditNote, setConfirmUnsavedEditNote] = useState(false);

  const isDark = useIsDarkTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);
  const selectedPreset = getAnniversaryColorPreset(paperColor, isDark);
  const editSelectedPreset = getAnniversaryColorPreset(editPaperColor, isDark);

  // 与事件页、照片墙完全一致的「年份 → 月份」时间筛选结构
  const yearGroups = useMemo(() => {
    const yMap = new Map<
      string,
      {
        year: string;
        totalCount: number;
        monthsMap: Map<string, { monthKey: string; month: number; count: number }>;
      }
    >();

    for (const n of notes) {
      const { year, month, monthKey } = getNoteYearMonth(n.createdAt);
      let yg = yMap.get(year);
      if (!yg) {
        yg = { year, totalCount: 0, monthsMap: new Map() };
        yMap.set(year, yg);
      }
      yg.totalCount += 1;
      let mg = yg.monthsMap.get(monthKey);
      if (!mg) {
        mg = { monthKey, month, count: 0 };
        yg.monthsMap.set(monthKey, mg);
      }
      mg.count += 1;
    }

    return Array.from(yMap.values())
      .sort((a, b) => b.year.localeCompare(a.year))
      .map((yg) => ({
        year: yg.year,
        totalCount: yg.totalCount,
        months: Array.from(yg.monthsMap.values()).sort((a, b) =>
          b.monthKey.localeCompare(a.monthKey),
        ),
      }));
  }, [notes]);

  const activeYearGroup = useMemo(
    () => yearGroups.find((y) => y.year === selectedYear),
    [yearGroups, selectedYear],
  );

  useEffect(() => {
    if (selectedYear !== 'all' && !yearGroups.some((y) => y.year === selectedYear)) {
      setSelectedYear('all');
      setSelectedMonth('all');
    }
  }, [yearGroups, selectedYear]);

  const visibleNotes = useMemo(() => {
    return notes.filter((n) => {
      const { year, monthKey } = getNoteYearMonth(n.createdAt);
      if (selectedYear !== 'all' && year !== selectedYear) return false;
      if (selectedMonth !== 'all' && monthKey !== selectedMonth) return false;
      return true;
    });
  }, [notes, selectedYear, selectedMonth]);

  const handleUploadPhoto = async (file: File | undefined) => {
    if (!file || (file.type && !file.type.startsWith('image/'))) return;
    setUploading(true);
    try {
      const asset = await saveImageBlob(file);
      setPhotoMediaId(asset.id);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openEditNoteModal = (note: QuickNote) => {
    setEditingNote(note);
    setEditContent(note.content);
    setEditMood(note.mood ?? '🧋');
    setEditPaperColor(note.paperColor ?? 'butter');
    setEditDateStr(timestampToDateStr(note.createdAt));
    setEditPhotoMediaId(note.photoMediaId);
    setConfirmRemoveEditPhoto(false);
    setConfirmUnsavedEditNote(false);
  };

  const isEditNoteDirty = Boolean(
    editingNote &&
      (editContent.trim() !== editingNote.content.trim() ||
        editMood !== (editingNote.mood ?? '🧋') ||
        editPaperColor !== (editingNote.paperColor ?? 'butter') ||
        editDateStr !== timestampToDateStr(editingNote.createdAt) ||
        editPhotoMediaId !== editingNote.photoMediaId),
  );

  const requestCloseEditNote = () => {
    if (isEditNoteDirty) {
      setConfirmUnsavedEditNote(true);
      return;
    }
    setEditingNote(null);
  };

  const saveEditNoteChanges = async () => {
    if (!editingNote) return false;
    const clean = editContent.trim();
    if (!clean && !editPhotoMediaId) return false;
    setEditSaving(true);
    const oldPhotoId = editingNote.photoMediaId;
    try {
      await onSaveNote({
        ...editingNote,
        content: clean,
        mood: editMood,
        paperColor: editPaperColor,
        photoMediaId: editPhotoMediaId,
        createdAt: applyDateStrToTimestamp(editDateStr, editingNote.createdAt),
        updatedAt: Date.now(),
      });
      if (oldPhotoId && oldPhotoId !== editPhotoMediaId) {
        await cleanupOrphanMedia([oldPhotoId]);
      }
      setConfirmUnsavedEditNote(false);
      setEditingNote(null);
      return true;
    } finally {
      setEditSaving(false);
    }
  };

  const handleUploadEditPhoto = async (file: File | undefined) => {
    if (!file || (file.type && !file.type.startsWith('image/'))) return;
    setEditUploading(true);
    try {
      const asset = await saveImageBlob(file);
      setEditPhotoMediaId(asset.id);
    } finally {
      setEditUploading(false);
      if (editFileInputRef.current) editFileInputRef.current.value = '';
    }
  };

  const handleSaveEditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveEditNoteChanges();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = content.trim();
    if (!clean && !photoMediaId) return;
    setSaving(true);
    try {
      const now = Date.now();
      await onSaveNote({
        id: createId('note'),
        journalId: activeJournalId,
        content: clean,
        mood,
        paperColor,
        photoMediaId,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      });
      setContent('');
      setPhotoMediaId(undefined);
      onToggleComposer(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3.5 px-4 pt-1">
      {/* 与事件页、照片墙一致的时间筛选条（全部 / 年份 + 展开月份） */}
      {yearGroups.length > 0 && (
        <div>
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setSelectedYear('all');
                setSelectedMonth('all');
              }}
              className={`cookie-btn-sm flex shrink-0 flex-col items-center justify-center rounded-[15px] px-3.5 py-1.5 leading-none ${
                selectedYear === 'all'
                  ? 'bg-[#FFA495] text-[#4B362A]'
                  : 'bg-[#FFFDF9] text-[#5B4539]'
              }`}
            >
              <span className="text-[12px] font-extrabold">全部</span>
              <span
                className={`mt-1 font-journal-num text-[9.5px] font-black ${
                  selectedYear === 'all' ? 'text-[#FFF9EC]' : 'text-[#DF7A6F]'
                }`}
              >
                {notes.length} 张
              </span>
            </button>

            {yearGroups.map((yg) => {
              const isSelected = selectedYear === yg.year;
              return (
                <button
                  key={yg.year}
                  type="button"
                  onClick={() => {
                    setSelectedYear(yg.year);
                    setSelectedMonth('all');
                  }}
                  className={`cookie-btn-sm flex shrink-0 flex-col items-center justify-center rounded-[15px] px-3.5 py-1.5 leading-none ${
                    isSelected
                      ? 'bg-[#FFA495] text-[#4B362A]'
                      : 'bg-[#FFFDF9] text-[#5B4539]'
                  }`}
                >
                  <span className="font-journal-num text-[12px] font-extrabold">
                    {yg.year}年
                  </span>
                  <span
                    className={`mt-1 font-journal-num text-[9.5px] font-black ${
                      isSelected ? 'text-[#FFF9EC]' : 'text-[#C88450]'
                    }`}
                  >
                    {yg.totalCount} 张
                  </span>
                </button>
              );
            })}
          </div>

          {activeYearGroup && (
            <div className="no-scrollbar animate-fade-up mt-1.5 flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedMonth('all')}
                className={`cookie-btn-soft shrink-0 rounded-full px-3 py-1 text-[11.5px] font-extrabold ${
                  selectedMonth === 'all'
                    ? 'bg-[#FFE38D] text-[#4B362A]'
                    : 'bg-[#FFFDF9] text-[#7D6658]'
                }`}
              >
                全年
              </button>
              {activeYearGroup.months.map((mg) => (
                <button
                  key={mg.monthKey}
                  type="button"
                  onClick={() => setSelectedMonth(mg.monthKey)}
                  className={`cookie-btn-soft inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11.5px] font-extrabold ${
                    selectedMonth === mg.monthKey
                      ? 'bg-[#FFE38D] text-[#4B362A]'
                      : 'bg-[#FFFDF9] text-[#7D6658]'
                  }`}
                >
                  <span>{mg.month}月</span>
                  <span className="font-journal-num text-[10px] text-[#D96857]">
                    {mg.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 顶部小计 + 快捷记一条 */}
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-1.5 text-[12.5px] font-extrabold text-[#6E5647]">
          <span>共</span>
          <span className="journal-tilt-num-butter text-[22px]">
            {visibleNotes.length}
          </span>
          <span>张随笔便利贴</span>
        </div>

        <button
          type="button"
          onClick={() => onToggleComposer(!composerOpen)}
          className="cookie-btn-sm inline-flex items-center gap-1 rounded-full bg-[#FFE38D] px-3 py-1 text-[11.5px] font-extrabold text-[#4B362A]"
        >
          {composerOpen ? (
            <X className="h-3.5 w-3.5" strokeWidth={2.6} />
          ) : (
            <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
          )}
          <span>{composerOpen ? '收起' : '贴一张'}</span>
        </button>
      </div>

      {/* 随笔快捷输入便利贴卡 */}
      {composerOpen && (
        <ScrapbookCard
          variant="stitch"
          tape="butter"
          tapeSize="sm"
          tapePosition="top-right"
          className="animate-fade-up"
          innerClassName="p-4"
        >
          <form onSubmit={handleSubmit} className="space-y-3">
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="写点什么吧"
              style={{ backgroundColor: selectedPreset.bg }}
              className="w-full resize-none rounded-[15px] border-[1.6px] border-[#DFCAB4] px-3.5 py-2.5 text-[13.5px] font-medium leading-relaxed text-[#4B362A] placeholder-[#9B8575] outline-none focus:border-[#5A4032]"
            />

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {MOOD_EMOJIS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setMood(ic)}
                  className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.5px] text-[15px] transition ${
                    mood === ic
                      ? 'border-[#5A4032] bg-[#FFE38D] shadow-[0_2px_0_#5A4032]'
                      : 'border-[#E5D3BE] bg-[#FFFDF9]'
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>

            <CookieColorPicker
              compact
              value={paperColor}
              resolvedHex={selectedPreset.swatch}
              swatches={ANNIVERSARY_COLORS.map((c) => ({
                key: c.key,
                label: c.label,
                color: c.swatch,
              }))}
              minLightness={66}
              maxLightness={92}
              onChange={setPaperColor}
            />

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadPhoto(e.target.files?.[0])}
                />
                {photoMediaId ? (
                  <div className="flex items-center gap-2">
                    <div className="relative h-11 w-11 overflow-hidden rounded-[12px] border-[1.6px] border-[#C9AE93] bg-[#FFFDF9] p-0.5">
                      <div className="h-full w-full overflow-hidden rounded-[8px]">
                        <EventMediaImage
                          mediaId={photoMediaId}
                          variant="thumb"
                          alt="随笔附图"
                          compactFallback
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-extrabold text-[#6B5345]"
                    >
                      <RefreshCw className={`h-3 w-3 ${uploading ? 'animate-spin' : ''}`} />
                      <span>换图</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoMediaId(undefined)}
                      aria-label="移除附图"
                      className="cookie-btn-soft inline-flex items-center gap-0.5 rounded-full bg-[#FDECE8] px-2.5 py-1 text-[11px] font-extrabold text-[#C84A3E]"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>删图</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FFFDF9] px-3 py-1.5 text-[11.5px] font-extrabold text-[#6B5345]"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#E26255]" />
                    <span>{uploading ? '保存中...' : '配张图'}</span>
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={saving || uploading || (!content.trim() && !photoMediaId)}
                className="cookie-btn-sm inline-flex items-center gap-1 rounded-full bg-[#FFA495] px-4 py-1.5 text-[12.5px] font-extrabold text-[#4B362A] disabled:opacity-55"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                <span>贴到墙上</span>
              </button>
            </div>
          </form>
        </ScrapbookCard>
      )}

      {/* 随笔便利贴列表 */}
      {visibleNotes.length === 0 ? (
        <ScrapbookCard
          variant="scallop"
          tape="peach"
          tapeSize="md"
          className="mt-4"
          innerClassName="px-6 py-12 text-center"
        >
          <p className="text-[14.5px] font-extrabold text-[#4B362A]">
            还没有随笔便利贴
          </p>
          <button
            type="button"
            onClick={() => onToggleComposer(true)}
            className="cookie-btn mt-4 inline-flex items-center gap-1 rounded-full bg-[#FFE38D] px-4 py-1.5 text-[12.5px] font-extrabold text-[#4B362A]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
            <span>记下此刻碎碎念</span>
          </button>
        </ScrapbookCard>
      ) : (
        <div className="space-y-4">
          {visibleNotes.map((note, idx) => {
            const preset = getAnniversaryColorPreset(note.paperColor ?? 'butter', isDark);
            const tapeVariant = WASHI_TRIO[idx % WASHI_TRIO.length];

            return (
              <div key={note.id} className="relative pt-1">
                <WashiTape
                  variant={tapeVariant}
                  size="sm"
                  position={idx % 2 === 0 ? 'top-left' : 'top-right'}
                />
                <article
                  ref={(el) => {
                    noteCardRefs.current[note.id] = el;
                  }}
                  style={{
                    backgroundColor: preset.bg,
                    borderColor:
                      highlightedNoteId === note.id ? '#E26255' : preset.border,
                    boxShadow:
                      highlightedNoteId === note.id
                        ? '0 0 0 3px rgba(255, 164, 149, 0.45), 0 4px 16px rgba(105,76,52,0.12)'
                        : `0 3.5px 0 ${preset.shadow}, 0 8px 16px rgba(105,76,52,0.06)`,
                  }}
                  className="rounded-[20px] border-[1.7px] px-4 pb-3.5 pt-4 transition-shadow"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5">
                      {note.mood && <span className="text-[15px]">{note.mood}</span>}
                      <span
                        style={{ color: preset.text }}
                        className="font-journal-num text-[11px] font-extrabold opacity-85"
                      >
                        {formatNoteTime(note.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditNoteModal(note)}
                        aria-label="编辑这条随笔"
                        className="flex h-6.5 w-6.5 cursor-pointer items-center justify-center rounded-full bg-[#FFFDF9]/80 text-[#7A6152] transition hover:bg-[#FFE38D] hover:text-[#4B362A]"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteNote(note)}
                        aria-label="删除这条随笔"
                        className="flex h-6.5 w-6.5 cursor-pointer items-center justify-center rounded-full bg-[#FFFDF9]/80 text-[#8F7668] transition hover:bg-[#FDECE8] hover:text-[#E26255]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {note.photoMediaId && (
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxCaption(note.content);
                        setLightboxMediaId(note.photoMediaId!);
                      }}
                      className="mb-2.5 block w-full cursor-pointer overflow-hidden rounded-[15px] border-[1.6px] border-[#FFFDF9] bg-[#FFFDF9] p-1 shadow-[0_2px_6px_rgba(90,64,50,0.12)]"
                    >
                      <div className="w-full overflow-hidden rounded-[11px] bg-[#F5EBDC]">
                        <EventMediaImage
                          mediaId={note.photoMediaId}
                          variant="full"
                          alt="随笔配图"
                          compactFallback
                          naturalAspect
                        />
                      </div>
                    </button>
                  )}

                  {note.content && (
                    <p className="whitespace-pre-wrap text-[13.5px] font-medium leading-relaxed text-[#4B362A]">
                      {note.content}
                    </p>
                  )}

                  {/* 创建/编辑作者小记录 + 点赞评论 */}
                  <div className="mt-3 space-y-2 border-t border-dashed border-[#DFCAB4]/75 pt-2.5">
                    <AuthorStamp
                      compact
                      createdBy={note.createdBy}
                      updatedBy={note.updatedBy}
                      createdAt={note.createdAt}
                      updatedAt={note.updatedAt}
                      currentUserId={currentUserId}
                      partnerNickname={partnerNickname}
                    />
                    <InteractionPanel
                      compact
                      likes={note.likes}
                      comments={note.comments}
                      currentUserId={currentUserId}
                      partnerNickname={partnerNickname}
                      onToggleLike={() => onToggleNoteLike(note)}
                      onAddComment={(text) => onAddNoteComment(note, text)}
                      onDeleteComment={(cid) => onDeleteNoteComment(note, cid)}
                    />
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      )}

      {/* 编辑已有随笔弹层（可修改文字、日期、心情、颜色、换图或单独删图） */}
      {editingNote && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#33241B]/48 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={requestCloseEditNote}
          role="dialog"
          aria-modal="true"
          aria-label="编辑随笔便利贴"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cookie-card animate-fade-up max-h-[88dvh] w-full max-w-[420px] overflow-y-auto rounded-t-[28px] p-5 pb-safe sm:rounded-[28px]"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[16px] font-black text-[#4B362A]">
                编辑随笔便利贴
              </h3>
              <button
                type="button"
                onClick={requestCloseEditNote}
                aria-label="关闭编辑"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF1E4] text-[#4B362A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditNote} className="space-y-3">
              <div>
                <label className="mb-1 block text-[11.5px] font-extrabold text-[#7D6658]">
                  记录日期
                </label>
                <CookieDatePicker
                  value={editDateStr}
                  ariaLabel="选择随笔日期"
                  onChange={setEditDateStr}
                />
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-extrabold text-[#7D6658]">
                  随笔文字
                </label>
                <textarea
                  rows={4}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  placeholder="写点什么吧"
                  style={{ backgroundColor: editSelectedPreset.bg }}
                  className="w-full resize-none rounded-[15px] border-[1.6px] border-[#DFCAB4] px-3.5 py-2.5 text-[13.5px] font-medium leading-relaxed text-[#4B362A] placeholder-[#9B8575] outline-none focus:border-[#5A4032]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {MOOD_EMOJIS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setEditMood(ic)}
                    className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.5px] text-[15px] transition ${
                      editMood === ic
                        ? 'border-[#5A4032] bg-[#FFE38D] shadow-[0_2px_0_#5A4032]'
                        : 'border-[#E5D3BE] bg-[#FFFDF9]'
                    }`}
                  >
                    {ic}
                  </button>
                ))}
              </div>

              <CookieColorPicker
                compact
                value={editPaperColor}
                resolvedHex={editSelectedPreset.swatch}
                swatches={ANNIVERSARY_COLORS.map((c) => ({
                  key: c.key,
                  label: c.label,
                  color: c.swatch,
                }))}
                minLightness={66}
                maxLightness={92}
                onChange={setEditPaperColor}
              />

              {/* 附图编辑区：支持换图或单独删图（不删文字） */}
              <div className="rounded-[15px] border border-[#E5D3BE] bg-[#FFF9EC] p-2.5">
                <input
                  ref={editFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadEditPhoto(e.target.files?.[0])}
                />
                {editPhotoMediaId ? (
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[12px] border-[1.5px] border-[#C9AE93] bg-[#FFFDF9] p-0.5">
                      <div className="h-full w-full overflow-hidden rounded-[8px]">
                        <EventMediaImage
                          mediaId={editPhotoMediaId}
                          variant="thumb"
                          alt="随笔附图"
                          compactFallback
                        />
                      </div>
                    </div>
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={editUploading}
                        onClick={() => editFileInputRef.current?.click()}
                        className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FFFDF9] px-3 py-1.5 text-[11.5px] font-extrabold text-[#4B362A]"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${editUploading ? 'animate-spin' : ''}`} />
                        <span>{editUploading ? '更换中...' : '更换照片'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveEditPhoto(true)}
                        className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FDECE8] px-3 py-1.5 text-[11.5px] font-extrabold text-[#C84A3E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>删除照片</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={editUploading}
                    onClick={() => editFileInputRef.current?.click()}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-dashed border-[#CDB7A0] bg-[#FFFDF9] py-2.5 text-[12px] font-extrabold text-[#6B5345]"
                  >
                    <Camera className="h-4 w-4 text-[#E26255]" />
                    <span>{editUploading ? '正在保存照片...' : '添加一张附图'}</span>
                  </button>
                )}

                {confirmRemoveEditPhoto && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[12px] border border-[#E7B5AC] bg-[#FDECE8] px-3 py-2 text-[11.5px] font-bold text-[#8E3F35]">
                    <span>确定只删照片？文字会保留</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveEditPhoto(false)}
                        className="rounded-full bg-[#FFFDF9] px-2.5 py-0.5 text-[#6B5345]"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditPhotoMediaId(undefined);
                          setConfirmRemoveEditPhoto(false);
                        }}
                        className="rounded-full bg-[#E26255] px-2.5 py-0.5 text-white"
                      >
                        删图
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={requestCloseEditNote}
                  className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2.5 text-[13px] font-extrabold text-[#6B5345]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={editSaving || editUploading || (!editContent.trim() && !editPhotoMediaId)}
                  className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-55"
                >
                  {editSaving ? '保存中...' : '保存修改'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 编辑随笔未保存离开确认弹层 */}
      {confirmUnsavedEditNote && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setConfirmUnsavedEditNote(false)}
          role="dialog"
          aria-modal="true"
          aria-label="编辑尚未保存"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[310px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[15.5px] font-black text-[#4B362A]">
              编辑内容尚未保存
            </h3>
            <p className="mt-1.5 text-[12.5px] font-medium text-[#7D6658]">
              离开前要先保存这次修改吗？
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                disabled={editSaving || (!editContent.trim() && !editPhotoMediaId)}
                onClick={() => void saveEditNoteChanges()}
                className="cookie-btn-sm w-full rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-55"
              >
                保存并返回
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmUnsavedEditNote(false);
                  setEditingNote(null);
                }}
                className="cookie-btn-soft w-full rounded-full bg-[#FDECE8] py-2 text-[12.5px] font-extrabold text-[#B84A3E]"
              >
                不保存直接离开
              </button>
              <button
                type="button"
                onClick={() => setConfirmUnsavedEditNote(false)}
                className="w-full cursor-pointer py-1.5 text-[12px] font-bold text-[#8A7060] hover:text-[#4B362A]"
              >
                继续编辑
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 删除随笔确认弹窗 */}
      {pendingDeleteNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/45 px-6 backdrop-blur-[2px]"
          onClick={() => setPendingDeleteNote(null)}
          role="dialog"
          aria-modal="true"
          aria-label="确认删除随笔"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[310px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[15.5px] font-black text-[#4B362A]">
              确定撕掉这张随笔便利贴吗？
            </h3>
            <p className="mt-1.5 text-[12px] font-medium text-[#7D6658]">
              若只想换图或删图不删字，可以点卡片右上角的编辑按钮哦。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteNote(null)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                先留着
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = pendingDeleteNote.id;
                  setPendingDeleteNote(null);
                  await onDeleteNote(id);
                }}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {lightboxMediaId && (
        <PhotoLightbox
          mediaIds={[lightboxMediaId]}
          currentIndex={0}
          captions={lightboxCaption ? [lightboxCaption] : undefined}
          onIndexChange={() => {}}
          onClose={() => setLightboxMediaId(null)}
        />
      )}
    </div>
  );
}
