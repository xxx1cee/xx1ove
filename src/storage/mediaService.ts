import { useEffect, useState } from 'react';
import type { MediaAsset, PhotoQualityMode } from '../types/models';
import { createId, db } from './db';

const THUMB_MAX_EDGE = 640;
const THUMB_QUALITY = 0.8;

export const PHOTO_QUALITY_OPTIONS: Array<{
  mode: PhotoQualityMode;
  label: string;
  badge: string;
  desc: string;
  maxEdge: number | null;
  jpegQuality: number;
}> = [
  {
    mode: 'balanced',
    label: '高清平衡',
    badge: '推荐',
    desc: '放大够清楚，存图也省空间',
    maxEdge: 2048,
    jpegQuality: 0.9,
  },
  {
    mode: 'original',
    label: '原图无损',
    badge: '原画质',
    desc: '原图直接保存，会比较占内存',
    maxEdge: null,
    jpegQuality: 1,
  },
  {
    mode: 'compact',
    label: '省空间',
    badge: '轻量',
    desc: '照片多的时候更轻便',
    maxEdge: 1600,
    jpegQuality: 0.84,
  },
];

export function getExtensionForMime(mimeType?: string): string {
  const m = (mimeType || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('avif')) return 'avif';
  if (m.includes('heic') || m.includes('heif')) return 'heic';
  return 'jpg';
}

export function getMimeForExtension(ext: string): string {
  const e = ext.toLowerCase().replace(/^\./, '');
  if (e === 'png') return 'image/png';
  if (e === 'webp') return 'image/webp';
  if (e === 'gif') return 'image/gif';
  if (e === 'avif') return 'image/avif';
  if (e === 'heic' || e === 'heif') return 'image/heic';
  return 'image/jpeg';
}

