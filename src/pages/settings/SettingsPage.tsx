import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import {
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { apiRepository, type DemoDataScope } from "@/adapters/apiRepository";
import { deviceUnlock } from "@/adapters/offlineAccess";
import { storage } from "@/adapters/storage";
import { Switch } from "@/components/ui/switch";
import { exportDocument } from "@/adapters/backupExport";
import { copyText } from "@/adapters/device";
import {
  APP_PACKAGE_ID,
  APP_VERSION,
  APP_VERSION_CODE,
  downloadAndInstallApk,
  downloadApkViaAuthenticatedBrowser,
  fetchLatestRelease,
  formatBytes,
  getInstalledAppInfo,
  MANUAL_APK_URL,
  installPendingApk,
  isRemoteNewer,
  openExternalDownload,
  type DownloadProgressEvent,
  type InstalledAppInfo,
  type RemoteReleaseInfo,
} from "@/adapters/updater";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScreenTitle } from "@/components/ui/screen-title";
import { SegmentedControl } from "@/components/ui/segmented";
import {
  buildFullBackupJson,
  formatRecipesToMarkdown,
  parseBackupPayload,
} from "@/core/kitchen/exporter";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useKitchenStore } from "@/stores/kitchenStore";
import { useNoteStore } from "@/stores/noteStore";
import { usePlannerStore } from "@/stores/plannerStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";
import type { ThemeMode } from "@/types/planner";

const TOKEN_EXPIRY_CHOICES = [
  { value: 0, label: "永不过期" },
  { value: 30, label: "30 天" },
  { value: 90, label: "90 天" },
] as const;

type ModalKey =
  | "taboo"
  | "import"
  | "password"
  | "tokens"
  | "server"
  | "clearDemo"
  | "restoreDemo"
  | null;

function formatShortDate(iso?: string | null): string {
  if (!iso) return "未使用";
  return iso.slice(0, 10);
}

