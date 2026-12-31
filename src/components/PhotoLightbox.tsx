import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect } from 'react';
import { useMediaUrl } from '../storage/mediaService';

interface PhotoLightboxProps {
  mediaIds: string[];
  currentIndex: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

export function PhotoLightbox({
  mediaIds,
  currentIndex,
  onIndexChange,
  onClose,
}: PhotoLightboxProps) {
  const mediaId = mediaIds[currentIndex];
  const url = useMediaUrl(mediaId, 'full');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && mediaIds.length > 1) {
        onIndexChange((currentIndex - 1 + mediaIds.length) % mediaIds.length);
      }
      if (e.key === 'ArrowRight' && mediaIds.length > 1) {
        onIndexChange((currentIndex + 1) % mediaIds.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [currentIndex, mediaIds.length, onClose, onIndexChange]);

  if (!mediaId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#231B17]/92 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="照片大图预览"
    >
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-safe">
        <span className="rounded-full bg-white/12 px-3 py-1 text-xs text-white/85">
          {currentIndex + 1} / {mediaIds.length}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭预览"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/14 text-white transition hover:bg-white/24"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div
        className="relative flex max-h-[82vh] w-full max-w-[430px] items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {url ? (
          <img
            src={url}
            alt="手账照片预览"
            className="max-h-[80vh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        ) : (
          <div className="h-64 w-64 animate-pulse rounded-2xl bg-white/10" />
        )}

        {mediaIds.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                onIndexChange((currentIndex - 1 + mediaIds.length) % mediaIds.length)
              }
              aria-label="上一张"
              className="absolute left-1 flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/55"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onIndexChange((currentIndex + 1) % mediaIds.length)}
              aria-label="下一张"
              className="absolute right-1 flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/55"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