export async function computeBlobHash(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', buf);
      const arr = new Uint8Array(digest);
      let hex = '';
      for (let i = 0; i < arr.length; i++) {
        hex += arr[i].toString(16).padStart(2, '0');
      }
      return hex;
    } catch {
      // fallback below
    }
  }
  // 轻量级 64-bit 采样哈希兜底（用于无 crypto.subtle 环境）
  const bytes = new Uint8Array(buf);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const step = Math.max(1, Math.floor(bytes.length / 4096));
  for (let i = 0; i < bytes.length; i += step) {
    h1 = Math.imul(h1 ^ bytes[i], 0x01000193);
    h2 = Math.imul(h2 ^ bytes[i], 0x85ebca6b);
  }
  return `fnv_${bytes.length}_${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Image encoding failed'));
      },
      mimeType,
      quality,
    );
  });
}

async function decodeImageSource(
  source: Blob,
): Promise<{
  drawable: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(source);
    return {
      drawable: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    };
  }
  const url = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = url;
    });
    return {
      drawable: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function renderScaledCanvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  maxEdge: number,
): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

/**
 * 单次解码同时生成大图与缩略图（比旧版双次 decode 提速 2~3 倍）：
 * - original 模式：原封不动保存原文件 Blob，仅解码一次生成 640px 缩略图
 * - balanced / compact 模式：先缩放到目标大图，再直接从大图画布二次缩小生成缩略图
 */
async function processImageSingleDecode(
  source: Blob,
  mode: PhotoQualityMode,
): Promise<{
  fullBlob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  mimeType: string;
}> {
  const decoded = await decodeImageSource(source);
  try {
    const { drawable, width: origW, height: origH } = decoded;
    const preset =
      PHOTO_QUALITY_OPTIONS.find((o) => o.mode === mode) ??
      PHOTO_QUALITY_OPTIONS[0];

    if (preset.maxEdge === null) {
      const thumbCanvas = renderScaledCanvas(drawable, origW, origH, THUMB_MAX_EDGE);
      const thumbBlob = await canvasToBlob(thumbCanvas, 'image/jpeg', THUMB_QUALITY);
      return {
        fullBlob: source,
        thumbBlob,
        width: origW,
        height: origH,
        mimeType: source.type || 'image/jpeg',
      };
    }

    const fullCanvas = renderScaledCanvas(drawable, origW, origH, preset.maxEdge);
    const thumbCanvas = renderScaledCanvas(
      fullCanvas,
      fullCanvas.width,
      fullCanvas.height,
      THUMB_MAX_EDGE,
    );

    const [fullBlob, thumbBlob] = await Promise.all([
      canvasToBlob(fullCanvas, 'image/jpeg', preset.jpegQuality),
      canvasToBlob(thumbCanvas, 'image/jpeg', THUMB_QUALITY),
    ]);

    return {
      fullBlob,
      thumbBlob,
      width: fullCanvas.width,
      height: fullCanvas.height,
      mimeType: fullBlob.type || 'image/jpeg',
    };
  } finally {
    decoded.release();
  }
}

export async function getActivePhotoQuality(): Promise<PhotoQualityMode> {
  const row = await db.settings.get('main');
  const q = row?.photoQuality;
  if (q === 'original' || q === 'compact' || q === 'balanced') return q;
  return 'balanced';
}

export async function saveImageBlob(
  source: File | Blob,
  fixedId?: string,
  qualityOverride?: PhotoQualityMode,
): Promise<MediaAsset> {
  const id = fixedId ?? createId('img');
  const mode = qualityOverride ?? (await getActivePhotoQuality());
  const { fullBlob, thumbBlob, width, height, mimeType } =
    await processImageSingleDecode(source, mode);
  const contentHash = await computeBlobHash(fullBlob);

  const asset: MediaAsset = {
    id,
    blob: fullBlob,
    thumbBlob,
    width,
    height,
    mimeType,
    size: fullBlob.size,
    contentHash,
    createdAt: Date.now(),
  };

  await db.media.put(asset);
  notifyMediaSaved(id);
  return asset;
}

/**
 * 并发批量保存照片（默认 3 路并发），严格保持原有选中顺序并回报进度
 */
export async function saveImageBlobsBatch(
  files: File[],
  options?: {
    quality?: PhotoQualityMode;
    concurrency?: number;
    onProgress?: (done: number, total: number) => void;
  },
): Promise<MediaAsset[]> {
  const validFiles = files.filter(
    (f) => !f.type || f.type.startsWith('image/'),
  );
  if (validFiles.length === 0) return [];

  const quality = options?.quality ?? (await getActivePhotoQuality());
  const concurrency = Math.max(1, Math.min(options?.concurrency ?? 3, validFiles.length));
  const results = new Array<MediaAsset>(validFiles.length);
  let nextIndex = 0;
  let completed = 0;

  const worker = async () => {
    while (true) {
      const idx = nextIndex++;
      if (idx >= validFiles.length) break;
      const asset = await saveImageBlob(validFiles[idx], undefined, quality);
      results[idx] = asset;
      completed += 1;
      options?.onProgress?.(completed, validFiles.length);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

export const PREVIEW_ONLY_HASH_MARKER = '__preview_only__';

/**
 * 同步极速预览专用：先将 ~30KB 缩略图立即写入本机让伴侣秒见画面，
 * 等高清原图随后到达时由 saveRestoredMediaBlob 无缝升级替换。
 */
export async function saveFastPreviewMediaBlob(
  id: string,
  thumbBlob: Blob,
  mimeType?: string,
): Promise<boolean> {
  const existing = await db.media.get(id);
  if (existing && existing.contentHash !== PREVIEW_ONLY_HASH_MARKER) {
    return false;
  }
  const normalizedBlob =
    mimeType && thumbBlob.type !== mimeType
      ? new Blob([thumbBlob], { type: mimeType })
      : thumbBlob;
  let width = 640;
  let height = 480;
  try {
    const decoded = await decodeImageSource(normalizedBlob);
    width = decoded.width;
    height = decoded.height;
    decoded.release();
  } catch {
    // 保留默认尺寸兜底
  }
  const asset: MediaAsset = {
    id,
    blob: normalizedBlob,
    thumbBlob: normalizedBlob,
    width,
    height,
    mimeType: normalizedBlob.type || mimeType || 'image/jpeg',
    size: normalizedBlob.size,
    contentHash: PREVIEW_ONLY_HASH_MARKER,
    createdAt: Date.now(),
  };
  await db.media.put(asset);
  notifyMediaSaved(id);
  return true;
}

/**
 * ZIP 恢复与高清同步专用：0 次重压、原封不动保存原 Blob，仅解码一次生成缩略图并计算哈希
 */
export async function saveRestoredMediaBlob(
  id: string,
  blob: Blob,
  mimeType?: string,
): Promise<MediaAsset> {
  const normalizedBlob =
    mimeType && blob.type !== mimeType ? new Blob([blob], { type: mimeType }) : blob;
  const decoded = await decodeImageSource(normalizedBlob);
  let thumbBlob: Blob;
  let width: number;
  let height: number;
  try {
    width = decoded.width;
    height = decoded.height;
    const thumbCanvas = renderScaledCanvas(
      decoded.drawable,
      width,
      height,
      THUMB_MAX_EDGE,
    );
    thumbBlob = await canvasToBlob(thumbCanvas, 'image/jpeg', THUMB_QUALITY);
  } finally {
    decoded.release();
  }

  const contentHash = await computeBlobHash(normalizedBlob);
  const asset: MediaAsset = {
    id,
    blob: normalizedBlob,
    thumbBlob,
    width,
    height,
    mimeType: normalizedBlob.type || mimeType || 'image/jpeg',
    size: normalizedBlob.size,
    contentHash,
    createdAt: Date.now(),
  };
  await db.media.put(asset);
  notifyMediaSaved(id);
  return asset;
}

export async function savePreEncodedMedia(
  id: string,
  fullBlob: Blob,
  thumbBlob: Blob,
  width: number,
  height: number,
): Promise<MediaAsset> {
  const contentHash = await computeBlobHash(fullBlob);
  const asset: MediaAsset = {
    id,
    blob: fullBlob,
    thumbBlob,
    width,
    height,
    mimeType: fullBlob.type || 'image/jpeg',
    size: fullBlob.size,
    contentHash,
    createdAt: Date.now(),
  };
  await db.media.put(asset);
  notifyMediaSaved(id);
  return asset;
}

// 简单内存 ObjectURL 缓存 + 同步落盘订阅通知（文字先到、图片后到时卡片自动无刷新显现）
const urlCache = new Map<string, string>();
const mediaReadyListeners = new Map<string, Set<() => void>>();

function notifyMediaSaved(mediaId: string): void {
  revokeCachedMediaUrl(mediaId);
  const listeners = mediaReadyListeners.get(mediaId);
  if (!listeners) return;
  for (const fn of Array.from(listeners)) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

export function revokeCachedMediaUrl(mediaId: string): void {
  for (const variant of ['thumb', 'full'] as const) {
    const key = `${mediaId}:${variant}`;
    const existing = urlCache.get(key);
    if (existing) {
      URL.revokeObjectURL(existing);
      urlCache.delete(key);
    }
  }
}

export function clearMediaUrlCache(): void {
  for (const url of urlCache.values()) {
    URL.revokeObjectURL(url);
  }
  urlCache.clear();
}

export function useMediaUrl(
  mediaId?: string,
  variant: 'thumb' | 'full' = 'thumb',
): string | null {
  const cacheKey = mediaId ? `${mediaId}:${variant}` : '';
  const [url, setUrl] = useState<string | null>(() =>
    cacheKey ? urlCache.get(cacheKey) ?? null : null,
  );

  useEffect(() => {
    if (!mediaId) {
      setUrl(null);
      return;
    }

    let cancelled = false;
    const loadFromDb = () => {
      const cached = urlCache.get(cacheKey);
      if (cached) {
        if (!cancelled) setUrl(cached);
        return;
      }
      db.media.get(mediaId).then((asset) => {
        if (cancelled || !asset) {
          if (!cancelled) setUrl(null);
          return;
        }
        const targetBlob = variant === 'thumb' ? asset.thumbBlob : asset.blob;
        const objectUrl = URL.createObjectURL(targetBlob);
        urlCache.set(cacheKey, objectUrl);
        setUrl(objectUrl);
      });
    };

    loadFromDb();

    let set = mediaReadyListeners.get(mediaId);
    if (!set) {
      set = new Set();
      mediaReadyListeners.set(mediaId, set);
    }
    set.add(loadFromDb);

    return () => {
      cancelled = true;
      const existing = mediaReadyListeners.get(mediaId);
      if (existing) {
        existing.delete(loadFromDb);
        if (existing.size === 0) {
          mediaReadyListeners.delete(mediaId);
        }
      }
    };
  }, [mediaId, variant, cacheKey]);

  return url;
}
