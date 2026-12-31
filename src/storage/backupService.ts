import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import JSZip from 'jszip';
import type {
  AppSettings,
  JournalEvent,
  LoveLetter,
  LovePlan,
  QuickNote,
} from '../types/models';
import { mergeBackupDatasets } from './backupMerge';
import { db, DEFAULT_SETTINGS, normalizeSettings } from './db';
import {
  clearMediaUrlCache,
  computeBlobHash,
  getExtensionForMime,
  getMimeForExtension,
  saveRestoredMediaBlob,
} from './mediaService';

export type BackupImportMode = 'overwrite' | 'merge';

interface BackupMediaMeta {
  mimeType: string;
  ext: string;
  contentHash?: string;
}

interface BackupPayload {
  version: 1 | 2 | 3;
  app: 'xx1ove';
  exportedAt: string;
  settings: AppSettings;
  events: JournalEvent[];
  plans: LovePlan[];
  notes?: QuickNote[];
  letters?: LoveLetter[];
  mediaIds: string[];
  mediaMeta?: Record<string, BackupMediaMeta>;
}

export interface BackupInspection {
  version: number;
  exportedAt: string;
  journalsCount: number;
  eventsCount: number;
  plansCount: number;
  notesCount: number;
  lettersCount: number;
  mediaCount: number;
  fileSizeBytes: number;
}

export interface BackupExportResult {
  filename: string;
  sizeBytes: number;
  elapsedMs: number;
  eventsCount: number;
  plansCount: number;
  notesCount: number;
  lettersCount: number;
  mediaCount: number;
  blob?: Blob;
}

export interface BackupImportResult {
  mode: BackupImportMode;
  eventsCount: number;
  plansCount: number;
  notesCount: number;
  lettersCount: number;
  mediaCount: number;
  skippedMediaCount: number;
  skippedDuplicates: number;
  elapsedMs: number;
}

function parseMediaEntryFilename(relativePath: string): { id: string; ext: string } | null {
  const m = relativePath.match(/^([^/]+)\.(jpg|jpeg|png|webp|gif|avif|heic|heif)$/i);
  if (!m) return null;
  return { id: m[1], ext: m[2].toLowerCase() };
}

/**
 * 构建完整 ZIP 备份 Blob（照片使用 STORE 零二次压缩，JSON 使用 DEFLATE）
 */
export async function buildBackupZipBlob(): Promise<{
  zipBlob: Blob;
  zip: JSZip;
  filename: string;
  eventsCount: number;
  plansCount: number;
  notesCount: number;
  lettersCount: number;
  mediaCount: number;
  elapsedMs: number;
}> {
  const t0 = performance.now();
  const [settingsRow, events, plans, notes, letters, allMediaList] = await Promise.all([
    db.settings.get('main'),
    db.events.toArray(),
    db.plans.toArray(),
    db.notes.toArray(),
    db.letters.toArray(),
    db.media.toArray(),
  ]);

  const normalizedSettings = normalizeSettings(settingsRow ?? DEFAULT_SETTINGS);

  // 仅打包被事件、计划、随笔或手账封面实际引用的照片，顺手过滤掉草稿取消/换图遗留的孤立缓存图
  const referencedIds = new Set<string>();
  for (const ev of events) {
    if (ev.coverMediaId) referencedIds.add(ev.coverMediaId);
    for (const mid of ev.mediaIds) referencedIds.add(mid);
  }
  for (const p of plans) {
    for (const item of p.items) {
      if (item.photoMediaId) referencedIds.add(item.photoMediaId);
    }
  }
  for (const n of notes) {
    if (n.photoMediaId) referencedIds.add(n.photoMediaId);
  }
  for (const j of normalizedSettings.journals) {
    if (j.coverMediaId) referencedIds.add(j.coverMediaId);
  }

  const mediaList = allMediaList.filter((m) => referencedIds.has(m.id));
  const orphanIds = allMediaList
    .filter((m) => !referencedIds.has(m.id))
    .map((m) => m.id);
  if (orphanIds.length > 0) {
    void db.media.bulkDelete(orphanIds).catch(() => {});
  }

  const mediaMeta: Record<string, BackupMediaMeta> = {};
  const zip = new JSZip();
  const mediaFolder = zip.folder('media');

  for (const asset of mediaList) {
    const ext = getExtensionForMime(asset.mimeType);
    mediaMeta[asset.id] = {
      mimeType: asset.mimeType || 'image/jpeg',
      ext,
      contentHash: asset.contentHash,
    };
    if (mediaFolder) {
      // 图片本身已经是压缩格式，使用 STORE 避免重复压缩浪费 CPU（提速 10 倍）
      mediaFolder.file(`${asset.id}.${ext}`, asset.blob, { compression: 'STORE' });
    }
  }

  const payload: BackupPayload = {
    version: 3,
    app: 'xx1ove',
    exportedAt: new Date().toISOString(),
    settings: normalizedSettings,
    events,
    plans,
    notes,
    letters,
    mediaIds: mediaList.map((m) => m.id),
    mediaMeta,
  };

  zip.file('data.json', JSON.stringify(payload, null, 2), {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const filename = `xx1ove-backup-${stamp}.zip`;

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'STORE',
  });

  return {
    zipBlob,
    zip,
    filename,
    eventsCount: events.length,
    plansCount: plans.length,
    notesCount: notes.length,
    lettersCount: letters.length,
    mediaCount: mediaList.length,
    elapsedMs: Math.round(performance.now() - t0),
  };
}

