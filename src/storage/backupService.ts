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
import { db, DEFAULT_SETTINGS, normalizeSettings } from './db';
import { clearMediaUrlCache, saveImageBlob } from './mediaService';

interface BackupPayloadV1 {
  version: 1 | 2;
  app: 'xx1ove';
  exportedAt: string;
  settings: AppSettings;
  events: JournalEvent[];
  plans: LovePlan[];
  notes?: QuickNote[];
  letters?: LoveLetter[];
  mediaIds: string[];
}

export async function exportBackupZip(): Promise<{ filename: string; sizeBytes: number }> {
  const [settingsRow, events, plans, notes, letters, mediaList] = await Promise.all([
    db.settings.get('main'),
    db.events.toArray(),
    db.plans.toArray(),
    db.notes.toArray(),
    db.letters.toArray(),
    db.media.toArray(),
  ]);

  const zip = new JSZip();
  const payload: BackupPayloadV1 = {
    version: 2,
    app: 'xx1ove',
    exportedAt: new Date().toISOString(),
    settings: settingsRow ?? DEFAULT_SETTINGS,
    events,
    plans,
    notes,
    letters,
    mediaIds: mediaList.map((m) => m.id),
  };

  zip.file('data.json', JSON.stringify(payload, null, 2));

  const mediaFolder = zip.folder('media');
  if (mediaFolder) {
    for (const asset of mediaList) {
      mediaFolder.file(`${asset.id}.jpg`, asset.blob);
    }
  }

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const filename = `xiaoxiaoshouzhang-backup-${stamp}.zip`;

  if (Capacitor.isNativePlatform()) {
    const base64Data = await zip.generateAsync({
      type: 'base64',
      compression: 'DEFLATE',
      compressionOptions: { level: 5 },
    });
    const written = await Filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: Directory.Cache,
    });
    await Share.share({
      title: '小小手账本地备份',
      text: `小小手账备份包 (${filename})`,
      url: written.uri,
      dialogTitle: '保存或分享小小手账备份包',
    });
    const approxBytes = Math.round((base64Data.length * 3) / 4);
    return { filename, sizeBytes: approxBytes };
  }

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 5 },
  });

  const downloadUrl = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);

  return { filename, sizeBytes: zipBlob.size };
}

export async function importBackupZip(
  file: File,
): Promise<{ eventsCount: number; plansCount: number; mediaCount: number }> {
  const zip = await JSZip.loadAsync(file);
  const dataFile = zip.file('data.json');
  if (!dataFile) {
    throw new Error('备份包缺少 data.json，请确认选择了 xx1ove 导出的 ZIP 文件');
  }

  const rawText = await dataFile.async('string');
  const parsed = JSON.parse(rawText) as Partial<BackupPayloadV1>;
  if (parsed.app !== 'xx1ove' || !Array.isArray(parsed.events) || !Array.isArray(parsed.plans)) {
    throw new Error('备份文件格式不兼容');
  }

  const restoredMediaEntries: Array<{ id: string; blob: Blob }> = [];
  const mediaFiles = zip.folder('media');
  if (mediaFiles) {
    const entries: Array<{ id: string; zipObj: JSZip.JSZipObject }> = [];
    mediaFiles.forEach((relativePath, zipObj) => {
      if (!zipObj.dir && relativePath.endsWith('.jpg')) {
        const id = relativePath.replace(/\.jpg$/, '');
        entries.push({ id, zipObj });
      }
    });
    for (const item of entries) {
      const blob = await item.zipObj.async('blob');
      restoredMediaEntries.push({ id: item.id, blob });
    }
  }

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

      if (parsed.settings) {
        await db.settings.put(
          normalizeSettings({
            ...DEFAULT_SETTINGS,
            ...parsed.settings,
            id: 'main',
            hasSeededDemo: true,
          }),
        );
      }
      if (parsed.events && parsed.events.length > 0) {
        await db.events.bulkPut(parsed.events);
      }
      if (parsed.plans && parsed.plans.length > 0) {
        await db.plans.bulkPut(parsed.plans);
      }
      if (Array.isArray(parsed.notes) && parsed.notes.length > 0) {
        await db.notes.bulkPut(parsed.notes);
      }
      if (Array.isArray(parsed.letters) && parsed.letters.length > 0) {
        await db.letters.bulkPut(parsed.letters);
      }
    },
  );

  // 事务外完成图片解码压缩缩略图再入库
  for (const item of restoredMediaEntries) {
    await saveImageBlob(item.blob, item.id);
  }

  return {
    eventsCount: parsed.events.length,
    plansCount: parsed.plans.length,
    mediaCount: restoredMediaEntries.length,
  };
}
