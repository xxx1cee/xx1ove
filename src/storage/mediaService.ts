import { useEffect, useState } from 'react';
import type { MediaAsset } from '../types/models';
import { createId, db } from './db';

const FULL_MAX_EDGE = 1600;
const THUMB_MAX_EDGE = 640;

async function decodeImageToCanvas(
  source: Blob,
  maxEdge: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(source);
  try {
    const origW = bitmap.width;
    const origH = bitmap.height;
    const scale = Math.min(1, maxEdge / Math.max(origW, origH));
    const width = Math.max(1, Math.round(origW * scale));
    const height = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Image compression failed'));
        },
        'image/jpeg',
        maxEdge <= THUMB_MAX_EDGE ? 0.78 : 0.86,
      );
    });

    return { blob, width: origW, height: origH };
  } finally {
    bitmap.close();
  }
}

export async function saveImageBlob(
  source: File | Blob,
  fixedId?: string,
): Promise<MediaAsset> {
  const id = fixedId ?? createId('img');
  const full = await decodeImageToCanvas(source, FULL_MAX_EDGE);
  const thumb = await decodeImageToCanvas(source, THUMB_MAX_EDGE);

  const asset: MediaAsset = {
    id,
    blob: full.blob,
    thumbBlob: thumb.blob,
    width: full.width,
    height: full.height,
    mimeType: full.blob.type || 'image/jpeg',
    size: full.blob.size,
    createdAt: Date.now(),
  };

  await db.media.put(asset);
  return asset;
}

export async function savePreEncodedMedia(
  id: string,
  fullBlob: Blob,
  thumbBlob: Blob,
  width: number,
  height: number,
): Promise<MediaAsset> {
  const asset: MediaAsset = {
    id,
    blob: fullBlob,
    thumbBlob,
    width,
    height,
    mimeType: fullBlob.type || 'image/jpeg',
    size: fullBlob.size,
    createdAt: Date.now(),
  };
  await db.media.put(asset);
  return asset;
}

// 简单内存 ObjectURL 缓存，减少切换日历/滚动卡片时的闪烁
const urlCache = new Map<string, string>();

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

    const cached = urlCache.get(cacheKey);
    if (cached) {
      setUrl(cached);
      return;
    }

    let cancelled = false;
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

    return () => {
      cancelled = true;
    };
  }, [mediaId, variant, cacheKey]);

  return url;
}
