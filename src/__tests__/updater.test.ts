import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storage } from "@/adapters/storage";
import { apiRepository } from "@/adapters/apiRepository";
import {
  downloadAndInstallApk, downloadApkViaAuthenticatedBrowser, fetchLatestRelease, installPendingApk,
} from "@/adapters/updater";

const native = vi.hoisted(() => ({
  available: vi.fn(() => true),
  downloadAndInstall: vi.fn(),
  installPending: vi.fn(),
  addListener: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@capacitor/core", async (importOriginal) => {
  const core = await importOriginal<typeof import("@capacitor/core")>();
  return {
    ...core,
    Capacitor: { ...core.Capacitor, isNativePlatform: () => true, isPluginAvailable: native.available },
    registerPlugin: (name: string) => name === "AppUpdater" ? native : core.registerPlugin(name),
  };
});

const origin = "https://theo.example.org";
const release = { apkUrl: "/downloads/theo.apk", versionCode: 5, sha256: "a".repeat(64) };

describe("Android update bridge", () => {
  beforeEach(() => {
    storage.resetMemoryStorageForTests();
    storage.setServerOrigin(origin);
    storage.setAuthToken("test-session");
    storage.setAuthUser({ id: "test", username: "test", role: "owner" });
    native.addListener.mockResolvedValue({ remove: native.remove });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    storage.resetMemoryStorageForTests();
  });

  it("checks the configured server without following manifest redirects", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ version: "0.2.4", ...release }));
    vi.stubGlobal("fetch", fetch);
    expect(await fetchLatestRelease()).toMatchObject(release);
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining(origin + "/downloads/version.json?"),
      expect.objectContaining({ redirect: "error", headers: { Authorization: "Bearer test-session" } }));
  });

  it("passes the same digest and version after permission approval without downloading twice", async () => {
    const progress = vi.fn();
    native.downloadAndInstall.mockResolvedValueOnce({ status: "needs_install_permission" });
    native.installPending.mockResolvedValueOnce({ status: "installer_launched" });
    expect(await downloadAndInstallApk(release, progress)).toEqual({ status: "needs_install_permission" });
    expect(native.addListener).toHaveBeenCalledWith("downloadProgress", progress);
    expect(native.remove).toHaveBeenCalledTimes(1);
    const metadata = { sha256: release.sha256, versionCode: 5 };
    expect(native.downloadAndInstall).toHaveBeenCalledWith({
      url: origin + release.apkUrl, authToken: "test-session", ...metadata,
    });
    expect(await installPendingApk(release)).toEqual({ status: "installer_launched" });
    expect(native.installPending).toHaveBeenCalledWith(metadata);
    expect(native.downloadAndInstall).toHaveBeenCalledTimes(1);
  });

  it("does not expose a session or a download ticket to another host", async () => {
    const issue = vi.spyOn(apiRepository, "issueDownloadTicket");
    const apkUrl = "https://other.example.org/downloads/theo.apk";
    await expect(downloadAndInstallApk({ ...release, apkUrl })).rejects.toThrow("地址");
    await expect(downloadApkViaAuthenticatedBrowser(apkUrl)).rejects.toThrow("地址");
    await expect(downloadAndInstallApk({ ...release, sha256: "" })).rejects.toThrow("校验");
    expect(native.downloadAndInstall).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it("reports a manual download option if the native plugin is unavailable", async () => {
    native.available.mockReturnValueOnce(false);
    await expect(downloadAndInstallApk(release, vi.fn())).rejects.toThrow("手动下载");
    expect(native.addListener).not.toHaveBeenCalled();
  });
});
