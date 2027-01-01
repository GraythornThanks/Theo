import { Capacitor, registerPlugin } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { KeepAwake } from "@capacitor-community/keep-awake";

let wakeLockSentinel: WakeLockSentinel | null = null;
let wakeLockCount = 0;

const systemBars = registerPlugin<{
  setBackground(options: { color: string }): Promise<void>;
}>("TheoSystemBars");

export function syncSystemBars(): void {
  if (typeof document === "undefined") return;
  const cook = document.querySelector(".cook-theme");
  const style = getComputedStyle(cook ?? document.documentElement);
  const color = style.getPropertyValue(cook ? "--cook-bg" : "--background").trim();
  if (!color) return;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("TheoSystemBars")) return;
  void systemBars.setBackground({ color }).catch(() => {
    // The native window theme remains the fallback.
  });
}

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function acquireWakeLock(): Promise<void> {
  wakeLockCount += 1;
  if (isNativePlatform()) {
    try {
      await KeepAwake.keepAwake();
    } catch {
      // ignore on unsupported platforms
    }
    return;
  }
  if (
    typeof navigator !== "undefined" &&
    "wakeLock" in navigator &&
    !wakeLockSentinel
  ) {
    try {
      wakeLockSentinel = await navigator.wakeLock.request("screen");
      wakeLockSentinel.addEventListener("release", () => {
        wakeLockSentinel = null;
      });
    } catch {
      // ignore permission/visibility errors
    }
  }
}

export async function releaseWakeLock(): Promise<void> {
  wakeLockCount = Math.max(0, wakeLockCount - 1);
  if (wakeLockCount > 0) return;
  if (isNativePlatform()) {
    try {
      await KeepAwake.allowSleep();
    } catch {
      // ignore
    }
    return;
  }
  if (wakeLockSentinel) {
    try {
      await wakeLockSentinel.release();
    } catch {
      // ignore
    } finally {
      wakeLockSentinel = null;
    }
  }
}

export async function triggerHaptic(
  kind: "light" | "medium" | "success" | "warning" = "light"
): Promise<void> {
  if (isNativePlatform()) {
    try {
      if (kind === "success") {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (kind === "warning") {
        await Haptics.notification({ type: NotificationType.Warning });
      } else {
        await Haptics.impact({
          style: kind === "medium" ? ImpactStyle.Medium : ImpactStyle.Light,
        });
      }
      return;
    } catch {
      // ignore
    }
  }
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(kind === "medium" || kind === "warning" ? 28 : 14);
    } catch {
      // ignore
    }
  }
}

function stableNotificationId(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return Math.abs(hash % 900_000) + 10_000;
}

export async function scheduleTimerNotification(params: {
  timerId: string;
  title: string;
  body: string;
  fireAtMs: number;
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== "granted") return;
    }
    const id = stableNotificationId(params.timerId);
    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title: params.title,
          body: params.body,
          schedule: {
            at: new Date(Math.max(Date.now() + 1000, params.fireAtMs)),
            allowWhileIdle: true,
          },
        },
      ],
    });
  } catch {
    // ignore if notification permission declined
  }
}

export async function cancelTimerNotification(timerId: string): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: stableNotificationId(timerId) }],
    });
  } catch {
    // ignore
  }
}

export function playTimerChime(): void {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const notes = [880, 1174.66, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 1200);
  } catch {
    // ignore autoplay restriction
  }
}

export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea fallback
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function compressImageToBlob(
  file: File,
  maxWidth = 960,
  quality = 0.78
): Promise<Blob> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return file;
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("图片解码失败"));
      el.src = objectUrl;
    });
    const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality)
    );
    return blob ?? file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageFile(
  file: File,
  maxWidth = 960,
  quality = 0.78
): Promise<string> {
  const blob = await compressImageToBlob(file, maxWidth, quality);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("图片读取失败"));
    reader.readAsDataURL(blob);
  });
}
