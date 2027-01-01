import { Check, Copy, Download, ExternalLink, RefreshCw, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  downloadAndInstallAndroidApk,
  formatReleaseFileSize,
  formatVersionTag,
  getRuntimePlatform,
  markUpdateVersionDismissed,
  retryInstallDownloadedAndroidApk,
  triggerBrowserDownload,
  type AppUpdateCheckResult,
  type DownloadProgressEvent,
} from '../storage/appUpdateService';

interface AppUpdateModalProps {
  result: AppUpdateCheckResult;
  onClose: () => void;
}

function parseNotesLines(notes: string): string[] {
  return notes
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^#{1,6}\s*/, '')
        .replace(/^[-*]\s+/, '· ')
        .replace(/\*\*/g, '')
        .trim(),
    )
    .filter((line) => line.length > 0 && !line.startsWith('小小手账 v'))
    .slice(0, 8);
}

export function AppUpdateModal({ result, onClose }: AppUpdateModalProps) {
  const platform = getRuntimePlatform();
  const { latest, currentVersion } = result;
  const noteLines = useMemo(() => parseNotesLines(latest.notes), [latest.notes]);

  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<DownloadProgressEvent | null>(null);
  const [installPhase, setInstallPhase] = useState<
    'idle' | 'permission_required' | 'installing'
  >('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');

  const handleDismiss = () => {
    if (downloading) return;
    markUpdateVersionDismissed(latest.version);
    onClose();
  };

  const handleAndroidInstall = async () => {
    if (!latest.apk) {
      setErrorMsg('当前版本未找到 Android 安装包');
      return;
    }
    setDownloading(true);
    setErrorMsg('');
    setInstallPhase('idle');
    setProgress({ percent: 0, receivedBytes: 0, totalBytes: latest.apk.size });
    try {
      const res = await downloadAndInstallAndroidApk(latest.apk, (evt) => {
        setProgress(evt);
      });
      setInstallPhase(res.status);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '下载安装包失败');
    } finally {
      setDownloading(false);
    }
  };

  const handleRetryAndroidInstall = async () => {
    setErrorMsg('');
    try {
      const res = await retryInstallDownloadedAndroidApk();
      setInstallPhase(res.status);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '调起安装失败');
    }
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedMsg('已复制免代理下载链接');
    } catch {
      setCopiedMsg('复制失败，请直接点击下载');
    }
    window.setTimeout(() => setCopiedMsg(''), 2500);
  };

  const pct =
    progress && progress.percent >= 0
      ? Math.min(100, Math.max(0, progress.percent))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#33241B]/52 px-5 backdrop-blur-[2px]"
      onClick={handleDismiss}
      role="dialog"
      aria-modal="true"
      aria-label="发现新版本"
    >
      <div
        className="cookie-card animate-fade-up w-full max-w-[350px] overflow-hidden rounded-[26px] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="./icon-192.png"
              alt="小小手账"
              className="h-11 w-11 shrink-0 rounded-[14px] border-[1.6px] border-[#5A4032] bg-[#FFF8EB] object-cover"
            />
            <div>
              <h3 className="text-[16px] font-black text-[#4B362A]">
                发现新版本
              </h3>
              <div className="mt-0.5 flex items-center gap-1.5 font-journal-num text-[12px] font-extrabold text-[#8A7060]">
                <span>{formatVersionTag(currentVersion)}</span>
                <span>→</span>
                <span className="rounded-full bg-[#FFE38D] px-2 py-0.5 text-[#4B362A]">
                  {formatVersionTag(latest.version)}
                </span>
              </div>
            </div>
          </div>
          {!downloading && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="关闭"
              className="cookie-btn-soft flex h-8 w-8 items-center justify-center rounded-full bg-[#FFFDF9] text-[#6B5345]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {noteLines.length > 0 && (
          <div className="mt-3.5 max-h-[180px] space-y-1 overflow-y-auto rounded-[16px] border border-dashed border-[#DFCAB4] bg-[#FFF9EC] px-3.5 py-2.5 text-[12px] font-medium leading-relaxed text-[#5F483B]">
            {noteLines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>
        )}

        {/* 下载进度条 */}
        {downloading && (
          <div className="mt-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[12px] font-extrabold text-[#4B362A]">
              <span>正在下载安装包...</span>
              <span className="font-journal-num">
                {progress && progress.percent >= 0 ? `${pct}%` : '下载中'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#DFCAB4] bg-[#FAF1E4]">
              <div
                className="h-full rounded-full bg-[#FFA495] transition-all duration-200"
                style={{ width: `${Math.max(8, pct)}%` }}
              />
            </div>
            {progress && progress.receivedBytes > 0 && (
              <div className="text-right font-journal-num text-[11px] font-bold text-[#8A7060]">
                {formatReleaseFileSize(progress.receivedBytes)}
                {progress.totalBytes > 0
                  ? ` / ${formatReleaseFileSize(progress.totalBytes)}`
                  : ''}
              </div>
            )}
          </div>
        )}

        {installPhase === 'permission_required' && (
          <div className="mt-3 rounded-[14px] border border-[#E4BA4E] bg-[#FFF4CC] px-3.5 py-2.5 text-[12px] font-bold leading-relaxed text-[#6E4D14]">
            安装包已下载完成。请在系统设置中允许「小小手账」安装应用，返回后点击下方「立即安装」。
          </div>
        )}

        {installPhase === 'installing' && (
          <div className="mt-3 flex items-center gap-1.5 rounded-[14px] bg-[#DFF3E2] px-3.5 py-2 text-[12px] font-extrabold text-[#2F6638]">
            <Check className="h-4 w-4 shrink-0" />
            <span>已调起系统安装界面，覆盖安装不会清除本机手账数据。</span>
          </div>
        )}

        {copiedMsg && (
          <div className="mt-3 rounded-[12px] bg-[#FFF4CC] px-3 py-1.5 text-center text-[12px] font-extrabold text-[#6E4D14]">
            {copiedMsg}
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 text-[12px] font-extrabold text-[#C84A3E]">
            {errorMsg}
          </div>
        )}

        {/* 操作按钮区：按 Android / iOS / Web 分别给出最佳更新方式 */}
        <div className="mt-4 space-y-2">
          {platform === 'android' && (
            <>
              {installPhase === 'permission_required' ? (
                <button
                  type="button"
                  onClick={handleRetryAndroidInstall}
                  className="cookie-btn-sm flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A]"
                >
                  <Download className="h-4 w-4" />
                  <span>已开启权限，立即安装</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={downloading || !latest.apk}
                  onClick={handleAndroidInstall}
                  className="cookie-btn-sm flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A] disabled:opacity-60"
                >
                  {downloading ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>
                    {downloading
                      ? '正在下载...'
                      : latest.apk
                        ? `下载并安装 · ${formatReleaseFileSize(latest.apk.size)}`
                        : '暂无 Android 安装包'}
                  </span>
                </button>
              )}
            </>
          )}

          {platform === 'ios' && latest.ipa && (
            <>
              <button
                type="button"
                onClick={() => triggerBrowserDownload(latest.ipa!.url, latest.ipa!.name)}
                className="cookie-btn-sm flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A]"
              >
                <Download className="h-4 w-4" />
                <span>下载新版 IPA · {formatReleaseFileSize(latest.ipa.size)}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopyUrl(latest.ipa!.url)}
                className="cookie-btn-soft flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>复制 IPA 链接供 iloader 导入</span>
              </button>
            </>
          )}

          {platform === 'web' && (
            <div className="space-y-2">
              {latest.apk && (
                <button
                  type="button"
                  onClick={() => triggerBrowserDownload(latest.apk!.url, latest.apk!.name)}
                  className="cookie-btn-sm flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFA495] py-2.5 text-[13px] font-extrabold text-[#4B362A]"
                >
                  <Download className="h-4 w-4" />
                  <span>下载 Android APK · {formatReleaseFileSize(latest.apk.size)}</span>
                </button>
              )}
              {latest.ipa && (
                <button
                  type="button"
                  onClick={() => triggerBrowserDownload(latest.ipa!.url, latest.ipa!.name)}
                  className="cookie-btn-soft flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FFE38D] py-2 text-[12.5px] font-extrabold text-[#4B362A]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>下载 iOS IPA · {formatReleaseFileSize(latest.ipa.size)}</span>
                </button>
              )}
            </div>
          )}

          {!downloading && (
            <button
              type="button"
              onClick={handleDismiss}
              className="cookie-btn-soft w-full rounded-full bg-[#FFFDF9] py-2 text-[12.5px] font-extrabold text-[#7A6152]"
            >
              稍后再说
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
