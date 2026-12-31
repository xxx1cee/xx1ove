import {
  ArrowLeft,
  Calendar,
  Edit3,
  ListChecks,
  MapPin,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { AuthorStamp, InteractionPanel } from '../components/CollabWidgets';
import {
  PhotoWaveBottom,
  pickFrameVariant,
  pickWashiVariant,
  ScrapbookCard,
  WavyRule,
} from '../components/CuteIcons';
import { EventMediaImage } from '../components/EventMediaImage';
import { ImeSafeTextarea } from '../components/ImeSafeField';
import { PhotoLightbox } from '../components/PhotoLightbox';
import { cleanupOrphanMedia } from '../storage/db';
import { saveImageBlob } from '../storage/mediaService';
import type { JournalEvent } from '../types/models';
import { formatFullDateRange, getShortCalendarLabel } from '../utils/dateUtils';

interface EventDetailPageProps {
  event: JournalEvent;
  currentUserId: string;
  partnerNickname?: string;
  onBack: () => void;
  onEdit: (event: JournalEvent) => void;
  onUpdateEvent: (event: JournalEvent) => Promise<void>;
  onToggleLike: (event: JournalEvent) => Promise<void>;
  onAddComment: (event: JournalEvent, text: string) => Promise<void>;
  onDeleteComment: (event: JournalEvent, commentId: string) => Promise<void>;
  onDelete: (eventId: string) => Promise<void>;
  onJumpToCalendar: (dateStr: string) => void;
  onJumpToPlan?: (planId: string) => void;
}

export function EventDetailPage({
  event,
  currentUserId,
  partnerNickname,
  onBack,
  onEdit,
  onUpdateEvent,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onDelete,
  onJumpToCalendar,
  onJumpToPlan,
}: EventDetailPageProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [replacingMediaId, setReplacingMediaId] = useState<string | null>(null);
  const [pendingDeletePhoto, setPendingDeletePhoto] = useState<{
    mediaId: string;
    index: number;
    hasNote: boolean;
  } | null>(null);
  const [alsoDeletePhotoNote, setAlsoDeletePhotoNote] = useState(true);
  const [pendingDeleteNoteId, setPendingDeleteNoteId] = useState<string | null>(null);

  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetIdRef = useRef<string | null>(null);

  const coverId = event.coverMediaId ?? event.mediaIds[0];
  const allMediaIds =
    event.mediaIds.length > 0 ? event.mediaIds : coverId ? [coverId] : [];
  const photoNotes = event.photoNotes ?? {};
  const frameVariant = pickFrameVariant(event.id);
  const tapeVariant = pickWashiVariant(event.id);

  const handleUpdatePhotoNote = async (mediaId: string, nextNote: string) => {
    const nextNotes = { ...photoNotes };
    if (nextNote.trim()) {
      nextNotes[mediaId] = nextNote;
    } else {
      delete nextNotes[mediaId];
    }
    await onUpdateEvent({
      ...event,
      photoNotes: nextNotes,
      updatedAt: Date.now(),
    });
  };

  const handleTriggerReplacePhoto = (mediaId: string) => {
    replaceTargetIdRef.current = mediaId;
    replaceInputRef.current?.click();
  };

  const handleReplacePhotoFile = async (file: File | undefined) => {
    const oldId = replaceTargetIdRef.current;
    if (!file || !oldId) return;
    setReplacingMediaId(oldId);
    try {
      const asset = await saveImageBlob(file);
      const newId = asset.id;
      const nextMediaIds = allMediaIds.map((id) => (id === oldId ? newId : id));
      const nextPhotoNotes = { ...photoNotes };
      if (oldId in nextPhotoNotes) {
        nextPhotoNotes[newId] = nextPhotoNotes[oldId];
        delete nextPhotoNotes[oldId];
      }
      await onUpdateEvent({
        ...event,
        coverMediaId: event.coverMediaId === oldId ? newId : event.coverMediaId,
        mediaIds: nextMediaIds,
        photoNotes: nextPhotoNotes,
        updatedAt: Date.now(),
      });
      await cleanupOrphanMedia([oldId]);
    } finally {
      setReplacingMediaId(null);
      replaceTargetIdRef.current = null;
      if (replaceInputRef.current) replaceInputRef.current.value = '';
    }
  };

  const handleConfirmDeletePhoto = async () => {
    if (!pendingDeletePhoto) return;
    const { mediaId: targetId, hasNote } = pendingDeletePhoto;
    const preservedNote = photoNotes[targetId]?.trim() ?? '';
    const nextMediaIds = allMediaIds.filter((id) => id !== targetId);
    const nextPhotoNotes = { ...photoNotes };
    delete nextPhotoNotes[targetId];
    const nextContent =
      hasNote && !alsoDeletePhotoNote && preservedNote
        ? event.content.trim()
          ? `${event.content.trim()}\n\n${preservedNote}`
          : preservedNote
        : event.content;

    setPendingDeletePhoto(null);
    await onUpdateEvent({
      ...event,
      coverMediaId:
        event.coverMediaId === targetId ? nextMediaIds[0] : event.coverMediaId,
      mediaIds: nextMediaIds,
      photoNotes: nextPhotoNotes,
      content: nextContent,
      updatedAt: Date.now(),
    });
    await cleanupOrphanMedia([targetId]);
  };

  const handleConfirmDeletePhotoNote = async () => {
    if (!pendingDeleteNoteId) return;
    const targetId = pendingDeleteNoteId;
    setPendingDeleteNoteId(null);
    await handleUpdatePhotoNote(targetId, '');
  };

  return (
    <div className="min-h-dvh pb-14">
      {/* 顶部沉浸式封面 + 柔和波浪底边 */}
      <div className="relative h-[280px] w-full overflow-hidden bg-[#F5EBDC]">
        <button
          type="button"
          onClick={() => {
            if (allMediaIds.length > 0) {
              const idx = coverId ? Math.max(0, allMediaIds.indexOf(coverId)) : 0;
              setLightboxIndex(idx);
            }
          }}
          className="h-full w-full cursor-pointer text-left"
          aria-label="查看大图"
        >
          <EventMediaImage
            mediaId={coverId}
            variant="full"
            alt={event.title}
            accentColor={event.accentColor}
            fallbackText={event.title}
          />
        </button>

        <PhotoWaveBottom fill="#FCF5E8" />

        {/* 顶部操作按钮 */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-safe">
          <button
            type="button"
            onClick={onBack}
            aria-label="返回"
            className="cookie-btn-sm flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4B362A]"
          >
            <ArrowLeft className="h-4.5 w-4.5" strokeWidth={2.6} />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(event)}
              aria-label="编辑手账"
              className="cookie-btn-sm flex h-9 items-center gap-1 rounded-full bg-[#FFE38D] px-3.5 text-[12px] font-extrabold text-[#4B362A]"
            >
              <Edit3 className="h-3.5 w-3.5" strokeWidth={2.4} />
              <span>编辑</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="删除手账"
              className="cookie-btn-sm flex h-9 w-9 items-center justify-center rounded-full bg-[#FDECE8] text-[#C84A3E]"
            >
              <Trash2 className="h-4 w-4" strokeWidth={2.4} />
            </button>
          </div>
        </div>
      </div>

      {/* 手账纸片主信息卡（温暖奶油花边卡，无生硬黑框） */}
      <div className="relative -mt-4 space-y-6 px-4">
        <ScrapbookCard
          variant={frameVariant}
          tape={tapeVariant}
          tapeSize="sm"
          tapePosition="top-right"
          className="animate-fade-up"
          innerClassName="px-5 py-5"
        >
          <h1 className="text-[21px] font-black leading-snug text-[#4B362A]">
            {event.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] font-bold">
            <button
              type="button"
              onClick={() => onJumpToCalendar(event.startDate)}
              className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FFF2BE] px-3 py-1 font-journal-num text-[#614417]"
            >
              <Calendar className="h-3.5 w-3.5" strokeWidth={2.3} />
              <span>{formatFullDateRange(event.startDate, event.endDate)}</span>
            </button>

            <span className="inline-flex items-center rounded-full border-[1.4px] border-[#E7B5AC] bg-[#FDECE8] px-2.5 py-1 text-[#8E433A]">
              日历标记 · {getShortCalendarLabel(event)}
            </span>

            {event.location && (
              <span className="inline-flex items-center gap-1 rounded-full border-[1.4px] border-[#DFCAB4] bg-[#FFF9EC] px-2.5 py-1 text-[#5B4539]">
                <MapPin className="h-3.5 w-3.5 text-[#E26255]" />
                <span>{event.location}</span>
              </span>
            )}

            {event.sourcePlanId && onJumpToPlan && (
              <button
                type="button"
                onClick={() => onJumpToPlan(event.sourcePlanId!)}
                className="cookie-btn-soft inline-flex items-center gap-1 rounded-full bg-[#FFECC7] px-3 py-1 text-[#5B4124]"
              >
                <ListChecks className="h-3.5 w-3.5 text-[#C86446]" />
                <span>查看关联计划与评价</span>
              </button>
            )}
          </div>

          {event.summary && (
            <div className="mt-4 rounded-[16px] border-[1.5px] border-dashed border-[#DFCBB5] bg-[#FFF9EC] px-4 py-3 text-[13.5px] font-medium leading-relaxed text-[#5C4539]">
              {event.summary}
            </div>
          )}

          {event.content && (
            <div className="mt-4 whitespace-pre-wrap text-[14.5px] leading-[1.85] text-[#4B362A]">
              {event.content}
            </div>
          )}

          {/* 小块作者与编辑记录印记 */}
          <div className="mt-4 border-t border-dashed border-[#E6D6C2] pt-3">
            <AuthorStamp
              createdBy={event.createdBy}
              updatedBy={event.updatedBy}
              createdAt={event.createdAt}
              updatedAt={event.updatedAt}
              currentUserId={currentUserId}
              partnerNickname={partnerNickname}
            />
          </div>
        </ScrapbookCard>

        {/* 照片记录：只框住照片本身，文字作为紧贴照片下方的一个独立小框 */}
        {allMediaIds.length > 0 && (
          <section aria-label="照片记录" className="space-y-4">
            <div className="flex items-center gap-2.5 px-1">
              <span className="text-[13.5px] font-extrabold text-[#4B362A]">
                照片记录 · {allMediaIds.length} 张
              </span>
              <WavyRule color="#DEC7AE" className="h-[9px] flex-1" />
            </div>

            <div className="space-y-6">
              <input
                ref={replaceInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleReplacePhotoFile(e.target.files?.[0])}
              />
              {allMediaIds.map((mid, idx) => {
                const noteText = photoNotes[mid] ?? '';
                const isReplacing = replacingMediaId === mid;
                return (
                  <div key={mid} className="space-y-2.5">
                    {/* 只框住照片的奶油相纸框（右上带换图与删图按钮） */}
                    <div className="relative rounded-[22px] border-[1.8px] border-[#C9AE93] bg-[#FFFDF9] p-2 shadow-[0_4px_0_#E6D3BE,0_8px_18px_rgba(105,76,52,0.07)]">
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="relative block w-full cursor-pointer overflow-hidden rounded-[15px] bg-[#F5EBDC]"
                        aria-label={`第 ${idx + 1} 张照片`}
                      >
                        <EventMediaImage
                          mediaId={mid}
                          variant="full"
                          alt={`照片 ${idx + 1}`}
                          className="max-h-[420px] min-h-[210px] w-full object-cover"
                          compactFallback
                        />
                        <span className="absolute left-2.5 top-2.5 rounded-full border-[1.4px] border-[#C9AE93] bg-[#FFFDF9]/92 px-2.5 py-0.5 font-journal-num text-[11px] font-extrabold text-[#5A4032]">
                          #{idx + 1}
                        </span>
                      </button>

                      <div className="absolute right-4 top-4 flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isReplacing}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTriggerReplacePhoto(mid);
                          }}
                          aria-label={`更换第 ${idx + 1} 张照片`}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border-[1.4px] border-[#C9AE93] bg-[#FFFDF9]/94 px-2.5 text-[11px] font-extrabold text-[#5A4032] shadow-sm transition hover:bg-[#FFE38D] disabled:opacity-60"
                        >
                          <RefreshCw className={`h-3 w-3 ${isReplacing ? 'animate-spin' : ''}`} />
                          <span>{isReplacing ? '更换中' : '换图'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAlsoDeletePhotoNote(true);
                            setPendingDeletePhoto({
                              mediaId: mid,
                              index: idx,
                              hasNote: Boolean(noteText.trim()),
                            });
                          }}
                          aria-label={`删除第 ${idx + 1} 张照片`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-[1.4px] border-[#E7B5AC] bg-[#FDECE8]/95 text-[#C84A3E] shadow-sm transition hover:bg-[#FFA495] hover:text-[#4B362A]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* 照片下方独立的轻巧文字小框（带独立删备注按钮） */}
                    <div className="relative px-1">
                      <ImeSafeTextarea
                        rows={2}
                        value={noteText}
                        onCommit={(text) => handleUpdatePhotoNote(mid, text)}
                        placeholder="写点什么吧"
                        aria-label={`第 ${idx + 1} 张照片备注`}
                        className="w-full resize-none rounded-[14px] border-[1.5px] border-dashed border-[#DEC9B3] bg-[#FFFDF9]/92 px-3.5 py-2 pr-9 text-[13px] font-medium leading-relaxed text-[#4B362A] placeholder-[#B09B8B] shadow-[0_2px_0_#EFE2D2] outline-none transition focus:border-solid focus:border-[#B89878] focus:bg-[#FFFDF9]"
                      />
                      {noteText.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteNoteId(mid)}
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
          </section>
        )}

        {/* 双人点赞与评论互动区 */}
        <section aria-label="点赞与评论">
          <div className="cookie-card-warm rounded-[22px] p-4">
            <InteractionPanel
              likes={event.likes}
              comments={event.comments}
              currentUserId={currentUserId}
              partnerNickname={partnerNickname}
              onToggleLike={() => onToggleLike(event)}
              onAddComment={(text) => onAddComment(event, text)}
              onDeleteComment={(cid) => onDeleteComment(event, cid)}
            />
          </div>
        </section>
      </div>

      {/* 删除确认弹层 */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            className="cookie-card w-full max-w-[320px] rounded-[24px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-black text-[#4B362A]">
              确定删除这篇手账吗？
            </h3>
            <p className="mt-1.5 text-[13px] font-medium text-[#7D6658]">
              删除后事件卡片和日历标记会一起移除，无法撤销。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                先留着
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDelete(event.id);
                }}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 详情页删除单张照片确认弹层 */}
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
                删除后无法撤销。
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
                onClick={handleConfirmDeletePhoto}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 详情页清空单条照片备注确认弹层 */}
      {pendingDeleteNoteId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/48 px-6 backdrop-blur-[2px]"
          onClick={() => setPendingDeleteNoteId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="确认清空照片备注"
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
                onClick={() => setPendingDeleteNoteId(null)}
                className="cookie-btn-soft flex-1 rounded-full bg-[#FFFDF9] py-2 text-[13px] font-extrabold text-[#6B5345]"
              >
                先留着
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePhotoNote}
                className="cookie-btn-sm flex-1 rounded-full bg-[#FFA495] py-2 text-[13px] font-extrabold text-[#4B362A]"
              >
                确认清空
              </button>
            </div>
          </div>
        </div>
      )}

      {lightboxIndex !== null && (
        <PhotoLightbox
          mediaIds={allMediaIds}
          currentIndex={lightboxIndex}
          titles={allMediaIds.map(() => event.title)}
          captions={allMediaIds.map((mid) => photoNotes[mid] ?? '')}
          dates={allMediaIds.map(() =>
            formatFullDateRange(event.startDate, event.endDate),
          )}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </div>
  );
}
