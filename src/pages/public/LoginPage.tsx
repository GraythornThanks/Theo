import React, { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Fingerprint,
  RefreshCw,
  WifiOff,
  KeyRound,
  Lock,
  Server,
  Sparkles,
} from "lucide-react";
import { resolveDefaultServerOrigin } from "@/adapters/apiRepository";
import { isNativePlatform } from "@/adapters/device";
import { TheoMark } from "@/components/contour/TheoMark";
import { ContourDrawing } from "@/components/contour/ContourDrawing";
import { Button } from "@/components/ui/button";
import { ScreenTitle } from "@/components/ui/screen-title";
import { SegmentedControl } from "@/components/ui/segmented";
import { useAuthStore } from "@/stores/authStore";
import { toast } from "@/stores/toastStore";

type LoginMode = "password" | "token";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const authenticated = useAuthStore((s) => s.authenticated);
  const needsBootstrap = useAuthStore((s) => s.needsBootstrap);
  const loading = useAuthStore((s) => s.loading);
  const serverOrigin = useAuthStore((s) => s.serverOrigin);
  const bootstrapOwner = useAuthStore((s) => s.bootstrapOwner);
  const login = useAuthStore((s) => s.login);
  const loginByToken = useAuthStore((s) => s.loginByToken);
  const setServerOrigin = useAuthStore((s) => s.setServerOrigin);
  const retry = useAuthStore(s => s.initApp);
  const unlock = useAuthStore(s => s.unlockOffline);
  const offlineAt = useAuthStore(s => s.offlineAvailableAt);
  const syncError = useAuthStore(s => s.lastSyncError);
  const unreachable = useAuthStore(s => s.syncStatus === "offline");
  const [unlockError, setUnlockError] = useState("");

  const [mode, setMode] = useState<LoginMode>("password");
  const [setupKey, setSetupKey] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const defaultOrigin = resolveDefaultServerOrigin() ||
    (typeof window !== "undefined" && !isNativePlatform() && !import.meta.env.VITE_API_BASE_URL
      ? window.location.origin
      : "");
  const activeOrigin = serverOrigin || defaultOrigin;
  const [serverOpen, setServerOpen] = useState(false);
  const [originDraft, setOriginDraft] = useState(activeOrigin);
  const [savingOrigin, setSavingOrigin] = useState(false);

  const fromPath =
    (location.state as { from?: string } | null)?.from || "/tasks";

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = needsBootstrap
        ? "初始化账号 | Theo"
        : "登录 | Theo";
    }
  }, [needsBootstrap]);

  useEffect(() => {
    setOriginDraft(activeOrigin);
  }, [activeOrigin]);

  useEffect(() => {
    if (!unreachable || authenticated || loading || savingOrigin) return;
    const reconnect = () => void retry();
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [unreachable, authenticated, loading, savingOrigin, retry]);

  if (authenticated) {
    return <Navigate to={fromPath} replace />;
  }

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const cleanUser = username.trim();
    if (cleanUser.length < 2) {
      setErrorMsg("账号名至少需要 2 个字符");
      return;
    }
    if (password.trim().length < 4) {
      setErrorMsg("密码至少需要 4 位字符");
      return;
    }
    try {
      await bootstrapOwner({
        setupKey,
        username: cleanUser,
        password: password.trim(),
        deviceLabel: typeof navigator !== "undefined" ? navigator.platform || "Web" : "Web",
      });
      navigate(fromPath, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "初始化失败，请检查服务器连接");
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      if (mode === "token") {
        if (!accessToken.trim()) {
          setErrorMsg("请输入访问令牌");
          return;
        }
        await loginByToken(accessToken.trim());
      } else {
        if (!username.trim() || !password) {
          setErrorMsg("请输入账号和密码");
          return;
        }
        await login({
          username: username.trim(),
          password,
          deviceLabel: typeof navigator !== "undefined" ? navigator.platform || "Web" : "Web",
        });
      }
      navigate(fromPath, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "登录失败，请检查账号或服务器地址");
    }
  };

  const saveOrigin = async (origin: string) => {
    setSavingOrigin(true);
    setErrorMsg("");
    try {
      const saved = await setServerOrigin(origin === defaultOrigin ? "" : origin);
      setOriginDraft(saved || defaultOrigin);
      if (useAuthStore.getState().lastSyncError) return;
      toast({
        message: saved ? `服务器地址已设为 ${saved}` : "已恢复默认服务器",
        tone: "success",
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : "无法保存服务器地址", "error");
    } finally {
      setSavingOrigin(false);
    }
  };

  return (
    <div className="login-view min-h-[100dvh] w-full bg-background text-foreground flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[440px] space-y-5">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-3">
          <div className="flex items-center gap-2.5">
            <TheoMark size={40} />
            <ScreenTitle
              bold={needsBootstrap ? "初始化" : "Theo"}
              light={needsBootstrap ? " 李娃的空间" : undefined}
              className="text-[22px] sm:text-[24px]"
            />
          </div>

          <ContourDrawing variant="login" className="login-drawing w-[152px] h-[112px]" />

          {needsBootstrap && (
            <p className="text-[13.5px] text-muted-foreground max-w-[340px]">
              首次使用，请输入部署时设置的初始化密钥，为李娃创建登录账号。
            </p>
          )}
        </div>

        {(syncError || offlineAt || unlockError) && (
          <section className="ic-card p-4 space-y-3" aria-label="连接状态">
            {syncError && <p role="status" className="flex items-start gap-2 text-[13px] leading-5">
              {unreachable && <WifiOff size={16} className="mt-0.5 shrink-0 text-muted-foreground" />}
              {syncError}
            </p>}
            {offlineAt && <p className="text-[12.5px] text-muted-foreground">
              上次同步于 {new Date(offlineAt).toLocaleString("zh-CN", { hour12: false })}。解锁后可使用本机数据，联网后自动同步。
            </p>}
            {unlockError && <p role="alert" className="text-[13px] text-destructive">{unlockError}</p>}
            {(unreachable || offlineAt) && <div className="flex gap-2">
              {offlineAt && <Button className="flex-1" disabled={loading || savingOrigin} onClick={async () => {
                setUnlockError("");
                try { await unlock(); }
                catch (err) { setUnlockError(err instanceof Error ? err.message : "无法完成系统验证"); }
              }}>
                <Fingerprint size={18} />离线解锁
              </Button>}
              <Button variant="secondary" disabled={loading || savingOrigin} onClick={() => {
                setErrorMsg("");
                setUnlockError("");
                void retry();
              }}><RefreshCw size={16} />重新连接</Button>
            </div>}
          </section>
        )}

        {/* Main Card */}
        <div className="rounded-[8px] bg-card p-6 shadow-[var(--shadow-card)] space-y-5">
          {needsBootstrap ? (
            <form onSubmit={handleBootstrapSubmit} className="space-y-4">
              <div className="flex items-center gap-2 rounded-[6px] bg-[var(--pastel-mint)] px-3 py-2 text-[12.5px] font-medium text-foreground">
                <Sparkles className="h-4 w-4 shrink-0 text-primary" />
                <span>仅在首次初始化时需要密钥</span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="theo-setup-key" className="block text-[12.5px] font-medium text-muted-foreground">
                  初始化密钥
                </label>
                <input
                  id="theo-setup-key"
                  type="password"
                  autoComplete="off"
                  value={setupKey}
                  onChange={(e) => setSetupKey(e.target.value)}
                  required
                  className="h-11 w-full rounded-[6px] bg-background px-3.5 text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--ic-ink)]"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="theo-bootstrap-username"
                  className="block text-[12.5px] font-medium text-muted-foreground"
                >
                  登录账号
                </label>
                <input
                  id="theo-bootstrap-username"
                  name="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="例如：owner 或你的昵称"
                  autoComplete="username"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  enterKeyHint="next"
                  required
                  minLength={2}
                  maxLength={32}
                  className="h-11 w-full rounded-[6px] bg-background px-3.5 text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--ic-ink)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="theo-bootstrap-password"
                  className="block text-[12.5px] font-medium text-muted-foreground"
                >
                  设置密码（至少 4 位）
                </label>
                <div className="relative">
                  <input
                    id="theo-bootstrap-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="请设置登录密码"
                    autoComplete="new-password"
                    enterKeyHint="done"
                    required
                    minLength={4}
                    className="h-11 w-full rounded-[6px] bg-background pl-3.5 pr-10 text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--ic-ink)]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "隐藏密码" : "显示密码"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 grid place-items-center h-8 w-8 rounded-[5px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <p role="alert" className="text-[13px] font-medium text-destructive">
                  {errorMsg}
                </p>
              )}

              <Button
                type="submit"
                size="slab"
                disabled={loading || savingOrigin}
              >
                {loading ? "正在初始化..." : "创建账号并进入"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="flex justify-center">
                <SegmentedControl<LoginMode>
                  ariaLabel="登录方式"
                  value={mode}
                  onChange={(next) => {
                    setMode(next);
                    setErrorMsg("");
                  }}
                  options={[
                    {
                      value: "password",
                      label: "账号密码",
                      icon: <Lock className="h-3.5 w-3.5" />,
                    },
                    {
                      value: "token",
                      label: "访问令牌",
                      icon: <KeyRound className="h-3.5 w-3.5" />,
                    },
                  ]}
                />
              </div>

              {mode === "password" ? (
                <>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="theo-login-username"
                      className="block text-[12.5px] font-medium text-muted-foreground"
                    >
                      账号
                    </label>
                    <input
                      id="theo-login-username"
                      name="username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="输入账号名"
                      autoComplete="username"
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                      enterKeyHint="next"
                      required
                      className="h-11 w-full rounded-[6px] bg-background px-3.5 text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--ic-ink)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="theo-login-password"
                      className="block text-[12.5px] font-medium text-muted-foreground"
                    >
                      密码
                    </label>
                    <div className="relative">
                      <input
                        id="theo-login-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="输入密码"
                        autoComplete="current-password"
                        enterKeyHint="done"
                        required
                        className="h-11 w-full rounded-[6px] bg-background pl-3.5 pr-10 text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--ic-ink)]"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "隐藏密码" : "显示密码"}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 grid place-items-center h-8 w-8 rounded-[5px] text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="theo-login-token"
                    className="block text-[12.5px] font-medium text-muted-foreground"
                  >
                    访问令牌（thk_ / ths_）
                  </label>
                  <input
                    id="theo-login-token"
                    name="accessToken"
                    type="text"
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    placeholder="粘贴个人访问令牌"
                    autoComplete="off"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    enterKeyHint="done"
                    required
                    className="h-11 w-full rounded-[6px] bg-background px-3.5 text-[14px] font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--ic-ink)]"
                  />
                </div>
              )}

              {errorMsg && (
                <p role="alert" className="text-[13px] font-medium text-destructive">
                  {errorMsg}
                </p>
              )}

              <Button type="submit" size="slab" disabled={loading || savingOrigin}>
                {loading ? "登录中..." : "进入 Theo"}
              </Button>
            </form>
          )}
        </div>

        {/* Collapsible Runtime Server Origin Settings */}
        <div className="rounded-[8px] bg-card shadow-[var(--shadow-card)] overflow-hidden">
          <button
            type="button"
            onClick={() => setServerOpen((v) => !v)}
            aria-expanded={serverOpen}
            className="flex w-full items-center justify-between px-4 py-3 text-[13px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2 pr-2">
              <Server className="h-4 w-4 shrink-0" />
              <span className="shrink-0">服务器连接设置</span>
              <span className="truncate text-[11.5px] text-muted-foreground/80">
                {activeOrigin || "当前同源"}
              </span>
            </span>
            {serverOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {serverOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveOrigin(originDraft);
              }}
              className="border-t border-border px-4 py-3.5 space-y-3"
            >
              <div className="space-y-1">
                <label
                  htmlFor="theo-server-origin"
                  className="block text-[12px] text-muted-foreground"
                >
                  服务器地址
                </label>
                <input
                  id="theo-server-origin"
                  type="url"
                  value={originDraft}
                  onChange={(e) => setOriginDraft(e.target.value)}
                  placeholder={defaultOrigin || "https://theo.example.com"}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  className="h-9 w-full rounded-[6px] bg-background px-3 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--ic-ink)]"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                {(activeOrigin !== defaultOrigin || originDraft !== defaultOrigin) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={savingOrigin || loading}
                    onClick={() => void saveOrigin("")}
                  >
                    恢复默认
                  </Button>
                )}
                <Button type="submit" size="sm" variant="secondary" disabled={savingOrigin || loading}>
                  {savingOrigin ? "检测中..." : "保存并检测"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
