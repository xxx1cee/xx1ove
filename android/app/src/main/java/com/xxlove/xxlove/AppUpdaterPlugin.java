package com.xxlove.xxlove;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private volatile String lastDownloadedApkPath = null;

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject ret = new JSObject();
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            ret.put("versionCode", versionCode);
            call.resolve(ret);
        } catch (PackageManager.NameNotFoundException e) {
            call.reject("无法读取应用版本号: " + e.getMessage());
        }
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        final String rawUrl = call.getString("url", "").trim();
        final String rawName = call.getString("fileName", "xx1ove-update.apk").trim();
        if (rawUrl.isEmpty() || (!rawUrl.startsWith("https://") && !rawUrl.startsWith("http://"))) {
            call.reject("无效的安装包下载地址");
            return;
        }

        String safeName = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!safeName.toLowerCase().endsWith(".apk")) {
            safeName = safeName + ".apk";
        }
        final String finalName = safeName;

        new Thread(() -> {
            HttpURLConnection conn = null;
            File tmpFile = null;
            try {
                Context ctx = getContext();
                File updatesDir = new File(ctx.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    call.reject("无法创建临时更新目录");
                    return;
                }

                // 清理旧的更新缓存包，避免占用手机存储
                File[] existing = updatesDir.listFiles();
                if (existing != null) {
                    for (File f : existing) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }

                conn = openWithRedirects(rawUrl, 5);
                int status = conn.getResponseCode();
                if (status != HttpURLConnection.HTTP_OK) {
                    call.reject("下载安装包失败，HTTP " + status);
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                tmpFile = new File(updatesDir, finalName + ".part");
                File targetFile = new File(updatesDir, finalName);

                long received = 0L;
                long lastEmitMs = 0L;
                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(tmpFile)) {
                    byte[] buf = new byte[16 * 1024];
                    int read;
                    while ((read = in.read(buf)) != -1) {
                        out.write(buf, 0, read);
                        received += read;
                        long now = System.currentTimeMillis();
                        if (now - lastEmitMs >= 120) {
                            lastEmitMs = now;
                            emitProgress(received, totalBytes);
                        }
                    }
                    out.flush();
                }

                if (received < 100_000L) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                    call.reject("下载的安装包内容不完整，请重试");
                    return;
                }

                if (targetFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    targetFile.delete();
                }
                if (!tmpFile.renameTo(targetFile)) {
                    call.reject("保存安装包失败");
                    return;
                }

                emitProgress(received, totalBytes > 0 ? totalBytes : received);
                lastDownloadedApkPath = targetFile.getAbsolutePath();
                launchInstallerOrRequestPermission(targetFile, call);
            } catch (Exception e) {
                if (tmpFile != null && tmpFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpFile.delete();
                }
                call.reject("下载更新失败: " + (e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()));
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }, "xx1ove-apk-updater").start();
    }

    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        if (lastDownloadedApkPath == null) {
            call.reject("没有已下载的安装包，请重新下载");
            return;
        }
        File file = new File(lastDownloadedApkPath);
        if (!file.exists() || file.length() < 100_000L) {
            call.reject("安装包缓存已过期，请重新下载");
            return;
        }
        launchInstallerOrRequestPermission(file, call);
    }

    private void emitProgress(long receivedBytes, long totalBytes) {
        JSObject data = new JSObject();
        int percent = totalBytes > 0
            ? (int) Math.min(100, Math.round((receivedBytes * 100.0) / totalBytes))
            : -1;
        data.put("percent", percent);
        data.put("receivedBytes", receivedBytes);
        data.put("totalBytes", totalBytes);
        notifyListeners("downloadProgress", data);
    }

    private HttpURLConnection openWithRedirects(String targetUrl, int maxHops) throws Exception {
        String current = targetUrl;
        for (int i = 0; i <= maxHops; i++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(20_000);
            conn.setReadTimeout(60_000);
            conn.setRequestProperty("User-Agent", "xx1ove-android-updater");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.trim().isEmpty()) {
                    throw new IllegalStateException("重定向地址为空");
                }
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            return conn;
        }
        throw new IllegalStateException("下载重定向次数过多");
    }

    private void launchInstallerOrRequestPermission(File apkFile, PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent permIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + ctx.getPackageName())
            );
            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().runOnUiThread(() -> ctx.startActivity(permIntent));
            JSObject ret = new JSObject();
            ret.put("status", "permission_required");
            ret.put("filePath", apkFile.getAbsolutePath());
            call.resolve(ret);
            return;
        }

        Uri contentUri = FileProvider.getUriForFile(
            ctx,
            ctx.getPackageName() + ".fileprovider",
            apkFile
        );
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getActivity().runOnUiThread(() -> ctx.startActivity(installIntent));

        JSObject ret = new JSObject();
        ret.put("status", "installing");
        ret.put("filePath", apkFile.getAbsolutePath());
        call.resolve(ret);
    }
}
