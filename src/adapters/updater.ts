import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { apiRepository, resolveApiBaseUrl } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";

declare const __APP_VERSION__: string | undefined;
declare const __APP_VERSION_CODE__: number | undefined;

export const APP_PACKAGE_ID = "com.graythorn.theo";
export const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.2.0";
export const APP_VERSION_CODE =
  typeof __APP_VERSION_CODE__ !== "undefined" ? __APP_VERSION_CODE__ : 1;

export const GITHUB_REPO = "GraythornThanks/Theo";
export const MANUAL_APK_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/theo.apk`;

export interface InstalledAppInfo {
  versionName: string;
  versionCode: number;
  canInstallPackages: boolean;
}

export interface DownloadProgressEvent {
  receivedBytes: number;
  totalBytes: number;
  percent: number;
}

interface AppUpdaterNativePlugin {
  getAppInfo(): Promise<InstalledAppInfo>;
  downloadAndInstall(options: {
    url: string;
    authToken: string;
    sha256: string;
    versionCode: number;
  }): Promise<{ status: "installer_launched" | "needs_install_permission"; message?: string }>;
  installPending(options: { sha256: string; versionCode: number }): Promise<{
    status: "installer_launched" | "needs_install_permission";
    message?: string;
  }>;
  openExternalUrl(options: { url: string }): Promise<{ ok: boolean }>;
  addListener(
    eventName: "downloadProgress",
    listenerFunc: (event: DownloadProgressEvent) => void,
  ): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterNativePlugin>("AppUpdater");

// A release manifest must never be able to redirect session credentials to another origin.
function updateOrigin(): string {
  const base = resolveApiBaseUrl();
  return new URL(base, typeof window !== "undefined" ? window.location.origin : undefined).origin;
}

export function checkedApkUrl(value: string, origin = updateOrigin()): string {
  const url = new URL(value, origin);
  if (!["http:", "https:"].includes(url.protocol) || url.origin !== origin ||
      url.username || url.password || url.hash || !/^\/downloads\/[\w.-]+\.apk$/.test(url.pathname)) {
    throw new Error("安装包地址与当前服务器不匹配");
  }
  return url.href;
}

function verifiedRelease(release: Pick<RemoteReleaseInfo, "sha256" | "versionCode">) {
  const sha256 = release.sha256?.toLowerCase();
  if (!sha256 || !/^[a-f0-9]{64}$/.test(sha256)) throw new Error("缺少有效的安装包校验值");
  return { sha256, versionCode: release.versionCode };
}

export interface RemoteReleaseInfo {
  version: string;
  versionCode: number;
  tag: string;
  publishedAt?: string;
  fileName: string;
  sizeBytes?: number;
  sha256?: string;
  apkUrl: string;
  latestUrl: string;
  githubReleaseUrl: string;
  githubPageUrl: string;
  notes?: string;
  source: "cloud" | "github";
}

export function resolvePublicOrigin(): string {
  const storedOrigin = storage.getServerOrigin();
  if (storedOrigin) return storedOrigin;

  const configured = ((import.meta.env.VITE_PUBLIC_WEB_ORIGIN as string | undefined) || "")
    .trim()
    .replace(/\/+$/, "");
  if (configured) return configured;

  const apiUrl = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || "").trim();
  if (/^https?:\/\//i.test(apiUrl)) {
    try {
      return new URL(apiUrl).origin;
    } catch {
      // ignore invalid URL
    }
  }

  if (typeof window !== "undefined" && !Capacitor.isNativePlatform()) {
    return window.location.origin;
  }

  return "";
}

export function compareSemver(a: string, b: string): number {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, "")
      .split(".")
      .map((n) => Number(n) || 0);
  const pa = clean(a);
  const pb = clean(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function isRemoteNewer(remote: RemoteReleaseInfo, installed: InstalledAppInfo): boolean {
  if (
    remote.versionCode > 0 &&
    installed.versionCode > 0 &&
    remote.versionCode !== installed.versionCode
  ) {
    return remote.versionCode > installed.versionCode;
  }
  return compareSemver(remote.version, installed.versionName) > 0;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function getInstalledAppInfo(): Promise<InstalledAppInfo> {
  if (Capacitor.isNativePlatform()) {
    try {
      return await AppUpdater.getAppInfo();
    } catch {
      // fall through to build-time version
    }
  }
  return {
    versionName: APP_VERSION,
    versionCode: APP_VERSION_CODE,
    canInstallPackages: true,
  };
}

export async function fetchLatestRelease(): Promise<RemoteReleaseInfo | null> {
  const authToken = apiRepository.getAuthToken();
  if (!authToken || !apiRepository.hasCachedSession()) {
    return null;
  }

  try {
    const origin = updateOrigin();
    const cloudManifestUrl = `${origin}/downloads/version.json?t=${Date.now()}`;
    const res = await fetch(cloudManifestUrl, {
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    });
    if (res.ok) {
      const data = (await res.json()) as Partial<RemoteReleaseInfo>;
      if (data && typeof data.version === "string") {
        const tag = data.tag || `v${data.version}`;
        const fileName = data.fileName || `theo-${tag}.apk`;
        return {
          version: data.version,
          versionCode: Number(data.versionCode) || 0,
          tag,
          publishedAt: data.publishedAt,
          fileName,
          sizeBytes: typeof data.sizeBytes === "number" ? data.sizeBytes : undefined,
          sha256: typeof data.sha256 === "string" ? data.sha256 : undefined,
          apkUrl: data.apkUrl || `${origin}/downloads/${fileName}`,
          latestUrl: data.latestUrl || `${origin}/downloads/theo.apk`,
          githubReleaseUrl:
            data.githubReleaseUrl ||
            `https://github.com/${GITHUB_REPO}/releases/download/${tag}/${fileName}`,
          githubPageUrl:
            data.githubPageUrl || `https://github.com/${GITHUB_REPO}/releases/tag/${tag}`,
          notes: data.notes,
          source: "cloud",
        };
      }
    }
  } catch {
    // offline or unreachable
  }

  return null;
}