export function SettingsPage() {
  const navigate = useNavigate();

  // Planner store
  const theme = usePlannerStore((s) => s.ui.theme);
  const setTheme = usePlannerStore((s) => s.setTheme);
  const notes = useNoteStore((s) => s.notes);
  const plannerLists = usePlannerStore((s) => s.lists);
  const plannerTasks = usePlannerStore((s) => s.tasks);
  const plannerHabits = usePlannerStore((s) => s.habits);
  const hydrateFromSnapshot = useAuthStore((s) => s.hydrateFromSnapshot);

  // Auth store
  const [offlineEnabled, setOfflineEnabled] = useState(storage.offlineEnabled);
  const user = useAuthStore((s) => s.user);
  const authType = useAuthStore((s) => s.authType);
  const serverOrigin = useAuthStore((s) => s.serverOrigin);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const lastSyncedAt = useAuthStore(s => s.lastSyncedAt);
  const lastSyncError = useAuthStore(s => s.lastSyncError);
  const pendingMutations = useAuthStore((s) => s.pendingMutations);
  const friendTaboos = useAuthStore((s) => s.friendTaboos);
  const apiTokens = useAuthStore((s) => s.apiTokens);
  const logout = useAuthStore((s) => s.logout);
  const refreshSnapshot = useAuthStore((s) => s.refreshSnapshot);
  const setServerOrigin = useAuthStore((s) => s.setServerOrigin);
  const changePassword = useAuthStore((s) => s.changePassword);
  const refreshSecurityLists = useAuthStore((s) => s.refreshSecurityLists);
  const createApiToken = useAuthStore((s) => s.createApiToken);
  const revokeApiToken = useAuthStore((s) => s.revokeApiToken);
  const addFriendTaboo = useAuthStore((s) => s.addFriendTaboo);
  const removeFriendTaboo = useAuthStore((s) => s.removeFriendTaboo);
  const clearDemoData = useAuthStore((s) => s.clearDemoData);
  const restoreDemoData = useAuthStore((s) => s.restoreDemoData);

  // Kitchen & Recipe stores
  const recipes = useRecipeStore((s) => s.recipes);
  const managedTags = useRecipeStore((s) => s.managedTags);

  const events = useKitchenStore((s) => s.events);
  const fridgeItems = useKitchenStore((s) => s.fridgeItems);
  const shoppingItems = useKitchenStore((s) => s.shoppingItems);
  const pantryStaples = useKitchenStore((s) => s.pantryStaples);
  const aisleCategories = useKitchenStore((s) => s.aisleCategories);
  const ingredientZoneMap = useKitchenStore((s) => s.ingredientZoneMap);
  const quickMiscItems = useKitchenStore((s) => s.quickMiscItems);
  const quickFridgePicks = useKitchenStore((s) => s.quickFridgePicks);

  const [modal, setModal] = useState<ModalKey>(null);
  const [demoScope, setDemoScope] = useState<DemoDataScope>("all");
  const [demoBusy, setDemoBusy] = useState(false);

  // Server origin form
  const [originDraft, setOriginDraft] = useState(serverOrigin);

  // Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Tokens form
  const [showIssueTokenForm, setShowIssueTokenForm] = useState(false);
  const [tokenName, setTokenName] = useState("");
  const [tokenExpiryDays, setTokenExpiryDays] = useState<number>(0);
  const [issuingToken, setIssuingToken] = useState(false);
  const [newlyIssuedToken, setNewlyIssuedToken] = useState("");

  // Taboo form
  const [tabooPerson, setTabooPerson] = useState("");
  const [tabooContent, setTabooContent] = useState("");

  // Import form
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [importJsonText, setImportJsonText] = useState("");
  const importFileRef = useRef<HTMLInputElement>(null);

  // Updater state
  const [installedInfo, setInstalledInfo] = useState<InstalledAppInfo>({
    versionName: APP_VERSION,
    versionCode: APP_VERSION_CODE,
    canInstallPackages: true,
  });
  const [remoteRelease, setRemoteRelease] = useState<RemoteReleaseInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgressEvent | null>(null);
  const [needsInstallPermission, setNeedsInstallPermission] = useState(false);

  useEffect(() => {
    void refreshSecurityLists();
    void getInstalledAppInfo().then(setInstalledInfo);
  }, [refreshSecurityLists]);

  useEffect(() => {
    setOriginDraft(serverOrigin);
  }, [serverOrigin]);

  const groupedTaboos = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const rule of friendTaboos) {
      const m = rule.match(/^([^：:]+)[：:](.+)$/);
      const key = m ? m[1].trim() : "通用忌口";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(rule);
    }
    return Array.from(map.entries());
  }, [friendTaboos]);

  const hasNewRelease = remoteRelease ? isRemoteNewer(remoteRelease, installedInfo) : false;

  const downloadFile = async (filename: string, content: string) => {
    if (exporting) return;
    setExporting(true);
    try {
      const result = await exportDocument(filename, content);
      if (result === "saved") toast("文件已保存到所选位置", "success");
      if (result === "requested") toast("已发起下载，请在浏览器中查看");
      if (result === "cancelled") toast("已取消导出");
    } catch (err) {
      toast(err instanceof Error ? err.message : "导出失败，请重试", "error");
    } finally {
      setExporting(false);
    }
  };

  const handleExportFullJson = () => {
    const json = buildFullBackupJson({
      notes,
      planner: {
        lists: plannerLists,
        tasks: plannerTasks,
        habits: plannerHabits,
      },
      recipes,
      tags: managedTags,
      events,
      fridgeItems,
      shoppingItems,
      pantryStaples,
      aisleCategories,
      ingredientZoneMap,
      quickMiscItems,
      quickFridgePicks,
      friendTaboos,
    });
    const day = new Date().toISOString().slice(0, 10);
    void downloadFile(`theo-backup-v2-${day}.json`, json);
  };

  const handleExportMarkdown = () => {
    const day = new Date().toISOString().slice(0, 10);
    void downloadFile(`theo-recipes-${day}.md`, formatRecipesToMarkdown(recipes));
  };

  const handleImportSubmit = async () => {
    if (importing) return;
    setImporting(true);
    try {
      const parsed = parseBackupPayload(importJsonText);
      if (!parsed.ok) {
        toast(parsed.message || "JSON 格式错误", "error");
        return;
      }
      const { snapshot, counts } = await apiRepository.importBackup(parsed, updateExisting);
      hydrateFromSnapshot(snapshot);
      setImportJsonText("");
      setModal(null);
      toast(`导入完成，新增 ${counts.added} 条，保留 ${counts.kept} 条，更新 ${counts.updated} 条`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "导入失败，请核对文件和网络", "error");
    } finally {
      setImporting(false);
    }
  };

  const handleImportFileRead = async (file?: File) => {
    if (!file) return;
    setUpdateExisting(false);
    setImportJsonText("");
    try {
      const text = await file.text();
      setImportJsonText(text);
      toast(`已载入文件 ${file.name}，点击下方确认导入`);
    } catch {
      toast("读取文件失败", "error");
    }
  };

  const handleAddTaboo = async () => {
    const content = tabooContent.trim();
    if (!content) return;
    const rule = tabooPerson.trim() ? `${tabooPerson.trim()}：${content}` : content;
    const ok = await addFriendTaboo(rule);
    if (ok) {
      setTabooContent("");
      toast("已添加忌口规则", "success");
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword.trim()) return;
    setSavingPassword(true);
    try {
      const res = await changePassword(currentPassword, newPassword);
      if (!res.ok) {
        toast(res.message || "修改密码失败", "error");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setModal(null);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleIssueToken = async () => {
    if (!tokenName.trim()) return;
    setIssuingToken(true);
    try {
      const res = await createApiToken(
        tokenName.trim(),
        tokenExpiryDays > 0 ? tokenExpiryDays : undefined,
      );
      if (!res.ok || !res.rawToken) {
        toast(res.message || "签发令牌失败", "error");
        return;
      }
      setNewlyIssuedToken(res.rawToken);
      setTokenName("");
      setShowIssueTokenForm(false);
      toast("访问令牌已生成，请立即复制保存", "success");
    } finally {
      setIssuingToken(false);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const info = await fetchLatestRelease();
      setRemoteRelease(info);
      setNeedsInstallPermission(false);
      if (!info) {
        toast("未检测到云端发行版或当前服务器未托管安装包");
      } else if (isRemoteNewer(info, installedInfo)) {
        toast(`发现新版本 v${info.version}`, "success");
      } else {
        toast(`当前已是最新版本 v${installedInfo.versionName}`, "success");
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdate = async (resume = false) => {
    if (!remoteRelease || downloadingUpdate) return;
    setDownloadingUpdate(true);
    setDownloadProgress(null);
    setNeedsInstallPermission(false);
    try {
      if (!Capacitor.isNativePlatform()) {
        await downloadApkViaAuthenticatedBrowser(remoteRelease.apkUrl);
        toast("已开始下载 Android 安装包", "success");
        return;
      }
      const res = resume
        ? await installPendingApk(remoteRelease)
        : await downloadAndInstallApk(remoteRelease, setDownloadProgress);
      if (res.status === "needs_install_permission") {
        setNeedsInstallPermission(true);
        toast("请在系统设置允许安装未知应用后，点击继续安装");
      } else {
        toast("已调起系统安装器", "success");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "下载安装包失败", "error");
    } finally {
      setDownloadingUpdate(false);
    }
  };

  const handleLogout = async () => {
    if (await logout()) navigate("/login", { replace: true });
  };

  const syncBadgeLabel =
    syncStatus === "syncing"
      ? "正在同步…"
      : syncStatus === "offline"
        ? `离线暂存 (${pendingMutations})`
        : syncStatus === "error"
          ? "同步异常"
          : "云端已同步";

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-28 md:pb-10">
      <div className="max-w-3xl mx-auto flex flex-col gap-5">
        <header className="flex items-center justify-between gap-3">
          <ScreenTitle bold="系统" light="设置" />
          <span className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[6px] bg-card shadow-[var(--shadow-card)] text-[12.5px] font-medium text-muted-foreground tabular-nums">
            <span
              className={cn(
                "w-2 h-2 rounded-full",
                syncStatus === "syncing"
                  ? "bg-[#C98223]"
                  : syncStatus === "offline" || syncStatus === "error" || pendingMutations > 0
                    ? "bg-[#C4483E]"
                    : "bg-primary",
              )}
            />
            {syncBadgeLabel}
          </span>
        </header>

        {/* Card 1: Appearance & Planner */}
        <section className="ic-card p-4 sm:p-5" aria-labelledby="set-appearance">
          <h2 id="set-appearance" className="text-[15px] font-semibold text-foreground m-0 mb-3.5">
            外观与效率
          </h2>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[14px] font-medium text-foreground">界面主题</div>
                <div className="text-[12.5px] text-muted-foreground">
                  浅色冰薄荷 / 暗色深岩 / 跟随系统
                </div>
              </div>
              <SegmentedControl<ThemeMode>
                ariaLabel="切换界面主题"
                size="sm"
                value={theme}
                onChange={setTheme}
                options={[
                  { value: "system", label: "跟随系统" },
                  { value: "light", label: "浅色" },
                  { value: "dark", label: "深色" },
                ]}
              />
            </div>

            <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[14px] font-medium text-foreground">示例数据</div>
                <div className="text-[12.5px] text-muted-foreground tabular-nums">
                  {plannerLists.length} 个清单 · {plannerTasks.length} 条任务 ·{" "}
                  {plannerHabits.length} 项习惯 · {recipes.length} 道菜谱
                </div>
                <div className="text-[12px] text-muted-foreground mt-0.5">
                  一键清空或恢复内置示例，不会删除你自己新建的数据
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDemoScope("all");
                    setModal("clearDemo");
                  }}
                  className="text-[#C4483E] hover:text-[#C4483E] border-[#C4483E]/30 hover:bg-[var(--pastel-blush)]/60"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  清空示例数据
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setDemoScope("all");
                    setModal("restoreDemo");
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  恢复示例数据
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Card 2: Kitchen Preferences & Invite Link */}
        <section className="ic-card p-4 sm:p-5" aria-labelledby="set-kitchen">
          <h2 id="set-kitchen" className="text-[15px] font-semibold text-foreground m-0 mb-3">
            厨房偏好与邀约链接
          </h2>
          <div className="divide-y divide-border">
            <SettingsRow
              icon={<SlidersHorizontal className="w-4 h-4 text-primary" />}
              title="菜谱分类管理"
              subtitle={`当前 ${managedTags.length} 个分类，支持拖拽排序与图标`}
              onClick={() => navigate("/tags")}
            />
            <SettingsRow
              icon={<ShieldAlert className="w-4 h-4 text-[#C98223]" />}
              title="好友忌口清单"
              subtitle={
                friendTaboos.length > 0
                  ? `已记录 ${friendTaboos.length} 条，聚餐时提示忌口和待确认用料`
                  : "记录好友忌口，聚餐菜单自动检测冲突"
              }
              onClick={() => setModal("taboo")}
            />
            <SettingsRow
              icon={<ExternalLink className="w-4 h-4 text-muted-foreground" />}
              title="好友点菜链接"
              subtitle="在聚餐中分享或撤销本场链接"
              onClick={() => navigate("/events")}
            />
          </div>
        </section>

        {/* Card 3: Unified Backup & Export */}
        <section className="ic-card p-4 sm:p-5" aria-labelledby="set-backup">
          <h2 id="set-backup" className="text-[15px] font-semibold text-foreground m-0 mb-1">
            全站备份与导出
          </h2>
          <p className="text-[12.5px] text-muted-foreground m-0 mb-3.5 tabular-nums">
            共 {recipes.length} 道菜谱 · {events.length} 场聚餐 · {fridgeItems.length} 项冰箱库存 ·{" "}
            {plannerTasks.length} 条任务 · {notes.length} 条随手记
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" disabled={exporting} onClick={handleExportFullJson}>
              <Download className="w-4 h-4" aria-hidden="true" />
              导出全站 JSON (v2)
            </Button>
            <Button type="button" variant="secondary" size="sm" disabled={exporting} onClick={handleExportMarkdown}>
              <Download className="w-4 h-4" aria-hidden="true" />
              导出 Markdown 菜谱集
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => { setUpdateExisting(false); setModal("import"); }}>
              <Upload className="w-4 h-4" aria-hidden="true" />
              导入备份 (v1 / v2)
            </Button>
          </div>
        </section>

        {/* Card 4: Account & Sync */}
        <section className="ic-card p-4 sm:p-5" aria-labelledby="set-account">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 id="set-account" className="text-[15px] font-semibold text-foreground m-0">
                账号与云端同步
              </h2>
              <p className="text-[12.5px] text-muted-foreground m-0 mt-0.5">
                {user?.username || "未登录"}（主理人 ·{" "}
                {authType === "api_token" ? "访问令牌" : "会话登录"}）
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                void refreshSnapshot("已完成云端同步")
              }
            >
              <RefreshCw
                className={cn("w-3.5 h-3.5", syncStatus === "syncing" && "animate-spin")}
                aria-hidden="true"
              />
              立即同步
            </Button>
          </div>
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground tabular-nums">
            <span>上次同步 {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString("zh-CN", { hour12: false }) : "尚未同步"}</span>
            <span>待同步 {pendingMutations} 项</span>
            {lastSyncError && <span className="basis-full text-destructive">{lastSyncError}</span>}
          </div>

          <div className="divide-y divide-border">
            {deviceUnlock.available() && (
              <div className="flex items-center gap-3 py-3">
                <Fingerprint className="size-4 shrink-0 text-primary" />
                <div className="flex-1 min-w-0">
                  <label htmlFor="offline-unlock" className="text-sm font-semibold">离线解锁</label>
                  <p className="text-xs text-muted-foreground mt-1 leading-5" id="offline-hint">
                    上次联网验证后 7 天内，可用指纹或系统锁屏解锁。登录凭证提前到期时需重新登录。
                  </p>
                </div>
                <Switch id="offline-unlock" aria-describedby="offline-hint" checked={offlineEnabled}
                  onCheckedChange={enabled => {
                    storage.setOfflineEnabled(enabled);
                    setOfflineEnabled(enabled);
                  }} />
              </div>
            )}
            <SettingsRow
              icon={<Server className="w-4 h-4 text-primary" />}
              title="后端服务器地址"
              subtitle={serverOrigin || "同源代理 (/api)"}
              onClick={() => setModal("server")}
            />
            <SettingsRow
              icon={<KeyRound className="w-4 h-4 text-primary" />}
              title="修改登录密码"
              subtitle="修改后将使其他设备会话失效"
              onClick={() => setModal("password")}
            />
            <SettingsRow
              icon={<KeyRound className="w-4 h-4 text-muted-foreground" />}
              title="访问令牌 (API Token)"
              subtitle={`当前 ${apiTokens.length} 个有效令牌，供客户端或脚本免密接入`}
              onClick={() => {
                void refreshSecurityLists();
                setModal("tokens");
              }}
            />
          </div>

          <div className="pt-3 mt-1 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleLogout()}
              className="text-[#C4483E] hover:text-[#C4483E] border-[#C4483E]/30 hover:bg-[var(--pastel-blush)]/60"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              退出登录
            </Button>
          </div>
        </section>

        {/* Card 5: Client Version & Updates */}
        <section className="ic-card p-4 sm:p-5" aria-labelledby="set-client">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="w-9 h-9 ic-icon-tile bg-[var(--pastel-ice)] grid place-items-center shrink-0 mt-0.5">
                <Smartphone className="w-4 h-4 text-foreground" aria-hidden="true" />
              </span>
              <div>
                <h2 id="set-client" className="text-[15px] font-semibold text-foreground m-0">
                  客户端版本与更新
                </h2>
                <p className="text-[12.5px] text-muted-foreground m-0 mt-0.5 tabular-nums">
                  Theo v{installedInfo.versionName}（build {installedInfo.versionCode}）·{" "}
                  {APP_PACKAGE_ID}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={checkingUpdate || downloadingUpdate}
              onClick={() => void handleCheckUpdate()}
            >
              <RefreshCw
                className={cn("w-3.5 h-3.5", checkingUpdate && "animate-spin")}
                aria-hidden="true"
              />
              {checkingUpdate ? "检查中…" : "检查更新"}
            </Button>
          </div>

          {remoteRelease && (
            <div className="mt-3.5 p-3 rounded-[8px] bg-muted/60 border border-border flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="font-semibold text-foreground tabular-nums">
                  云端版本 v{remoteRelease.version}
                  {remoteRelease.sizeBytes ? ` · ${formatBytes(remoteRelease.sizeBytes)}` : ""}
                </span>
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-[5px] text-[11.5px] font-semibold",
                    hasNewRelease
                      ? "bg-[var(--pastel-mint)] text-foreground"
                      : "bg-card text-muted-foreground",
                  )}
                >
                  {hasNewRelease ? "有新版本" : "已是最新"}
                </span>
              </div>
              {remoteRelease.notes && (
                <p className="m-0 text-[12.5px] text-muted-foreground whitespace-pre-wrap">
                  {remoteRelease.notes}
                </p>
              )}
              {downloadingUpdate && downloadProgress && (
                <p className="m-0 text-[12px] text-primary font-semibold tabular-nums">
                  下载进度：{downloadProgress.percent}%
                </p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  disabled={checkingUpdate || downloadingUpdate || (Capacitor.isNativePlatform() && !hasNewRelease)}
                  onClick={() => void handleInstallUpdate(needsInstallPermission)}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {downloadingUpdate ? "正在处理…" : needsInstallPermission ? "继续安装"
                    : Capacitor.isNativePlatform() ? "下载并安装 APK" : "下载 Android APK"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void openExternalDownload(MANUAL_APK_URL).catch(() => toast("无法打开浏览器", "error"))}
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  从 GitHub 手动下载
                </Button>
              </div>
              {needsInstallPermission && (
                <p className="m-0 text-[12.5px] text-muted-foreground">
                  请在系统设置中允许 Theo 安装应用，返回后点「继续安装」。
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Modal: Friend Taboos */}
      <Dialog open={modal === "taboo"} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>好友忌口清单</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAddTaboo();
            }}
            className="grid grid-cols-[minmax(0,6rem)_minmax(0,1fr)_auto] gap-2"
          >
            <input
              type="text"
              value={tabooPerson}
              onChange={(e) => setTabooPerson(e.target.value)}
              placeholder="谁（选填）"
              aria-label="好友名字"
              className="h-10 rounded-[6px] border border-border bg-background px-2.5 text-[13.5px] text-foreground focus:outline-none focus:border-primary"
            />
            <input
              type="text"
              value={tabooContent}
              onChange={(e) => setTabooContent(e.target.value)}
              placeholder="不吃什么，如香菜"
              aria-label="忌口内容"
              className="h-10 rounded-[6px] border border-border bg-background px-2.5 text-[13.5px] text-foreground focus:outline-none focus:border-primary"
            />
            <Button type="submit" variant="secondary" aria-label="添加忌口" className="h-10 px-3">
              <Plus className="w-4 h-4" aria-hidden="true" />
            </Button>
          </form>

          {groupedTaboos.length > 0 ? (
            <ul className="list-none m-0 mt-3 p-0 border-t border-border divide-y divide-border max-h-64 overflow-y-auto">
              {groupedTaboos.flatMap(([person, rules]) =>
                rules.map((r) => (
                  <li key={r} className="flex items-center gap-3 py-2">
                    <span className="w-18 shrink-0 truncate text-[13px] font-semibold text-foreground">
                      {person === "通用忌口" ? "所有人" : person}
                    </span>
                    <span className="flex-1 min-w-0 text-[13.5px] text-foreground">
                      {r.replace(/^[^：:]+[：:]/, "")}
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeFriendTaboo(r)}
                      aria-label={`移除忌口 ${r}`}
                      className="grid place-items-center w-7 h-7 rounded-[6px] text-muted-foreground hover:text-[#C4483E] cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                )),
              )}
            </ul>
          ) : (
            <p className="text-[13px] text-muted-foreground m-0 mt-3">还没有忌口记录</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: Import Backup */}
      <Dialog open={modal === "import"} onOpenChange={(o) => !o && !importing && setModal(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>导入备份 (Theo v2 / 厨房 v1 / 日程 v1)</DialogTitle>
            <DialogDescription>
              选择文件或粘贴 JSON。默认只补入缺少的记录，相同 ID 保留当前内容，同名不同 ID 分别保留。不会删除备份中没有的记录。
            </DialogDescription>
          </DialogHeader>
          <input
            ref={importFileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              void handleImportFileRead(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div className="flex flex-col gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={importing}
              onClick={() => importFileRef.current?.click()}
              className="self-start"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              选择 JSON 文件
            </Button>
            <textarea
              value={importJsonText}
              disabled={importing}
              onChange={(e) => { setUpdateExisting(false); setImportJsonText(e.target.value); }}
              rows={5}
              placeholder="在此粘贴备份 JSON 文本…"
              aria-label="JSON 备份内容"
              className="w-full rounded-[8px] border border-border bg-background p-3 text-[12.5px] font-mono text-foreground resize-y focus:outline-none focus:border-primary"
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={updateExisting}
                disabled={importing}
                onChange={(e) => setUpdateExisting(e.target.checked)}
              />
              用备份更新相同 ID 的记录
            </label>
            {updateExisting && (
              <p className="text-sm text-destructive" role="alert">
                相同 ID 的记录会被覆盖，包括导出后修改的打卡次数、点单和库存。
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={importing} onClick={() => setModal(null)}>
                取消
              </Button>
              <Button type="button" disabled={importing || !importJsonText.trim()} onClick={() => void handleImportSubmit()}>
                {importing ? "导入中…" : updateExisting ? "确认覆盖并导入" : "确认导入"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Server Origin */}
      <Dialog open={modal === "server"} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>后端服务器地址</DialogTitle>
            <DialogDescription>
              Web 端留空即使用同源 /api；Android 客户端请填写后端完整地址（如
              https://theo.example.com）。更换服务器后需重新登录。
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await setServerOrigin(originDraft);
                setModal(null);
                if (!useAuthStore.getState().lastSyncError) toast("服务器地址已更新", "success");
              } catch (err) {
                toast(err instanceof Error ? err.message : "更改地址失败", "error");
              }
            }}
            className="flex flex-col gap-3"
          >
            <input
              type="url"
              value={originDraft}
              onChange={(e) => setOriginDraft(e.target.value)}
              placeholder="https://theo.example.com"
              aria-label="服务器地址"
              className="w-full h-10 rounded-[8px] border border-border bg-background px-3 text-[13.5px] text-foreground focus:outline-none focus:border-primary"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setOriginDraft("");
                }}
              >
                清空（用同源）
              </Button>
              <Button type="submit">保存</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Change Password */}
      <Dialog open={modal === "password"} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>修改密码</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleChangePassword();
            }}
            className="flex flex-col gap-3"
          >
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="当前密码"
              aria-label="当前密码"
              required
              className="w-full h-10 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground focus:outline-none focus:border-primary"
            />
            <div className="relative">
              <input
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="新密码（至少 6 位）"
                aria-label="新密码"
                minLength={6}
                required
                className="w-full h-10 rounded-[8px] border border-border bg-background pl-3 pr-10 text-[14px] text-foreground focus:outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                aria-label={showNewPassword ? "隐藏密码" : "显示密码"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-[6px] text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <Button type="submit" disabled={savingPassword} className="w-full h-10">
              {savingPassword ? "保存中…" : "确认修改"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: API Tokens */}
      <Dialog
        open={modal === "tokens"}
        onOpenChange={(o) => {
          if (!o) {
            setModal(null);
            setNewlyIssuedToken("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>访问令牌 (API Token)</DialogTitle>
          </DialogHeader>

          {newlyIssuedToken && (
            <div className="p-3 rounded-[8px] bg-[var(--pastel-mint)] border border-[var(--pastel-mint-edge)] flex flex-col gap-2">
              <p className="m-0 text-[12.5px] font-semibold text-foreground">
                新令牌仅显示这一次，请立即复制保存：
              </p>
              <code className="block p-2 rounded-[6px] bg-card text-[12px] break-all select-all">
                {newlyIssuedToken}
              </code>
              <Button
                type="button"
                size="sm"
                onClick={async () => {
                  const ok = await copyText(newlyIssuedToken);
                  toast(ok ? "令牌已复制" : "复制失败", ok ? "success" : "error");
                }}
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                复制令牌
              </Button>
            </div>
          )}

          {showIssueTokenForm ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleIssueToken();
              }}
              className="flex flex-col gap-2.5 p-3 rounded-[8px] bg-muted/50 border border-border"
            >
              <input
                type="text"
                value={tokenName}
                onChange={(e) => setTokenName(e.target.value)}
                placeholder="令牌用途，如：Android 手机"
                aria-label="令牌名称"
                required
                className="h-9 rounded-[6px] border border-border bg-background px-2.5 text-[13.5px] text-foreground focus:outline-none focus:border-primary"
              />
              <div className="flex items-center gap-1.5">
                {TOKEN_EXPIRY_CHOICES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    aria-pressed={tokenExpiryDays === c.value}
                    onClick={() => setTokenExpiryDays(c.value)}
                    className={cn(
                      "flex-1 h-8 rounded-[6px] text-[12.5px] cursor-pointer",
                      tokenExpiryDays === c.value
                        ? "bg-card text-foreground font-semibold ic-selected"
                        : "bg-background text-muted-foreground",
                    )}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowIssueTokenForm(false)}
                >
                  取消
                </Button>
                <Button type="submit" size="sm" disabled={issuingToken}>
                  {issuingToken ? "生成中…" : "签发令牌"}
                </Button>
              </div>
            </form>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowIssueTokenForm(true)}
              className="self-start"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              新建访问令牌
            </Button>
          )}

          {apiTokens.length > 0 ? (
            <ul className="list-none m-0 p-0 divide-y divide-border max-h-60 overflow-y-auto">
              {apiTokens.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold text-foreground truncate">
                      {t.name}
                    </div>
                    <div className="text-[11.5px] text-muted-foreground tabular-nums">
                      {t.tokenPrefix}… · 最近使用：{formatShortDate(t.lastUsedAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void revokeApiToken(t.id)}
                    aria-label={`吊销令牌 ${t.name}`}
                    className="grid place-items-center w-8 h-8 rounded-[6px] text-muted-foreground hover:text-[#C4483E] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted-foreground m-0">暂无已签发的访问令牌</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: Clear / Restore Demo Data */}
      <Dialog
        open={modal === "clearDemo" || modal === "restoreDemo"}
        onOpenChange={(o) => {
          if (!o && !demoBusy) setModal(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {modal === "clearDemo" ? "清空示例数据？" : "恢复示例数据？"}
            </DialogTitle>
            <DialogDescription>
              {modal === "clearDemo"
                ? "仅清空所选范围的内置示例。自建聚餐（包括已归档）用到的示例菜谱和相关点单会保留。"
                : "补回所选范围内缺少的示例，不覆盖已有记录。"}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2 py-1">
            <span className="text-[12.5px] font-medium text-muted-foreground">操作范围</span>
            <SegmentedControl<DemoDataScope>
              ariaLabel="选择示例数据操作范围"
              size="sm"
              value={demoScope}
              onChange={setDemoScope}
              options={[
                { value: "all", label: "全部（日程 + 厨房）" },
                { value: "planner", label: "仅日程" },
                { value: "kitchen", label: "仅厨房" },
              ]}
            />
          </div>

          <DialogFooter className="grid grid-cols-2 gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={demoBusy}
              onClick={() => setModal(null)}
            >
              取消
            </Button>
            {modal === "clearDemo" ? (
              <Button
                type="button"
                variant="destructive"
                disabled={demoBusy}
                onClick={async () => {
                  setDemoBusy(true);
                  try {
                    const ok = await clearDemoData(demoScope);
                    if (ok) setModal(null);
                  } finally {
                    setDemoBusy(false);
                  }
                }}
              >
                {demoBusy ? "清空中…" : "确认清空"}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={demoBusy}
                onClick={async () => {
                  setDemoBusy(true);
                  try {
                    const ok = await restoreDemoData(demoScope);
                    if (ok) setModal(null);
                  } finally {
                    setDemoBusy(false);
                  }
                }}
              >
                {demoBusy ? "恢复中…" : "确认恢复"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SettingsRow({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full py-3 flex items-center gap-3 text-left cursor-pointer hover:bg-muted/40 -mx-2 px-2 rounded-[6px] transition-colors"
    >
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium text-foreground">{title}</span>
        <span className="block text-[12px] text-muted-foreground truncate mt-0.5">{subtitle}</span>
      </span>
      <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
    </button>
  );
}

export default SettingsPage;
