import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Frame,
  Maximize2,
  Share2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { db } from '../storage/db';
import { getExtensionForMime, useMediaUrl } from '../storage/mediaService';

interface PhotoLightboxProps {
  mediaIds: string[];
  currentIndex: number;
  captions?: string[];
  titles?: string[];
  dates?: string[];
  actionLabel?: string;
  onAction?: (index: number) => void;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

type ViewerStyle = 'frame' | 'fullscreen';

function getTouchDistance(touches: React.TouchList): number {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

export function PhotoLightbox({
  mediaIds,
  currentIndex,
  captions,
  titles,
  dates,
  actionLabel,
  onAction,
  onIndexChange,
  onClose,
}: PhotoLightboxProps) {
  const mediaId = mediaIds[currentIndex];
  const url = useMediaUrl(mediaId, 'full');

  // 默认相纸边框样式，一眼就能看到下方备注
  const [viewerStyle, setViewerStyle] = useState<ViewerStyle>('frame');
  const [showHud, setShowHud] = useState(true);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragDelta, setDragDelta] = useState({ x: 0, y: 0 });
  const [actionToast, setActionToast] = useState('');
  const [sharing, setSharing] = useState(false);

  const gestureRef = useRef<{
    mode: 'none' | 'swipe' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    pinchStartDist: number;
    pinchStartScale: number;
    moved: boolean;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    pinchStartDist: 0,
    pinchStartScale: 1,
    moved: false,
  });

  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragDelta({ x: 0, y: 0 });
  }, [currentIndex, viewerStyle]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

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

  const currentCaption = captions?.[currentIndex]?.trim() ?? '';
  const currentTitle = titles?.[currentIndex]?.trim() ?? '';
  const currentDate = dates?.[currentIndex]?.trim() ?? '';

  const showNotice = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => setActionToast(''), 2800);
  };

  const handleOpenWithOtherApp = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const asset = await db.media.get(mediaId);
      if (!asset) {
        showNotice('未找到原图文件');
        return;
      }
      const ext = getExtensionForMime(asset.mimeType);
      const filename = `xx1ove-${mediaId}.${ext}`;

      if (Capacitor.isNativePlatform()) {
        const base64 = await blobToBase64(asset.blob);
        const written = await Filesystem.writeFile({
          path: filename,
          data: base64,
          directory: Directory.Cache,
        });
        await Share.share({
          title: currentTitle || '小小手账照片',
          text: currentCaption || undefined,
          url: written.uri,
          files: [written.uri],
          dialogTitle: '用其他应用打开或分享',
        });
        return;
      }

      const file = new File([asset.blob], filename, {
        type: asset.mimeType || 'image/jpeg',
      });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: currentTitle || '小小手账照片',
          text: currentCaption || undefined,
          files: [file],
        });
        return;
      }

      const dlUrl = URL.createObjectURL(asset.blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      showNotice(`已导出 ${filename}`);
    } catch (err) {
      if (err instanceof Error && /cancel|abort/i.test(err.message)) {
        return;
      }
      showNotice('打开系统分享失败');
    } finally {
      setSharing(false);
    }
  };

  const handleSaveToLocalFile = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const asset = await db.media.get(mediaId);
      if (!asset) {
        showNotice('未找到原图文件');
        return;
      }
      const ext = getExtensionForMime(asset.mimeType);
      const filename = `xx1ove-${mediaId}.${ext}`;

      if (Capacitor.isNativePlatform()) {
        const base64 = await blobToBase64(asset.blob);
        const relPath = `小小手账/photos/${filename}`;
        await Filesystem.writeFile({
          path: relPath,
          data: base64,
          directory: Directory.Documents,
          recursive: true,
        });
        showNotice(`已存至 Documents/${relPath}`);
        return;
      }

      const dlUrl = URL.createObjectURL(asset.blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      showNotice(`已保存到下载目录 · ${filename}`);
    } catch {
      showNotice('保存照片失败');
    } finally {
      setSharing(false);
    }
  };

  const goPrev = () => {
    if (mediaIds.length <= 1) return;
    onIndexChange((currentIndex - 1 + mediaIds.length) % mediaIds.length);
  };

  const goNext = () => {
    if (mediaIds.length <= 1) return;
    onIndexChange((currentIndex + 1) % mediaIds.length);
  };

  const handleToggleDoubleTapZoom = () => {
    if (scale > 1.05) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    } else {
      setScale(2.35);
      setOffset({ x: 0, y: 0 });
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      gestureRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        startOffsetX: offset.x,
        startOffsetY: offset.y,
        pinchStartDist: getTouchDistance(e.touches),
        pinchStartScale: scale,
        moved: true,
      };
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      gestureRef.current = {
        mode: scale > 1.05 ? 'pan' : 'swipe',
        startX: t.clientX,
        startY: t.clientY,
        startOffsetX: offset.x,
        startOffsetY: offset.y,
        pinchStartDist: 0,
        pinchStartScale: scale,
        moved: false,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (g.mode === 'pinch' && e.touches.length === 2 && g.pinchStartDist > 0) {
      const dist = getTouchDistance(e.touches);
      const nextScale = Math.min(4, Math.max(1, (g.pinchStartScale * dist) / g.pinchStartDist));
      setScale(nextScale);
      if (nextScale <= 1.02) {
        setOffset({ x: 0, y: 0 });
      }
      g.moved = true;
      return;
    }

    if (e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - g.startX;
    const dy = e.touches[0].clientY - g.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      g.moved = true;
    }

    if (g.mode === 'pan') {
      const maxX = Math.max(120, (window.innerWidth * (scale - 1)) / 2 + 40);
      const maxY = Math.max(120, (window.innerHeight * (scale - 1)) / 2 + 40);
      setOffset({
        x: Math.max(-maxX, Math.min(maxX, g.startOffsetX + dx)),
        y: Math.max(-maxY, Math.min(maxY, g.startOffsetY + dy)),
      });
    } else if (g.mode === 'swipe') {
      setDragDelta({ x: dx, y: dy });
    }
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    if (g.mode === 'swipe') {
      if (mediaIds.length > 1 && Math.abs(dragDelta.x) > 52 && Math.abs(dragDelta.x) > Math.abs(dragDelta.y)) {
        if (dragDelta.x < 0) goNext();
        else goPrev();
      } else if (dragDelta.y > 96 && Math.abs(dragDelta.y) > Math.abs(dragDelta.x) * 1.4) {
        onClose();
        return;
      }
      setDragDelta({ x: 0, y: 0 });
    } else if (g.mode === 'pinch' && scale < 1.08) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    }

    if (!g.moved) {
      const now = Date.now();
      if (now - lastTapRef.current < 260) {
        if (singleTapTimerRef.current) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        lastTapRef.current = 0;
        handleToggleDoubleTapZoom();
      } else {
        lastTapRef.current = now;
        singleTapTimerRef.current = window.setTimeout(() => {
          setShowHud((v) => !v);
          singleTapTimerRef.current = null;
        }, 260);
      }
    }

    gestureRef.current.mode = 'none';
  };

  const handleDesktopClick = (e: React.MouseEvent) => {
    if ('ontouchstart' in window && e.detail === 0) return;
    if (e.detail === 2) {
      handleToggleDoubleTapZoom();
    } else {
      setShowHud((v) => !v);
    }
  };

  const dismissOpacity =
    dragDelta.y > 0 && Math.abs(dragDelta.y) > Math.abs(dragDelta.x)
      ? Math.max(0.45, 1 - dragDelta.y / 360)
      : 1;

  return (
    <div
      className={`fixed inset-0 z-50 flex select-none flex-col items-center justify-center overflow-hidden touch-none transition-colors duration-200 ${
        viewerStyle === 'frame' ? 'bg-[#261D17]/95' : 'bg-black'
      }`}
      style={{ opacity: dismissOpacity }}
      role="dialog"
      aria-modal="true"
      aria-label="照片查看"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* 顶部浮层 */}
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        className={`pointer-events-auto absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/55 to-transparent px-4 pb-5 pt-safe transition-opacity duration-200 ${
          showHud ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-black/42 px-3 py-1 font-journal-num text-[12px] font-bold text-white/92 backdrop-blur-md">
            {currentIndex + 1} / {mediaIds.length}
          </span>
          {currentDate && (
            <span className="rounded-full bg-black/35 px-2.5 py-1 font-journal-num text-[11px] font-semibold text-white/80 backdrop-blur-md">
              {currentDate}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={sharing}
            onClick={handleOpenWithOtherApp}
            aria-label="用其他应用打开或分享"
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-full bg-black/45 px-2.5 text-[11.5px] font-bold text-white/92 backdrop-blur-md transition hover:bg-black/65 disabled:opacity-50"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>分享</span>
          </button>

          <button
            type="button"
            disabled={sharing}
            onClick={handleSaveToLocalFile}
            aria-label="保存照片到本地文件"
            className="flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white/92 backdrop-blur-md transition hover:bg-black/65 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              setViewerStyle((prev) =>
                prev === 'frame' ? 'fullscreen' : 'frame',
              )
            }
            aria-label={viewerStyle === 'frame' ? '切换全屏原图' : '切换相纸边框'}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-full bg-black/45 px-2.5 text-[11.5px] font-bold text-white/92 backdrop-blur-md transition hover:bg-black/65"
          >
            {viewerStyle === 'frame' ? (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                <span>全屏</span>
              </>
            ) : (
              <>
                <Frame className="h-3.5 w-3.5" />
                <span>相纸框</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭预览"
            className="flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:bg-black/65"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* 轻提示条 */}
      {actionToast && (
        <div className="pointer-events-none absolute top-16 z-30 rounded-full bg-[#FFF4C9] px-4 py-1.5 text-[12px] font-extrabold text-[#4B362A] shadow-lg">
          {actionToast}
        </div>
      )}

      {/* 主图画布：默认相纸框 OR 纯全屏原图 */}
      <div
        onClick={handleDesktopClick}
        className={`relative flex h-dvh w-screen items-center justify-center ${
          viewerStyle === 'frame' ? 'px-5 py-16' : 'p-0'
        }`}
      >
        {url ? (
          viewerStyle === 'frame' ? (
            <div
              style={{
                transform: `translate3d(${offset.x + dragDelta.x}px, ${offset.y + dragDelta.y}px, 0) scale(${scale})`,
                transition: gestureRef.current.mode === 'none' ? 'transform 0.18s ease-out' : 'none',
              }}
              className="max-h-[80dvh] max-w-[92vw] rounded-[22px] border-[2px] border-[#E0CAB2] bg-[#FFFDF9] p-2.5 pb-4 shadow-[0_14px_40px_rgba(0,0,0,0.45)] will-change-transform"
            >
              <img
                src={url}
                alt={currentTitle || '手账照片'}
                draggable={false}
                className="max-h-[65dvh] max-w-full rounded-[14px] object-contain"
              />
              {(currentTitle || currentCaption || currentDate) && (
                <div className="mt-2.5 flex items-baseline justify-between gap-2 px-1">
                  <p className="line-clamp-3 flex-1 text-[12.5px] font-bold leading-relaxed text-[#4B362A]">
                    {currentCaption || currentTitle}
                  </p>
                  {currentDate && (
                    <span className="shrink-0 font-journal-num text-[10.5px] font-extrabold text-[#9A8170]">
                      {currentDate}
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <img
              src={url}
              alt={currentTitle || '手账原图'}
              draggable={false}
              style={{
                transform: `translate3d(${offset.x + dragDelta.x}px, ${offset.y + dragDelta.y}px, 0) scale(${scale})`,
                transition: gestureRef.current.mode === 'none' ? 'transform 0.18s ease-out' : 'none',
              }}
              className="max-h-dvh max-w-full object-contain will-change-transform"
            />
          )
        ) : (
          <div className="h-60 w-60 animate-pulse rounded-2xl bg-white/10" />
        )}

        {mediaIds.length > 1 && showHud && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="上一张"
              className="absolute left-3 hidden h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/65 sm:flex"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="下一张"
              className="absolute right-3 hidden h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/65 sm:flex"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* 底部动作栏 */}
      {(viewerStyle === 'fullscreen' && (currentTitle || currentCaption || (actionLabel && onAction))) ||
      (viewerStyle === 'frame' && actionLabel && onAction) ? (
        <div
          onClick={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          className={`pointer-events-auto absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/72 via-black/38 to-transparent px-4 pt-8 pb-safe transition-opacity duration-200 ${
            showHud ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <div className="mx-auto flex max-w-[430px] items-end justify-between gap-3 pb-1">
            {viewerStyle === 'fullscreen' ? (
              <div className="min-w-0 flex-1 text-white">
                {currentTitle && (
                  <div className="truncate text-[13.5px] font-extrabold text-white/95">
                    {currentTitle}
                  </div>
                )}
                {currentCaption && (
                  <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-white/82">
                    {currentCaption}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex-1" />
            )}

            {actionLabel && onAction && (
              <button
                type="button"
                onClick={() => onAction(currentIndex)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#FFA495] px-3.5 py-1.5 text-[12px] font-extrabold text-[#4B362A] shadow-md transition active:scale-95"
              >
                <span>{actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.6} />
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
