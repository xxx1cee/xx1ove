import { Camera, Check, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ANNIVERSARY_COLORS,
  createId,
  getAnniversaryColorPreset,
} from '../storage/db';
import { saveImageBlob } from '../storage/mediaService';
import type { AnniversaryColorKey, QuickNote } from '../types/models';
import { CookieColorPicker } from './CookieColorPicker';
import { ScrapbookCard, WASHI_TRIO, WashiTape } from './CuteIcons';
import { EventMediaImage } from './EventMediaImage';
import { PhotoLightbox } from './PhotoLightbox';

interface NotesStreamViewProps {
  notes: QuickNote[];
  activeJournalId: string;
  composerOpen: boolean;
  onToggleComposer: (open: boolean) => void;
  onSaveNote: (note: QuickNote) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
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

export function NotesStreamView({
  notes,
  activeJournalId,
  composerOpen,
  onToggleComposer,
  onSaveNote,
  onDeleteNote,
}: NotesStreamViewProps) {
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('🧋');
  const [paperColor, setPaperColor] = useState<AnniversaryColorKey>('butter');
  const [photoMediaId, setPhotoMediaId] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lightboxMediaId, setLightboxMediaId] = useState<string | null>(null);
  const [pendingDeleteNote, setPendingDeleteNote] = useState<QuickNote | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selectedPreset = getAnniversaryColorPreset(paperColor);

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
    if (!file || !file.type.startsWith('image/')) return;
    setUploading(true);
    try {
      const asset = await saveImageBlob(file);
      setPhotoMediaId(asset.id);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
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
                  <div className="relative h-11 w-11 overflow-hidden rounded-[12px] border-[1.6px] border-[#C9AE93] bg-[#FFFDF9] p-0.5">
                    <div className="h-full w-full overflow-hidden rounded-[8px]">
                      <EventMediaImage
                        mediaId={photoMediaId}
                        variant="thumb"
                        alt="随笔附图"
                        compactFallback
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setPhotoMediaId(undefined)}
                      aria-label="移除附图"
                      className="absolute -right-1 -top-1 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-[#C9AE93] bg-[#FFFDF9] text-[#5A4032]"
                    >
                      <X className="h-2.5 w-2.5" />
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
            const preset = getAnniversaryColorPreset(note.paperColor ?? 'butter');
            const tapeVariant = WASHI_TRIO[idx % WASHI_TRIO.length];

            return (
              <div key={note.id} className="relative pt-1">
                <WashiTape
                  variant={tapeVariant}
                  size="sm"
                  position={idx % 2 === 0 ? 'top-left' : 'top-right'}
                />
                <article
                  style={{
                    backgroundColor: preset.bg,
                    borderColor: preset.border,
                    boxShadow: `0 3.5px 0 ${preset.shadow}, 0 8px 16px rgba(105,76,52,0.06)`,
                  }}
                  className="rounded-[20px] border-[1.7px] px-4 pb-3.5 pt-4"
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

                    <button
                      type="button"
                      onClick={() => setPendingDeleteNote(note)}
                      aria-label="删除这条随笔"
                      className="flex h-6.5 w-6.5 cursor-pointer items-center justify-center rounded-full bg-[#FFFDF9]/75 text-[#8F7668] transition hover:bg-[#FFFDF9] hover:text-[#E26255]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  {note.photoMediaId && (
                    <button
                      type="button"
                      onClick={() => setLightboxMediaId(note.photoMediaId!)}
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
                </article>
              </div>
            );
          })}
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
          onIndexChange={() => {}}
          onClose={() => setLightboxMediaId(null)}
        />
      )}
    </div>
  );
}