export async function exportBackupZip(): Promise<BackupExportResult> {
  const built = await buildBackupZipBlob();

  if (Capacitor.isNativePlatform()) {
    const base64Data = await built.zip.generateAsync({
      type: 'base64',
      compression: 'STORE',
    });
    const written = await Filesystem.writeFile({
      path: built.filename,
      data: base64Data,
      directory: Directory.Cache,
    });
    await Share.share({
      title: '小小手账本地备份',
      text: `小小手账备份包 · ${built.filename}`,
      url: written.uri,
      dialogTitle: '保存或分享小小手账备份包',
    });
    return {
      filename: built.filename,
      sizeBytes: built.zipBlob.size,
      elapsedMs: built.elapsedMs,
      eventsCount: built.eventsCount,
      plansCount: built.plansCount,
      notesCount: built.notesCount,
      lettersCount: built.lettersCount,
      mediaCount: built.mediaCount,
    };
  }

  const downloadUrl = URL.createObjectURL(built.zipBlob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = built.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);

  return {
    filename: built.filename,
    sizeBytes: built.zipBlob.size,
    elapsedMs: built.elapsedMs,
    eventsCount: built.eventsCount,
    plansCount: built.plansCount,
    notesCount: built.notesCount,
    lettersCount: built.lettersCount,
    mediaCount: built.mediaCount,
    blob: built.zipBlob,
  };
}

async function parseBackupZip(file: File | Blob): Promise<{
  zip: JSZip;
  parsed: BackupPayload;
  mediaEntries: Array<{ id: string; ext: string; mimeType: string; zipObj: JSZip.JSZipObject }>;
}> {
  const zip = await JSZip.loadAsync(file);
  const dataFile = zip.file('data.json');
  if (!dataFile) {
    throw new Error('备份包缺少 data.json，请确认选择了小小手账导出的 ZIP 文件');
  }

  const rawText = await dataFile.async('string');
  const parsed = JSON.parse(rawText) as Partial<BackupPayload>;
  if (
    parsed.app !== 'xx1ove' ||
    !Array.isArray(parsed.events) ||
    !Array.isArray(parsed.plans)
  ) {
    throw new Error('备份文件格式不兼容');
  }

  const mediaEntries: Array<{
    id: string;
    ext: string;
    mimeType: string;
    zipObj: JSZip.JSZipObject;
  }> = [];
  const mediaFolder = zip.folder('media');
  if (mediaFolder) {
    mediaFolder.forEach((relativePath, zipObj) => {
      if (zipObj.dir) return;
      const info = parseMediaEntryFilename(relativePath);
      if (!info) return;
      const meta = parsed.mediaMeta?.[info.id];
      mediaEntries.push({
        id: info.id,
        ext: info.ext,
        mimeType: meta?.mimeType || getMimeForExtension(info.ext),
        zipObj,
      });
    });
  }

  return {
    zip,
    parsed: {
      version: parsed.version ?? 2,
      app: 'xx1ove',
      exportedAt: parsed.exportedAt ?? new Date().toISOString(),
      settings: normalizeSettings(parsed.settings ?? DEFAULT_SETTINGS),
      events: parsed.events,
      plans: parsed.plans,
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      letters: Array.isArray(parsed.letters) ? parsed.letters : [],
      mediaIds: Array.isArray(parsed.mediaIds) ? parsed.mediaIds : [],
      mediaMeta: parsed.mediaMeta,
    },
    mediaEntries,
  };
}