function appendTicketParam(rawUrl: string, ticket: string): string {
  const sep = rawUrl.includes("?") ? "&" : "?";
  return `${rawUrl}${sep}ticket=${encodeURIComponent(ticket)}`;
}

export async function downloadApkViaAuthenticatedBrowser(apkUrl: string): Promise<void> {
  if (!apiRepository.hasCachedSession() || !apiRepository.getAuthToken()) {
    throw new Error("请先登录账号后再下载客户端安装包");
  }
  const url = checkedApkUrl(apkUrl);
  const ticketRes = await apiRepository.issueDownloadTicket();
  if (!ticketRes.ok || !ticketRes.ticket) {
    throw new Error(ticketRes.message || "登录状态已失效，请重新登录后再下载");
  }
  const authedUrl = appendTicketParam(url, ticketRes.ticket);
  if (Capacitor.isNativePlatform()) {
    await AppUpdater.openExternalUrl({ url: authedUrl });
    return;
  }
  if (typeof window !== "undefined") {
    const a = document.createElement("a");
    a.href = authedUrl;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

export async function downloadAndInstallApk(
  release: Pick<RemoteReleaseInfo, "apkUrl" | "versionCode" | "sha256">,
  onProgress?: (event: DownloadProgressEvent) => void,
): Promise<{ status: "installer_launched" | "needs_install_permission"; message?: string }> {
  const authToken = apiRepository.getAuthToken();
  if (!authToken || !apiRepository.hasCachedSession()) {
    throw new Error("请先登录账号后再下载客户端安装包");
  }

  if (!Capacitor.isNativePlatform()) {
    await downloadApkViaAuthenticatedBrowser(release.apkUrl);
    return { status: "installer_launched" };
  }

  if (!Capacitor.isPluginAvailable("AppUpdater")) {
    throw new Error("此版本缺少安装组件，请点「从 GitHub 手动下载」覆盖安装");
  }
  const url = checkedApkUrl(release.apkUrl);
  const metadata = verifiedRelease(release);
  let handle: PluginListenerHandle | null = null;
  if (onProgress) {
    handle = await AppUpdater.addListener("downloadProgress", onProgress);
  }
  try {
    return await AppUpdater.downloadAndInstall({
      url,
      authToken,
      ...metadata,
    });
  } finally {
    await handle?.remove();
  }
}

export async function installPendingApk(release: Pick<RemoteReleaseInfo, "sha256" | "versionCode">): Promise<{
  status: "installer_launched" | "needs_install_permission";
  message?: string;
}> {
  if (!apiRepository.hasCachedSession() || !apiRepository.getAuthToken()) {
    throw new Error("请先登录账号后再安装客户端");
  }
  return AppUpdater.installPending(verifiedRelease(release));
}

export async function openExternalDownload(url: string): Promise<void> {
  if (!apiRepository.hasCachedSession() || !apiRepository.getAuthToken()) {
    throw new Error("请先登录账号");
  }
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("AppUpdater")) {
    await AppUpdater.openExternalUrl({ url });
    return;
  }
  if (typeof window !== "undefined") {
    window.open(url, "_system", "noopener,noreferrer");
  }
}
