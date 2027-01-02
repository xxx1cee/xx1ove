import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { DEFAULT_CLOUD_SYNC_URL } from './cloudSyncService';

export const BUNDLED_APP_VERSION = '1.0.3';

export interface ReleaseAssetInfo {
  name: string;
  size: number;
  updatedAt: string;
  url: string;
}

export interface AppReleaseInfo {
  tagName: string;
  version: string;
  name: string;
  notes: string;
  publishedAt: string;
  releaseUrl: string;
  apk: ReleaseAssetInfo | null;
  ipa: ReleaseAssetInfo | null;
}

export interface AppUpdateCheckResult {
  currentVersion: string;
  currentVersionCode?: number;
  hasUpdate: boolean;
  latest: AppReleaseInfo;
}

export interface DownloadProgressEvent {
  percent: number;
  receivedBytes: number;
  totalBytes: number;
}

interface NativeAppUpdaterPlugin {
  getAppVersion(): Promise<{ versionName: string; versionCode: number }>;
  downloadAndInstallApk(options: {
    url: string;
    fileName?: string;
  }): Promise<{ status: 'installing' | 'permission_required'; filePath: string }>;
  installDownloadedApk(): Promise<{
    status: 'installing' | 'permission_required';
    filePath: string;
  }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: DownloadProgressEvent) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeAppUpdater = registerPlugin<NativeAppUpdaterPlugin>('AppUpdater');

const DISMISSED_VERSION_KEY = 'xx1ove_dismissed_update_version_v1';

/** 语义化版本号比较：a > b 返回 1，a < b 返回 -1，相等返回 0 */
export function compareSemver(a: string, b: string): number {
  const parse = (raw: string) =>
    raw
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => {
        const parsed = Number.parseInt(n, 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function formatVersionTag(ver: string): string {
  const clean = ver.trim().replace(/^v/i, '');
  return clean ? `v${clean}` : `v${BUNDLED_APP_VERSION}`;
}

export function formatReleaseFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function getRuntimePlatform(): 'android' | 'ios' | 'web' {
  const platform = Capacitor.getPlatform();
  if (platform === 'android' || platform === 'ios') return platform;
  return 'web';
}

export async function getInstalledAppVersion(): Promise<{
  versionName: string;
  versionCode?: number;
}> {
  if (Capacitor.getPlatform() === 'android') {
    try {
      const info = await NativeAppUpdater.getAppVersion();
      if (info?.versionName) {
        return {
          versionName: info.versionName.replace(/^v/i, ''),
          versionCode: info.versionCode,
        };
      }
    } catch {
      // 回退到内置版本号
    }
  }
  return { versionName: BUNDLED_APP_VERSION };
}

export function getDismissedUpdateVersion(): string {
  try {
    return localStorage.getItem(DISMISSED_VERSION_KEY) || '';
  } catch {
    return '';
  }
}

export function markUpdateVersionDismissed(version: string): void {
  try {
    localStorage.setItem(
      DISMISSED_VERSION_KEY,
      version.trim().replace(/^v/i, ''),
    );
  } catch {
    // ignore storage errors
  }
}

export async function checkAppUpdate(
  serverUrl?: string,
  options: { fresh?: boolean } = {},
): Promise<AppUpdateCheckResult> {
  const base = (serverUrl?.trim() || DEFAULT_CLOUD_SYNC_URL).replace(/\/+$/, '');
  const installed = await getInstalledAppVersion();
  const query = options.fresh ? '?fresh=1' : '';

  let res: Response;
  try {
    res = await fetch(`${base}/api/app/latest${query}`, {
      method: 'GET',
      cache: options.fresh ? 'no-store' : 'default',
    });
  } catch {
    throw new Error('暂时无法连接更新服务，请检查网络后再试');
  }

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    latest?: AppReleaseInfo;
  };
  if (!res.ok || !data.latest) {
    throw new Error(data.error || '检查更新失败，请稍后重试');
  }

  const latestVersion = (
    data.latest.version ||
    data.latest.tagName ||
    ''
  ).replace(/^v/i, '');

  const hasUpdate =
    Boolean(latestVersion) &&
    compareSemver(latestVersion, installed.versionName) > 0;

  return {
    currentVersion: installed.versionName,
    currentVersionCode: installed.versionCode,
    hasUpdate,
    latest: {
      ...data.latest,
      version: latestVersion,
    },
  };
}

export async function downloadAndInstallAndroidApk(
  asset: ReleaseAssetInfo,
  onProgress?: (event: DownloadProgressEvent) => void,
): Promise<{ status: 'installing' | 'permission_required'; filePath: string }> {
  let listener: PluginListenerHandle | null = null;
  if (onProgress) {
    listener = await NativeAppUpdater.addListener(
      'downloadProgress',
      onProgress,
    );
  }
  try {
    return await NativeAppUpdater.downloadAndInstallApk({
      url: asset.url,
      fileName: asset.name,
    });
  } finally {
    if (listener) {
      await listener.remove().catch(() => {});
    }
  }
}

export async function retryInstallDownloadedAndroidApk(): Promise<{
  status: 'installing' | 'permission_required';
  filePath: string;
}> {
  return NativeAppUpdater.installDownloadedApk();
}

export function triggerBrowserDownload(url: string, fileName?: string): void {
  const a = document.createElement('a');
  a.href = url;
  if (fileName) a.download = fileName;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
