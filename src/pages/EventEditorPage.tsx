import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ImagePlus,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CookieColorPicker } from '../components/CookieColorPicker';
import { CookieDatePicker } from '../components/CookieDatePicker';
import { CuteMiniHeart, ScrapbookCard, WavyRule } from '../components/CuteIcons';
import { EventMediaImage } from '../components/EventMediaImage';
import { cleanupOrphanMedia, createId, MORANDI_ACCENTS } from '../storage/db';
import { saveImageBlob, saveImageBlobsBatch } from '../storage/mediaService';
import type { EventDraft, JournalEvent } from '../types/models';
import { normalizeDateRange } from '../utils/dateUtils';

interface EventEditorPageProps {
  initialDraft: EventDraft;
  isEditing: boolean;
  fromPlanTitle?: string;
  registerBackHandler?: (handler: (() => void) | null) => void;
  onCancel: () => void;
  onSave: (event: JournalEvent) => Promise<void>;
}

const EVENT_DRAFT_STORAGE_KEY = 'xx1ove_new_event_draft_v1';

interface StoredEventDraft {
  journalId?: string;
  title: string;
  calendarLabel: string;
  startDate: string;
  endDate: string;
  isMultiDay: boolean;
  summary: string;
  content: string;
  location: string;
  mediaIds: string[];
  photoNotes: Record<string, string>;
  coverMediaId?: string;
  accentColor: string;
  savedAt: number;
}

