import { Capacitor, registerPlugin } from "@capacitor/core";
import { storage, workspaceScope, type OfflineAccess } from "./storage";

const plugin = registerPlugin<{
  authenticate(): Promise<{ verified: boolean }>;
  networkStatus(): Promise<{ connected: boolean }>;
}>("OfflineUnlock");
const MAX_OFFLINE_MS = 7 * 24 * 60 * 60 * 1000;

export const deviceUnlock = {
  available: () => Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("OfflineUnlock"),
  async disconnected() {
    if (!deviceUnlock.available()) return false;
    const state = await plugin.networkStatus().catch(() => null);
    return state?.connected === false;
  },
  async verify() {
    if (!deviceUnlock.available()) return false;
    return (await plugin.authenticate()).verified === true;
  },
};

// Only a successful online snapshot or revision check renews the window.
// Never store another copy of a credential, or extend its own expiry.
export function recordOnlineSync(expiresAt?: string | null, hasNotes?: boolean) {
  if (!deviceUnlock.available() || !storage.getAuthToken()) return;
  const previous = storage.getOfflineAccess();
  const expiry = expiresAt === undefined ? previous?.expiresAt :
    expiresAt === null ? Number.MAX_SAFE_INTEGER : Date.parse(expiresAt);
  // Older servers don't report expiry on session refresh. A fresh password
  // login does, but we cannot infer a token's lifetime from a cached username.
  if (!expiry || !Number.isFinite(expiry)) return;
  storage.setOfflineAccess({
    scope: workspaceScope(), verifiedAt: Date.now(), expiresAt: expiry,
    hasNotes: hasNotes ?? previous?.hasNotes ?? false,
  });
}

export function eligibleOfflineAccess(): OfflineAccess | null {
  if (!storage.offlineEnabled() || !deviceUnlock.available() || !storage.getAuthToken() ||
      storage.getAuthUser()?.role !== "owner" || storage.getAuthRole() !== "owner") return null;
  const access = storage.getOfflineAccess();
  const now = Date.now();
  if (!access || !Number.isFinite(access.expiresAt) || !Number.isFinite(access.verifiedAt) ||
      now < access.verifiedAt || now >= Math.min(access.verifiedAt + MAX_OFFLINE_MS, access.expiresAt)) return null;
  return access;
}
