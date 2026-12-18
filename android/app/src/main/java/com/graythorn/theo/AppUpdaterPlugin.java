package com.graythorn.theo;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final int MAX_BYTES = 128 * 1024 * 1024;
    private final AtomicBoolean busy = new AtomicBoolean();

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O
            || getContext().getPackageManager().canRequestPackageInstalls();
    }

    @SuppressWarnings("deprecation")
    private static long versionCode(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            JSObject result = new JSObject();
            result.put("versionName", info.versionName);
            result.put("versionCode", versionCode(info));
            result.put("canInstallPackages", canInstall());
            call.resolve(result);
        } catch (PackageManager.NameNotFoundException | SecurityException e) {
            call.reject("无法读取应用版本");
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        prepare(call, true);
    }

    @PluginMethod
    public void installPending(PluginCall call) {
        prepare(call, false);
    }

    private void prepare(PluginCall call, boolean download) {
        String expected = call.getString("sha256", "");
        if (!expected.matches("[a-f0-9]{64}")) {
            call.reject("缺少有效的安装包校验值，请重新检查更新");
            return;
        }
        if (!busy.compareAndSet(false, true)) {
            call.reject("正在处理安装包，请稍候");
            return;
        }
        new Thread(() -> {
            File dir = new File(getContext().getCacheDir(), "updates");
            File apk = new File(dir, "theo.apk");
            try {
                if (download) {
                    if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException();
                    downloadApk(call, apk);
                }
                if (!apk.isFile()) throw new UpdateException("安装包已失效，请重新下载");
                // Check again when returning from system settings, including after activity recreation.
                verifyApk(apk, expected, call.getInt("versionCode", 0));
                getBridge().executeOnMainThread(() -> launchInstaller(call, apk));
            } catch (UpdateException e) {
                call.reject(e.getMessage());
            } catch (Exception e) {
                call.reject("无法获取或验证安装包，请检查网络和可用空间后重试");
            } finally {
                busy.set(false);
            }
        }, "TheoUpdate").start();
    }

    private void downloadApk(PluginCall call, File apk) throws IOException, UpdateException {
        URL url = new URL(call.getString("url", ""));
        String token = call.getString("authToken", "");
        if (!("https".equals(url.getProtocol()) || "http".equals(url.getProtocol()))
                || url.getUserInfo() != null || !url.getPath().matches("/downloads/[A-Za-z0-9._-]+\\.apk")
                || token.isEmpty()) {
            throw new UpdateException("无效的安装包地址或登录凭据");
        }
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Authorization", "Bearer " + token);
        connection.setRequestProperty("Accept-Encoding", "identity");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setUseCaches(false);
        try {
            int status = connection.getResponseCode();
            if (status == 401 || status == 403) throw new UpdateException("登录已失效，请重新登录后下载");
            if (status != 200) throw new UpdateException("下载失败，服务器返回 " + status);
            int total = connection.getContentLength();
            if (total > MAX_BYTES) throw new UpdateException("安装包过大");
            try (InputStream in = connection.getInputStream(); FileOutputStream out = new FileOutputStream(apk)) {
                byte[] buffer = new byte[32768];
                int received = 0;
                int lastPercent = -1;
                for (int n; (n = in.read(buffer)) != -1;) {
                    received += n;
                    if (received > MAX_BYTES) throw new UpdateException("安装包过大");
                    out.write(buffer, 0, n);
                    int percent = total > 0 ? (int) (100L * received / total) : 0;
                    if (percent != lastPercent) {
                        JSObject progress = new JSObject();
                        progress.put("receivedBytes", received);
                        progress.put("totalBytes", total);
                        progress.put("percent", percent);
                        notifyListeners("downloadProgress", progress);
                        lastPercent = percent;
                    }
                }
                if (total >= 0 && received != total) throw new UpdateException("下载不完整，请重试");
            }
        } finally {
            connection.disconnect();
        }
    }

    @SuppressWarnings("deprecation")
    private static Signature[] signers(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= 28) {
            return info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners();
        }
        return info.signatures;
    }

    @SuppressWarnings("deprecation")
    private void verifyApk(File file, String expected, int requestedVersion) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] bytes = new byte[32768];
            for (int n; (n = in.read(bytes)) != -1;) digest.update(bytes, 0, n);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b & 0xff));
        if (!expected.contentEquals(hex)) throw new UpdateException("安装包校验失败，请重新检查更新");

        PackageManager pm = getContext().getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo current = pm.getPackageInfo(getContext().getPackageName(), flags);
        PackageInfo update = pm.getPackageArchiveInfo(file.getAbsolutePath(), flags);
        if (update == null || !current.packageName.equals(update.packageName)
                || signers(current) == null || signers(current).length == 0
                || !Arrays.equals(signers(current), signers(update))) {
            throw new UpdateException("安装包与当前应用的包名或签名不匹配");
        }
        if (versionCode(update) <= versionCode(current)
                || (requestedVersion > 0 && requestedVersion != versionCode(update))) {
            throw new UpdateException("安装包版本不匹配，请重新检查更新");
        }
    }

    private void launchInstaller(PluginCall call, File apk) {
        try {
            JSObject result = new JSObject();
            if (!canInstall()) {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.fromParts("package", getContext().getPackageName(), null));
                getActivity().startActivity(settings);
                result.put("status", "needs_install_permission");
            } else {
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                Intent install = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().startActivity(install);
                result.put("status", "installer_launched");
            }
            call.resolve(result);
        } catch (RuntimeException e) {
            call.reject("无法打开系统安装界面，请从 GitHub 下载后手动安装");
        }
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        Uri uri = Uri.parse(call.getString("url", ""));
        if (!("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))
                || uri.getHost() == null || uri.getUserInfo() != null) {
            call.reject("无效的下载链接");
            return;
        }
        getBridge().executeOnMainThread(() -> {
            try {
                getActivity().startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                JSObject result = new JSObject();
                result.put("ok", true);
                call.resolve(result);
            } catch (RuntimeException e) {
                call.reject("无法打开浏览器");
            }
        });
    }

    private static class UpdateException extends Exception {
        UpdateException(String message) { super(message); }
    }
}