function loadStoredDraft(journalId?: string): StoredEventDraft | null {
  try {
    const raw = localStorage.getItem(EVENT_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredEventDraft;
    if ((parsed.journalId || 'journal_default') !== (journalId || 'journal_default')) {
      return null;
    }
    const hasContent =
      Boolean(parsed.title?.trim()) ||
      Boolean(parsed.summary?.trim()) ||
      Boolean(parsed.content?.trim()) ||
      Boolean(parsed.location?.trim()) ||
      (Array.isArray(parsed.mediaIds) && parsed.mediaIds.length > 0);
    return hasContent ? parsed : null;
  } catch {
    return null;
  }
}

function clearStoredDraft(): void {
  try {
    localStorage.removeItem(EVENT_DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function EventEditorPage({
  initialDraft,
  isEditing,
  fromPlanTitle,
  registerBackHandler,
  onCancel,
  onSave,
}: EventEditorPageProps) {
  const canAutoDraft = !isEditing && !initialDraft.sourcePlanId;
  const restoredDraftRef = useRef<StoredEventDraft | null>(
    canAutoDraft ? loadStoredDraft(initialDraft.journalId) : null,
  );
  const restored = restoredDraftRef.current;

  const [title, setTitle] = useState(restored?.title ?? initialDraft.title);
  const [calendarLabel, setCalendarLabel] = useState(
    restored?.calendarLabel ?? initialDraft.calendarLabel,
  );
  const [startDate, setStartDate] = useState(
    restored?.startDate ?? initialDraft.startDate,
  );
  const [endDate, setEndDate] = useState(restored?.endDate ?? initialDraft.endDate);
  const [isMultiDay, setIsMultiDay] = useState(
    restored
      ? Boolean(restored.isMultiDay)
      : Boolean(initialDraft.endDate && initialDraft.endDate > initialDraft.startDate),
  );
  const [summary, setSummary] = useState(restored?.summary ?? initialDraft.summary);
  const [content, setContent] = useState(restored?.content ?? initialDraft.content);
  const [location, setLocation] = useState(restored?.location ?? initialDraft.location);
  const [mediaIds, setMediaIds] = useState<string[]>(
    restored?.mediaIds ?? initialDraft.mediaIds,
  );
  const [photoNotes, setPhotoNotes] = useState<Record<string, string>>(
    restored?.photoNotes ?? initialDraft.photoNotes ?? {},
  );
  const [coverMediaId, setCoverMediaId] = useState<string | undefined>(
    restored?.coverMediaId ?? initialDraft.coverMediaId ?? initialDraft.mediaIds[0],
  );
  const [accentColor, setAccentColor] = useState(
    restored?.accentColor ?? initialDraft.accentColor ?? MORANDI_ACCENTS[0],
  );
  const [restoredDraftBanner, setRestoredDraftBanner] = useState(Boolean(restored));
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [replacingMediaId, setReplacingMediaId] = useState<string | null>(null);
  const [pendingDeletePhoto, setPendingDeletePhoto] = useState<{
    mediaId: string;
    index: number;
    hasNote: boolean;
  } | null>(null);
  const [alsoDeletePhotoNote, setAlsoDeletePhotoNote] = useState(true);
  const [pendingDeleteNoteMediaId, setPendingDeleteNoteMediaId] = useState<string | null>(null);
  const [unsavedConfirmOpen, setUnsavedConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const initialIsMultiDay = Boolean(
    initialDraft.endDate && initialDraft.endDate > initialDraft.startDate,
  );
  const initialCoverId = initialDraft.coverMediaId ?? initialDraft.mediaIds[0];
  const initialAccent = initialDraft.accentColor ?? MORANDI_ACCENTS[0];
  const initialNotesSnapshot = useMemo(() => {
    const clean: Record<string, string> = {};
    for (const id of initialDraft.mediaIds) {
      const n = (initialDraft.photoNotes?.[id] ?? '').trim();
      if (n) clean[id] = n;
    }
    return JSON.stringify(clean);
  }, [initialDraft]);

  const isDirty = useMemo(() => {
    if (title.trim() !== initialDraft.title.trim()) return true;
    if (calendarLabel.trim() !== initialDraft.calendarLabel.trim()) return true;
    if (startDate !== initialDraft.startDate) return true;
    if (isMultiDay !== initialIsMultiDay) return true;
    if (isMultiDay && endDate !== initialDraft.endDate) return true;
    if (summary.trim() !== initialDraft.summary.trim()) return true;
    if (content.trim() !== initialDraft.content.trim()) return true;
    if (location.trim() !== initialDraft.location.trim()) return true;
    if ((coverMediaId ?? mediaIds[0]) !== initialCoverId) return true;
    if (accentColor !== initialAccent) return true;
    if (mediaIds.length !== initialDraft.mediaIds.length) return true;
    for (let i = 0; i < mediaIds.length; i++) {
      if (mediaIds[i] !== initialDraft.mediaIds[i]) return true;
    }
    const currNotes: Record<string, string> = {};
    for (const id of mediaIds) {
      const n = (photoNotes[id] ?? '').trim();
      if (n) currNotes[id] = n;
    }
    if (JSON.stringify(currNotes) !== initialNotesSnapshot) return true;
    return false;
  }, [
    title,
    calendarLabel,
    startDate,
    endDate,
    isMultiDay,
    summary,
    content,
    location,
    coverMediaId,
    accentColor,
    mediaIds,
    photoNotes,
    initialDraft,
    initialIsMultiDay,
    initialCoverId,
    initialAccent,
    initialNotesSnapshot,
  ]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetIdRef = useRef<string | null>(null);
  const discardedMediaIdsRef = useRef<Set<string>>(new Set());
  const sessionAddedMediaIdsRef = useRef<Set<string>>(new Set());

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    setUploading(true);
    setUploadProgress({ done: 0, total: list.length });
    setErrorMsg('');
    try {
      const assets = await saveImageBlobsBatch(list, {
        concurrency: 3,
        onProgress: (done, total) => setUploadProgress({ done, total }),
      });
      const added = assets.map((a) => a.id);
      for (const id of added) sessionAddedMediaIdsRef.current.add(id);
      if (added.length > 0) {
        setMediaIds((prev) => [...prev, ...added]);
        setCoverMediaId((prev) => prev ?? added[0]);
      }
    } catch {
      setErrorMsg('有照片读取失败，请换一张常见图片格式试试');
    } finally {
      setUploading(false);
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleTriggerReplacePhoto = (targetId: string) => {
    replaceTargetIdRef.current = targetId;
    replaceInputRef.current?.click();
  };

  const handleReplaceFileSelected = async (file: File | undefined) => {
    const oldId = replaceTargetIdRef.current;
    if (!file || !oldId) return;
    setReplacingMediaId(oldId);
    setErrorMsg('');
    try {
      const asset = await saveImageBlob(file);
      const newId = asset.id;
      sessionAddedMediaIdsRef.current.add(newId);
      discardedMediaIdsRef.current.add(oldId);
      setMediaIds((prev) => prev.map((id) => (id === oldId ? newId : id)));
      setCoverMediaId((prev) => (prev === oldId ? newId : prev));
      setPhotoNotes((prev) => {
        if (!(oldId in prev)) return prev;
        const copy = { ...prev };
        copy[newId] = copy[oldId];
        delete copy[oldId];
        return copy;
      });
    } catch {
      setErrorMsg('更换照片失败，请换一张常见图片格式试试');
    } finally {
      setReplacingMediaId(null);
      replaceTargetIdRef.current = null;
      if (replaceInputRef.current) replaceInputRef.current.value = '';
    }
  };

  const requestRemoveMedia = (targetId: string, index: number) => {
    const hasNote = Boolean(photoNotes[targetId]?.trim());
    setAlsoDeletePhotoNote(true);
    setPendingDeletePhoto({ mediaId: targetId, index, hasNote });
  };

  const confirmRemoveMedia = () => {
    if (!pendingDeletePhoto) return;
    const { mediaId: targetId, hasNote } = pendingDeletePhoto;
    const preservedNote = photoNotes[targetId]?.trim() ?? '';
    discardedMediaIdsRef.current.add(targetId);

    setMediaIds((prev) => {
      const next = prev.filter((id) => id !== targetId);
      if (coverMediaId === targetId) {
        setCoverMediaId(next[0]);
      }
      return next;
    });
    setPhotoNotes((prev) => {
      const copy = { ...prev };
      delete copy[targetId];
      return copy;
    });
    if (hasNote && !alsoDeletePhotoNote && preservedNote) {
      setContent((prev) =>
        prev.trim() ? `${prev.trim()}\n\n${preservedNote}` : preservedNote,
      );
    }
    setPendingDeletePhoto(null);
  };

  const confirmClearPhotoNote = () => {
    if (!pendingDeleteNoteMediaId) return;
    const targetId = pendingDeleteNoteMediaId;
    setPhotoNotes((prev) => {
      const copy = { ...prev };
      delete copy[targetId];
      return copy;
    });
    setPendingDeleteNoteMediaId(null);
  };

  const moveMedia = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= mediaIds.length) return;
    setMediaIds((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const performSave = async (): Promise<boolean> => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('给这次回忆起个标题吧～');
      return false;
    }

    const normalized = normalizeDateRange(
      startDate,
      isMultiDay ? endDate : startDate,
    );

    const cleanedPhotoNotes: Record<string, string> = {};
    for (const id of mediaIds) {
      const note = photoNotes[id]?.trim();
      if (note) cleanedPhotoNotes[id] = note;
    }

    setSaving(true);
    try {
      const now = Date.now();
      const event: JournalEvent = {
        id: initialDraft.id ?? createId('evt'),
        journalId: initialDraft.journalId,
        title: cleanTitle,
        calendarLabel: calendarLabel.trim() || undefined,
        startDate: normalized.startDate,
        endDate: normalized.endDate,
        summary: summary.trim(),
        content: content.trim(),
        coverMediaId: coverMediaId ?? mediaIds[0],
        mediaIds,
        photoNotes: cleanedPhotoNotes,
        location: location.trim() || undefined,
        sourcePlanId: initialDraft.sourcePlanId,
        accentColor,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      };
      await onSave(event);
      if (canAutoDraft) clearStoredDraft();
      if (discardedMediaIdsRef.current.size > 0) {
        await cleanupOrphanMedia(discardedMediaIdsRef.current);
      }
      return true;
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performSave();
  };

  // 新建手账草稿自动暂存（防误划退/切后台丢失，保存或明确放弃后立即清除）
  useEffect(() => {
    if (!canAutoDraft) return;
    const timer = window.setTimeout(() => {
      const hasAny =
        Boolean(title.trim()) ||
        Boolean(summary.trim()) ||
        Boolean(content.trim()) ||
        Boolean(location.trim()) ||
        mediaIds.length > 0;
      if (!hasAny) {
        clearStoredDraft();
        return;
      }
      try {
        const draft: StoredEventDraft = {
          journalId: initialDraft.journalId,
          title,
          calendarLabel,
          startDate,
          endDate,
          isMultiDay,
          summary,
          content,
          location,
          mediaIds,
          photoNotes,
          coverMediaId,
          accentColor,
          savedAt: Date.now(),
        };
        localStorage.setItem(EVENT_DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } catch {
        // ignore quota errors
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    canAutoDraft,
    initialDraft.journalId,
    title,
    calendarLabel,
    startDate,
    endDate,
    isMultiDay,
    summary,
    content,
    location,
    mediaIds,
    photoNotes,
    coverMediaId,
    accentColor,
  ]);

  const discardAndExit = () => {
    setUnsavedConfirmOpen(false);
    if (canAutoDraft) clearStoredDraft();
    if (sessionAddedMediaIdsRef.current.size > 0) {
      void cleanupOrphanMedia(sessionAddedMediaIdsRef.current);
    }
    onCancel();
  };

  const handleCancelClick = () => {
    if (saving || uploading) return;
    if (isDirty) {
      setUnsavedConfirmOpen(true);
      return;
    }
    discardAndExit();
  };

  const backHandlerRef = useRef(handleCancelClick);
  backHandlerRef.current = handleCancelClick;

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => backHandlerRef.current());
    return () => registerBackHandler(null);
  }, [registerBackHandler]);

  return (
    <form onSubmit={handleSubmit} className="min-h-dvh pb-14">
      {/* 顶部栏 */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b-[1.6px] border-[#DFCAB4] bg-[#FCF5E8]/96 px-4 pb-3 pt-safe backdrop-blur-md">
        <button
          type="button"
          onClick={handleCancelClick}
          className="cookie-btn-sm flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4B362A]"
          aria-label="取消返回"
        >
          <ArrowLeft className="h-4.5 w-4.5" strokeWidth={2.6} />
        </button>
        <h1 className="text-[15.5px] font-black text-[#4B362A]">
          {isEditing ? '编辑事件手账' : '写一篇新手账'}
        </h1>
        <button
          type="submit"
          disabled={saving || uploading}
          className="cookie-btn-sm inline-flex items-center gap-1 rounded-full bg-[#FFA495] px-4 py-1.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-60"
        >
          <Check className="h-4 w-4" strokeWidth={2.8} />
          <span>{saving ? '保存中' : '保存'}</span>
        </button>
      </header>

      <div className="space-y-5 px-4 pt-4">
        {restoredDraftBanner && (
          <div className="flex items-center justify-between gap-2 rounded-[16px] border-[1.6px] border-[#DFBE68] bg-[#FFF4CC] px-3.5 py-2 text-[12px] font-bold text-[#5D431E]">
            <span>已恢复上次未保存的草稿</span>
            <button
              type="button"
              onClick={() => {
                clearStoredDraft();
                setTitle(initialDraft.title);
                setCalendarLabel(initialDraft.calendarLabel);
                setStartDate(initialDraft.startDate);
                setEndDate(initialDraft.endDate);
                setIsMultiDay(initialIsMultiDay);
                setSummary(initialDraft.summary);
                setContent(initialDraft.content);
                setLocation(initialDraft.location);
                setMediaIds(initialDraft.mediaIds);
                setPhotoNotes(initialDraft.photoNotes ?? {});
                setCoverMediaId(initialDraft.coverMediaId ?? initialDraft.mediaIds[0]);
                setAccentColor(initialDraft.accentColor ?? MORANDI_ACCENTS[0]);
                setRestoredDraftBanner(false);
              }}
              className="shrink-0 cursor-pointer rounded-full bg-[#FFFDF9] px-2.5 py-0.5 text-[11px] font-extrabold text-[#B84A3E]"
            >
              清空草稿
            </button>
          </div>
        )}

        {fromPlanTitle && (
          <div className="flex items-center gap-2 rounded-[16px] border-[1.6px] border-[#DFBE68] bg-[#FFF4CC] px-3.5 py-2.5 text-[12.5px] font-bold text-[#5D431E]">
            <CuteMiniHeart className="h-4 w-4 shrink-0" />
            <span>已关联计划「{fromPlanTitle}」</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-[16px] border-[1.6px] border-[#E79E92] bg-[#FDECE8] px-3.5 py-2.5 text-[12.5px] font-bold text-[#B84A3E]">
            {errorMsg}
          </div>
        )}

        {/* 1. 基础信息 */}
        <ScrapbookCard
          variant="stitch"
          tape="butter"
          tapeSize="sm"
          tapePosition="top-right"
          innerClassName="space-y-3.5 p-4"
        >
          <div>
            <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#4B362A]">
              事件标题 <span className="text-[#E26255]">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="比如：黄山跨年爬山看云海"
              className="cookie-input w-full rounded-[14px] px-3.5 py-2.5 text-[14px] font-bold"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[12.5px] font-extrabold text-[#4B362A]">
                日期 <span className="text-[#E26255]">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  const next = !isMultiDay;
                  setIsMultiDay(next);
                  if (!next) setEndDate(startDate);
                  else if (endDate < startDate) setEndDate(startDate);
                }}
                className={`cookie-btn-soft rounded-full px-3 py-0.5 text-[11.5px] font-extrabold ${
                  isMultiDay
                    ? 'bg-[#FFE38D] text-[#4B362A]'
                    : 'bg-[#FFF9EC] text-[#6B5345]'
                }`}
              >
                {isMultiDay ? '✓ 跨多天' : '+ 设为跨多天'}
              </button>
            </div>

            <div className={`grid gap-2.5 ${isMultiDay ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <CookieDatePicker
                value={startDate}
                ariaLabel="选择开始日期"
                onChange={(val) => {
                  setStartDate(val);
                  if (!isMultiDay || endDate < val) setEndDate(val);
                }}
              />
              {isMultiDay && (
                <CookieDatePicker
                  value={endDate}
                  minDate={startDate}
                  ariaLabel="选择结束日期"
                  onChange={setEndDate}
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[12px] font-bold text-[#7D6658]">
                日历短名
              </label>
              <input
                type="text"
                maxLength={6}
                value={calendarLabel}
                onChange={(e) => setCalendarLabel(e.target.value)}
                placeholder="如：爬山"
                className="cookie-input w-full rounded-[13px] px-3 py-2 text-[13px] font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-bold text-[#7D6658]">
                地点
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="如：安徽 · 黄山"
                className="cookie-input w-full rounded-[13px] px-3 py-2 text-[13px] font-bold"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#4B362A]">
              一句话简介
            </label>
            <input
              type="text"
              maxLength={80}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="写一句心情"
              className="cookie-input w-full rounded-[14px] px-3.5 py-2.5 text-[13.5px]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#4B362A]">
              手账正文
            </label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="写点什么吧"
              className="cookie-input w-full resize-none rounded-[14px] px-3.5 py-2.5 text-[13.5px] leading-relaxed"
            />
          </div>
        </ScrapbookCard>

        {/* 2. 照片记录：只框住照片，每张照片下方独立一个小文字框 */}
        <section className="space-y-3.5">
          <div className="flex items-center gap-2.5 px-1">
            <h2 className="text-[13.5px] font-extrabold text-[#4B362A]">
              照片记录{mediaIds.length > 0 ? ` · ${mediaIds.length} 张` : ''}
            </h2>
            <WavyRule color="#DEC7AE" className="h-[9px] flex-1" />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleReplaceFileSelected(e.target.files?.[0])}
          />

          {mediaIds.length > 0 && (
            <div className="space-y-5">
              {mediaIds.map((mid, idx) => {
                const isCover = mid === coverMediaId;
                const isReplacing = replacingMediaId === mid;
                const noteText = photoNotes[mid] ?? '';
                return (
                  <div key={mid} className="space-y-2">
                    {/* 只框住照片 */}
                    <div
                      className={`rounded-[20px] border-[1.8px] bg-[#FFFDF9] p-2 shadow-[0_3.5px_0_#E6D3BE] ${
                        isCover ? 'border-[#E68475]' : 'border-[#C9AE93]'
                      }`}
                    >
                      <div className="relative h-[200px] w-full overflow-hidden rounded-[14px] bg-[#F5EBDC]">
                        <EventMediaImage
                          mediaId={mid}
                          variant="thumb"
                          alt={`照片 ${idx + 1}`}
                          compactFallback
                        />

                        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCoverMediaId(mid)}
                            className={`cookie-btn-soft inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                              isCover
                                ? 'bg-[#FFE38D] text-[#4B362A]'
                                : 'bg-[#FFFDF9]/92 text-[#5B4539]'
                            }`}
                          >
                            <Star className={`h-3 w-3 ${isCover ? 'fill-[#4B362A]' : ''}`} />
                            <span>{isCover ? '封面' : '设为封面'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isReplacing}
                            onClick={() => handleTriggerReplacePhoto(mid)}
                            className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FFFDF9]/92 px-2.5 py-1 text-[11px] font-extrabold text-[#5B4539] disabled:opacity-60"
                          >
                            <RefreshCw className={`h-3 w-3 ${isReplacing ? 'animate-spin' : ''}`} />
                            <span>{isReplacing ? '更换中' : '换图'}</span>
                          </button>
                        </div>

                        <div className="absolute right-2.5 top-2.5 flex items-center gap-1">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => moveMedia(idx, -1)}
                              aria-label="上移这张照片"
                              className="flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-[#C9AE93] bg-[#FFFDF9]/95 text-[#4B362A]"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {idx < mediaIds.length - 1 && (
                            <button
                              type="button"
                              onClick={() => moveMedia(idx, 1)}
                              aria-label="下移这张照片"
                              className="flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-[#C9AE93] bg-[#FFFDF9]/95 text-[#4B362A]"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => requestRemoveMedia(mid, idx)}
                            aria-label="删除这张照片"
                            className="flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-[#E7B5AC] bg-[#FDECE8] text-[#C84A3E]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 照片下方独立轻巧文字小框（带单独清空备注按钮） */}
                    <div className="relative px-1">
                      <textarea
                        rows={2}
                        value={noteText}
                        onChange={(e) =>
                          setPhotoNotes((prev) => ({
                            ...prev,
                            [mid]: e.target.value,
                          }))
                        }
                        placeholder="写点什么吧"
                        className="w-full resize-none rounded-[13px] border-[1.5px] border-dashed border-[#DEC9B3] bg-[#FFFDF9]/92 px-3 py-2 pr-9 text-[12.5px] font-medium leading-relaxed text-[#4B362A] placeholder-[#B09B8B] outline-none focus:border-solid focus:border-[#B89878] focus:bg-[#FFFDF9]"
                      />
                      {noteText.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteNoteMediaId(mid)}
                          aria-label={`删除第 ${idx + 1} 张照片备注`}
                          title="清空备注"
                          className="absolute right-2.5 top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#FAF1E4] text-[#9A8170] transition hover:bg-[#FDECE8] hover:text-[#C84A3E]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 往下添加照片按钮 */}
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[64px] w-full cursor-pointer items-center justify-center gap-2 rounded-[18px] border-[1.8px] border-dashed border-[#CDB7A0] bg-[#FFFDF9]/85 px-4 py-3.5 text-[13px] font-extrabold text-[#6B5345] transition hover:border-[#A88B6E] hover:bg-[#FFF9EC] disabled:opacity-60"
          >
            <ImagePlus className="h-5 w-5 text-[#E26255]" />
            <span>
              {uploading
                ? uploadProgress
                  ? `正在保存照片 ${uploadProgress.done}/${uploadProgress.total}...`
                  : '正在保存照片...'
                : mediaIds.length === 0
                  ? '添加照片'
                  : '继续添加照片'}
            </span>
          </button>

          {mediaIds.length === 0 && (
            <div className="space-y-2 rounded-[16px] border border-[#E5D3BE] bg-[#FFFDF9] p-3">
              <span className="block text-[11.5px] font-extrabold text-[#6B5345]">
                无图卡片色调
              </span>
              <CookieColorPicker
                value={accentColor}
                resolvedHex={accentColor}
                swatches={MORANDI_ACCENTS.map((hex, i) => ({
                  key: hex,
                  label: `配色 ${i + 1}`,
                  color: hex,
                }))}
                minLightness={42}
                maxLightness={84}
                onChange={setAccentColor}
              />
            </div>
          )}
        </section>
      </div>

      {/* 未保存直接返回确认弹层 */}
      {unsavedConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setUnsavedConfirmOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="编辑尚未保存"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[320px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-black text-[#4B362A]">
              编辑内容尚未保存
            </h3>
            <p className="mt-1.5 text-[12.5px] font-medium text-[#7D6658]">
              离开前要先保存这次修改吗？
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  const ok = await performSave();
                  if (!ok) setUnsavedConfirmOpen(false);
                }}
                className="cookie-btn-sm w-full rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-60"
              >
                {saving ? '正在保存...' : '保存并返回'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={discardAndExit}
                className="cookie-btn-soft w-full rounded-full bg-[#FDECE8] py-2 text-[12.5px] font-extrabold text-[#B84A3E]"
              >
                不保存直接离开
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setUnsavedConfirmOpen(false)}
                className="w-full cursor-pointer py-1.5 text-[12px] font-bold text-[#8A7060] hover:text-[#4B362A]"
              >
                继续编辑
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 删除照片确认弹层（支持勾选是否同时删除下方备注） */}
      {pendingDeletePhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setPendingDeletePhoto(null)}
          role="dialog"
          aria-modal="true"
          aria-label="确认删除照片"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[320px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-black text-[#4B362A]">
              确定删除第 #{pendingDeletePhoto.index + 1} 张照片吗？
            </h3>

            {pendingDeletePhoto.hasNote ? (
              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-[14px] border border-[#DFCAB4] bg-[#FFF9EC] px-3 py-2.5 text-left text-[12.5px] font-bold text-[#5A4032]">
                <input
                  type="checkbox"
                  checked={alsoDeletePhotoNote}
                  onChange={(e) => setAlsoDeletePhotoNote(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#E26255]"
                />
                <span>
                  同时删除照片下方的备注文字
                  <span className="mt-0.5 block text-[11px] font-medium text-[#8A7060]">
                    {alsoDeletePhotoNote
                      ? '勾选后会连同该备注一并清除'
                      : '不勾选将自动把备注文字保留到手账正文中'}
                  </span>
                </span>
              </label>
            ) : (
              <p className="mt-1.5 text-[12.5px] font-medium text-[#7D6658]">
                移除后需点击右上角「保存」才会生效。
              </p>
            )}

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeletePhoto(null)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                先留着
              </button>
              <button
                type="button"
                onClick={confirmRemoveMedia}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 单独删除照片备注确认弹层 */}
      {pendingDeleteNoteMediaId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setPendingDeleteNoteMediaId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="确认删除照片备注"
        >
          <div
            className="cookie-card animate-fade-up w-full max-w-[310px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[15.5px] font-black text-[#4B362A]">
              确定清空这条照片备注吗？
            </h3>
            <p className="mt-1.5 text-[12.5px] font-medium text-[#7D6658]">
              只会清除文字备注，照片本身会保留。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteNoteMediaId(null)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                先留着
              </button>
              <button
                type="button"
                onClick={confirmClearPhotoNote}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认清空
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
