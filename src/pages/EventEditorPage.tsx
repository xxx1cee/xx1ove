import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ImagePlus,
  Star,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { CookieColorPicker } from '../components/CookieColorPicker';
import { CookieDatePicker } from '../components/CookieDatePicker';
import { CuteMiniHeart, ScrapbookCard, WavyRule } from '../components/CuteIcons';
import { EventMediaImage } from '../components/EventMediaImage';
import { createId, MORANDI_ACCENTS } from '../storage/db';
import { saveImageBlob } from '../storage/mediaService';
import type { EventDraft, JournalEvent } from '../types/models';
import { normalizeDateRange } from '../utils/dateUtils';

interface EventEditorPageProps {
  initialDraft: EventDraft;
  isEditing: boolean;
  fromPlanTitle?: string;
  onCancel: () => void;
  onSave: (event: JournalEvent) => Promise<void>;
}

export function EventEditorPage({
  initialDraft,
  isEditing,
  fromPlanTitle,
  onCancel,
  onSave,
}: EventEditorPageProps) {
  const [title, setTitle] = useState(initialDraft.title);
  const [calendarLabel, setCalendarLabel] = useState(initialDraft.calendarLabel);
  const [startDate, setStartDate] = useState(initialDraft.startDate);
  const [endDate, setEndDate] = useState(initialDraft.endDate);
  const [isMultiDay, setIsMultiDay] = useState(
    Boolean(initialDraft.endDate && initialDraft.endDate > initialDraft.startDate),
  );
  const [summary, setSummary] = useState(initialDraft.summary);
  const [content, setContent] = useState(initialDraft.content);
  const [location, setLocation] = useState(initialDraft.location);
  const [mediaIds, setMediaIds] = useState<string[]>(initialDraft.mediaIds);
  const [photoNotes, setPhotoNotes] = useState<Record<string, string>>(
    initialDraft.photoNotes ?? {},
  );
  const [coverMediaId, setCoverMediaId] = useState<string | undefined>(
    initialDraft.coverMediaId ?? initialDraft.mediaIds[0],
  );
  const [accentColor, setAccentColor] = useState(
    initialDraft.accentColor ?? MORANDI_ACCENTS[0],
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const added: string[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const asset = await saveImageBlob(file);
        added.push(asset.id);
      }
      if (added.length > 0) {
        setMediaIds((prev) => [...prev, ...added]);
        setCoverMediaId((prev) => prev ?? added[0]);
      }
    } catch {
      setErrorMsg('有照片读取失败，请换一张常见图片格式试试');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveMedia = (targetId: string) => {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('给这次回忆起个标题吧～');
      return;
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
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="min-h-dvh pb-14">
      {/* 顶部栏 */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b-[1.6px] border-[#DFCAB4] bg-[#FCF5E8]/96 px-4 pb-3 pt-safe backdrop-blur-md">
        <button
          type="button"
          onClick={onCancel}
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
              照片记录{mediaIds.length > 0 ? `（${mediaIds.length} 张）` : ''}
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

          {mediaIds.length > 0 && (
            <div className="space-y-5">
              {mediaIds.map((mid, idx) => {
                const isCover = mid === coverMediaId;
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

                        <button
                          type="button"
                          onClick={() => setCoverMediaId(mid)}
                          className={`cookie-btn-soft absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                            isCover
                              ? 'bg-[#FFE38D] text-[#4B362A]'
                              : 'bg-[#FFFDF9]/92 text-[#5B4539]'
                          }`}
                        >
                          <Star className={`h-3 w-3 ${isCover ? 'fill-[#4B362A]' : ''}`} />
                          <span>{isCover ? '封面' : '设为封面'}</span>
                        </button>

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
                            onClick={() => handleRemoveMedia(mid)}
                            aria-label="移除这张照片"
                            className="flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-[#E7B5AC] bg-[#FDECE8] text-[#C84A3E]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 照片下方独立轻巧文字小框 */}
                    <div className="px-1">
                      <textarea
                        rows={2}
                        value={photoNotes[mid] ?? ''}
                        onChange={(e) =>
                          setPhotoNotes((prev) => ({
                            ...prev,
                            [mid]: e.target.value,
                          }))
                        }
                        placeholder="写点什么吧"
                        className="w-full resize-none rounded-[13px] border-[1.5px] border-dashed border-[#DEC9B3] bg-[#FFFDF9]/92 px-3 py-2 text-[12.5px] font-medium leading-relaxed text-[#4B362A] placeholder-[#B09B8B] outline-none focus:border-solid focus:border-[#B89878] focus:bg-[#FFFDF9]"
                      />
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
                ? '正在保存照片...'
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
    </form>
  );
}