/**
 * 预览 ZIP 备份包内容（不改动数据库），用于弹窗展示并让用户选择「覆盖」或「合并」
 */
export async function inspectBackupZip(file: File | Blob): Promise<BackupInspection> {
  const { parsed, mediaEntries } = await parseBackupZip(file);
  return {
    version: parsed.version,
    exportedAt: parsed.exportedAt,
    journalsCount: parsed.settings.journals.length,
    eventsCount: parsed.events.length,
    plansCount: parsed.plans.length,
    notesCount: parsed.notes?.length ?? 0,
    lettersCount: parsed.letters?.length ?? 0,
    mediaCount: mediaEntries.length,
    fileSizeBytes: file.size,
  };
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  const limit = Math.max(1, Math.min(concurrency, items.length));
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      await fn(items[idx], idx);
    }
  };
  await Promise.all(Array.from({ length: limit }, () => worker()));
}

/**
 * 导入 ZIP 备份包：
 * - mode = 'overwrite'（默认）：清空后用 ZIP 完整覆盖，0 次照片重压，画质无损
 * - mode = 'merge'：保留本机现有内容，智能去重合并新增记录与照片（相同照片哈希自动复用）
 */
export async function importBackupZip(
  file: File | Blob,
  mode: BackupImportMode = 'overwrite',
  onProgress?: (done: number, total: number) => void,
): Promise<BackupImportResult> {
  const t0 = performance.now();
  const { parsed, mediaEntries } = await parseBackupZip(file);

  if (mode === 'overwrite') {
    const existingSettings = await db.settings.get('main');
    clearMediaUrlCache();

    await db.transaction(
      'rw',
      [db.events, db.plans, db.notes, db.letters, db.media, db.settings],
      async () => {
        await db.events.clear();
        await db.plans.clear();
        await db.notes.clear();
        await db.letters.clear();
        await db.media.clear();

        await db.settings.put(
          normalizeSettings({
            ...DEFAULT_SETTINGS,
            ...parsed.settings,
            photoQuality:
              parsed.settings.photoQuality ??
              existingSettings?.photoQuality ??
              DEFAULT_SETTINGS.photoQuality,
            id: 'main',
            hasSeededDemo: true,
          }),
        );

        if (parsed.events.length > 0) await db.events.bulkPut(parsed.events);
        if (parsed.plans.length > 0) await db.plans.bulkPut(parsed.plans);
        if (parsed.notes && parsed.notes.length > 0) await db.notes.bulkPut(parsed.notes);
        if (parsed.letters && parsed.letters.length > 0) await db.letters.bulkPut(parsed.letters);
      },
    );

    let done = 0;
    await runWithConcurrency(mediaEntries, 4, async (entry) => {
      const rawBlob = await entry.zipObj.async('blob');
      await saveRestoredMediaBlob(entry.id, rawBlob, entry.mimeType);
      done += 1;
      onProgress?.(done, mediaEntries.length);
    });

    return {
      mode: 'overwrite',
      eventsCount: parsed.events.length,
      plansCount: parsed.plans.length,
      notesCount: parsed.notes?.length ?? 0,
      lettersCount: parsed.letters?.length ?? 0,
      mediaCount: mediaEntries.length,
      skippedMediaCount: 0,
      skippedDuplicates: 0,
      elapsedMs: Math.round(performance.now() - t0),
    };
  }

  // ===== mode === 'merge'：增量去重合并 =====
  const [localSettings, localEvents, localPlans, localNotes, localLetters, localMedia] =
    await Promise.all([
      db.settings.get('main'),
      db.events.toArray(),
      db.plans.toArray(),
      db.notes.toArray(),
      db.letters.toArray(),
      db.media.toArray(),
    ]);

  const existingMediaById = new Set<string>();
  const existingMediaByHash = new Map<string, string>();
  for (const m of localMedia) {
    existingMediaById.add(m.id);
    const hash = m.contentHash ?? (await computeBlobHash(m.blob));
    if (!existingMediaByHash.has(hash)) {
      existingMediaByHash.set(hash, m.id);
    }
  }

  const mediaIdRemap = new Map<string, string>();
  const mediaToRestore: Array<{ id: string; blob: Blob; mimeType: string }> = [];
  let skippedMediaCount = 0;

  for (const entry of mediaEntries) {
    if (existingMediaById.has(entry.id)) {
      skippedMediaCount += 1;
      continue;
    }
    const metaHash = parsed.mediaMeta?.[entry.id]?.contentHash;
    if (metaHash && existingMediaByHash.has(metaHash)) {
      mediaIdRemap.set(entry.id, existingMediaByHash.get(metaHash)!);
      skippedMediaCount += 1;
      continue;
    }
    const rawBlob = await entry.zipObj.async('blob');
    const hash = await computeBlobHash(rawBlob);
    if (existingMediaByHash.has(hash)) {
      mediaIdRemap.set(entry.id, existingMediaByHash.get(hash)!);
      skippedMediaCount += 1;
      continue;
    }
    existingMediaById.add(entry.id);
    existingMediaByHash.set(hash, entry.id);
    mediaToRestore.push({ id: entry.id, blob: rawBlob, mimeType: entry.mimeType });
  }

  let done = 0;
  await runWithConcurrency(mediaToRestore, 4, async (item) => {
    await saveRestoredMediaBlob(item.id, item.blob, item.mimeType);
    done += 1;
    onProgress?.(done, mediaToRestore.length);
  });

  const mergeRes = mergeBackupDatasets(
    {
      settings: normalizeSettings(localSettings ?? DEFAULT_SETTINGS),
      events: localEvents,
      plans: localPlans,
      notes: localNotes,
      letters: localLetters,
    },
    {
      settings: parsed.settings,
      events: parsed.events,
      plans: parsed.plans,
      notes: parsed.notes ?? [],
      letters: parsed.letters ?? [],
    },
    mediaIdRemap,
  );

  await db.transaction(
    'rw',
    [db.events, db.plans, db.notes, db.letters, db.settings],
    async () => {
      await db.settings.put(mergeRes.merged.settings);
      if (mergeRes.merged.events.length > 0) await db.events.bulkPut(mergeRes.merged.events);
      if (mergeRes.merged.plans.length > 0) await db.plans.bulkPut(mergeRes.merged.plans);
      if (mergeRes.merged.notes.length > 0) await db.notes.bulkPut(mergeRes.merged.notes);
      if (mergeRes.merged.letters.length > 0) await db.letters.bulkPut(mergeRes.merged.letters);
    },
  );

  return {
    mode: 'merge',
    eventsCount: mergeRes.merged.events.length,
    plansCount: mergeRes.merged.plans.length,
    notesCount: mergeRes.merged.notes.length,
    lettersCount: mergeRes.merged.letters.length,
    mediaCount: mediaToRestore.length,
    skippedMediaCount,
    skippedDuplicates: mergeRes.skippedDuplicates,
    elapsedMs: Math.round(performance.now() - t0),
  };
}
