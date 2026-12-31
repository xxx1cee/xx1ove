import {
  ArrowLeft,
  Calendar,
  Edit3,
  ListChecks,
  MapPin,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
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
import type { JournalEvent } from '../types/models';
import { formatFullDateRange, getShortCalendarLabel } from '../utils/dateUtils';

interface EventDetailPageProps {
  event: JournalEvent;
  onBack: () => void;
  onEdit: (event: JournalEvent) => void;
  onUpdateEvent: (event: JournalEvent) => Promise<void>;
  onDelete: (eventId: string) => Promise<void>;
  onJumpToCalendar: (dateStr: string) => void;
  onJumpToPlan?: (planId: string) => void;
}

export function EventDetailPage({
  event,
  onBack,
  onEdit,
  onUpdateEvent,
  onDelete,
  onJumpToCalendar,
  onJumpToPlan,
}: EventDetailPageProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const coverId = event.coverMediaId ?? event.mediaIds[0];
  const allMediaIds =
    event.mediaIds.length > 0 ? event.mediaIds : coverId ? [coverId] : [];
  const photoNotes = event.photoNotes ?? {};
  const frameVariant = pickFrameVariant(event.id);
  const tapeVariant = pickWashiVariant(event.id);

  const handleUpdatePhotoNote = async (mediaId: string, nextNote: string) => {
    await onUpdateEvent({
      ...event,
      photoNotes: {
        ...photoNotes,
        [mediaId]: nextNote,
      },
      updatedAt: Date.now(),
    });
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
        </ScrapbookCard>

        {/* 照片记录：只框住照片本身，文字作为紧贴照片下方的一个独立小框 */}
        {allMediaIds.length > 0 && (
          <section aria-label="照片记录" className="space-y-4">
            <div className="flex items-center gap-2.5 px-1">
              <span className="text-[13.5px] font-extrabold text-[#4B362A]">
                照片记录（{allMediaIds.length} 张）
              </span>
              <WavyRule color="#DEC7AE" className="h-[9px] flex-1" />
            </div>

            <div className="space-y-6">
              {allMediaIds.map((mid, idx) => (
                <div key={mid} className="space-y-2.5">
                  {/* 只框住照片的奶油相纸框 */}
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
                  </div>

                  {/* 照片下方独立的轻巧文字小框（不被大框包住） */}
                  <div className="px-1">
                    <ImeSafeTextarea
                      rows={2}
                      value={photoNotes[mid] ?? ''}
                      onCommit={(text) => handleUpdatePhotoNote(mid, text)}
                      placeholder="写点什么吧"
                      aria-label={`第 ${idx + 1} 张照片备注`}
                      className="w-full resize-none rounded-[14px] border-[1.5px] border-dashed border-[#DEC9B3] bg-[#FFFDF9]/92 px-3.5 py-2 text-[13px] font-medium leading-relaxed text-[#4B362A] placeholder-[#B09B8B] shadow-[0_2px_0_#EFE2D2] outline-none transition focus:border-solid focus:border-[#B89878] focus:bg-[#FFFDF9]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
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

      {lightboxIndex !== null && (
        <PhotoLightbox
          mediaIds={allMediaIds}
          currentIndex={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </div>
  );
}
