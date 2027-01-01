import React, { Suspense, useEffect } from "react";
import {
  BrowserRouter,
  matchPath,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { applyThemeToDocument, storage, SYNC_STORAGE_KEYS } from "@/adapters/storage";
import { usePlannerStore } from "@/stores/plannerStore";
import { SyncConflictDialog } from "@/components/shell/SyncConflictDialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TheoShell } from "@/components/shell/TheoShell";
import { PlannerNotices } from "@/components/planner/PlannerNotices";
import { ToastHost } from "@/components/shell/ToastHost";
import { TasksPage } from "@/pages/planner/TasksPage";
import { CalendarPage } from "@/pages/planner/CalendarPage";
import { MatrixPage } from "@/pages/planner/MatrixPage";
import { NotesPage } from "@/pages/notes/NotesPage";
import { ShareCapture } from "@/pages/notes/ShareCapture";
import { HabitsPage } from "@/pages/planner/HabitsPage";
import { RecipesPage } from "@/pages/kitchen/RecipesPage";
import { RecipeDetailPage } from "@/pages/kitchen/RecipeDetailPage";
import { RecipeEditPage } from "@/pages/kitchen/RecipeEditPage";
import { CookModePage } from "@/pages/kitchen/CookModePage";
import { TagsManagePage } from "@/pages/kitchen/TagsManagePage";
import { EventsPage } from "@/pages/kitchen/EventsPage";
import { EventMatchPage } from "@/pages/kitchen/EventMatchPage";
import { KitchenPage } from "@/pages/kitchen/KitchenPage";
import { SettingsPage } from "@/pages/settings/SettingsPage";
import { LoginPage } from "@/pages/public/LoginPage";
import { useRecipeStore } from "@/stores/recipeStore";
import { useAuthStore } from "@/stores/authStore";

// Strict zero-trust lazy boundary for guest invite page
const InvitePage = React.lazy(() => import("@/pages/public/InvitePage"));

export function RequireAuth() {
  const location = useLocation();
  const initialized = useAuthStore((s) => s.initialized);
  const authenticated = useAuthStore((s) => s.authenticated && s.role === "owner");

  if (!initialized) {
    return (
      <div className="min-h-[100dvh] w-full bg-background text-foreground grid place-items-center p-6">
        <div className="flex flex-col items-center gap-3">
          <img src="/icon.svg" alt="" width={40} height={40} />
          <p className="text-[13.5px] text-muted-foreground">正在连接 Theo 空间...</p>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  return <Outlet />;
}

const pageTitles: Record<string, string> = {
  "/notes": "随手记",
  "/recipes": "私房菜本",
  "/recipes/new": "新建菜谱",
  "/tags": "菜谱分类",
  "/events": "聚餐点菜",
  "/events/match": "聚餐选菜",
  "/settings": "系统设置",
  "/invite": "好友点菜",
};

function usePageTitle() {
  const { pathname, search } = useLocation();
  const path = pathname.replace(/\/$/, "");
  const recipeId = matchPath("/recipes/:id/*", path)?.params.id;
  const name = useRecipeStore((s) => recipeId && s.recipes.find((r) => r.id === recipeId)?.title);
  useEffect(() => {
    let title = pageTitles[path];
    if (path === "/kitchen") {
      title = new URLSearchParams(search).get("tab") === "fridge" ? "冰箱库存" : "买菜清单";
    } else if (!title && recipeId) {
      const action = path.endsWith("/edit") ? "编辑菜谱" : path.endsWith("/cook") ? "跟做" : "菜谱详情";
      title = name ? `${name} · ${action}` : action;
    }
    // Login and planner pages set their own dynamic titles.
    if (title) document.title = `${title} | Theo`;
  }, [path, search, recipeId, name]);
}

export function AppRoutes() {
  const location = useLocation();
  usePageTitle();
  return (
    <Routes>
      {/* Chromeless Public Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/invite"
        element={
          <Suspense
            fallback={
              <div className="min-h-dvh bg-background text-foreground grid place-items-center p-6 text-[13.5px] text-muted-foreground">
                正在打开点菜菜单…
              </div>
            }
          >
            <InvitePage key={location.search} />
          </Suspense>
        }
      />

      {/* Protected Routes */}
      <Route element={<RequireAuth />}>
        {/* Chromeless Dark Cook Mode (outside TheoShell) */}
        <Route path="/recipes/:id/cook" element={<CookModePage />} />

        {/* Standard Dual-Domain Workspace inside TheoShell */}
        <Route element={<TheoShell />}>
          <Route index element={<Navigate to="/tasks" replace />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/matrix" element={<MatrixPage />} />
          <Route path="/habits" element={<HabitsPage />} />
          <Route path="/notes" element={<NotesPage />} />
          <Route path="/recipes" element={<RecipesPage />} />
          <Route path="/recipes/new" element={<RecipeEditPage />} />
          <Route path="/recipes/:id" element={<RecipeDetailPage />} />
          <Route path="/recipes/:id/edit" element={<RecipeEditPage />} />
          <Route path="/tags" element={<TagsManagePage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/match" element={<EventMatchPage />} />
          <Route path="/kitchen" element={<KitchenPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/manage" element={<Navigate to="/settings" replace />} />
          <Route path="*" element={<Navigate to="/tasks" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}

function AppBootstrap({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const initApp = useAuthStore((s) => s.initApp);
  const refreshSnapshot = useAuthStore((s) => s.refreshSnapshot);
  const authenticated = useAuthStore((s) => s.authenticated);

  const isPublicInvite = /^\/invite\/?$/i.test(location.pathname);

  // Initial auth + snapshot hydration (skipped on zero-trust /invite route)
  useEffect(() => {
    if (isPublicInvite) return;
    void initApp();
  }, [initApp, isPublicInvite]);

  // The device appearance also applies before sign-in and on standalone invite links.
  useEffect(() => {
    applyThemeToDocument(storage.getTheme());
    const scheme = window.matchMedia?.("(prefers-color-scheme: dark)");
    const syncTheme = () => {
      if (storage.getTheme() === "system") applyThemeToDocument("system");
    };
    const syncTab = (event: StorageEvent) => {
      if (event.key !== SYNC_STORAGE_KEYS.APPEARANCE && event.key !== SYNC_STORAGE_KEYS.THEME &&
          event.key !== SYNC_STORAGE_KEYS.LEGACY_THEME && event.key !== null) return;
      const theme = storage.getTheme();
      const appearance = storage.getAppearance();
      applyThemeToDocument(theme, appearance);
      usePlannerStore.setState(state => ({ theme, appearance, ui: { ...state.ui, theme } }));
    };
    scheme?.addEventListener("change", syncTheme);
    window.addEventListener("storage", syncTab);
    return () => {
      scheme?.removeEventListener("change", syncTheme);
      window.removeEventListener("storage", syncTab);
    };
  }, []);

  // Poll only authenticated foreground views. Guest links have a separate,
  // restricted API. Never run the owner's timer on that route.
  useEffect(() => {
    if (isPublicInvite || !authenticated) return;
    let active = true;
    const sync = () => {
      if (active && !document.hidden && navigator.onLine !== false) void refreshSnapshot();
    };
    const offline = () => {
      useAuthStore.setState({ syncStatus: "offline", lastSyncError: "设备未联网，恢复连接后自动同步" });
    };
    const interval = window.setInterval(() => {
      const state = useAuthStore.getState();
      // Legacy servers lack the lightweight cursor. Avoid a full download every five seconds.
      if (state.revision != null || !state.lastSyncedAt || state.pendingMutations || state.lastSyncError) sync();
    }, 5000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    window.addEventListener("offline", offline);
    window.addEventListener("focus", sync);
    const listener = Capacitor.isNativePlatform()
      ? CapApp.addListener("appStateChange", ({ isActive }) => {
          active = isActive;
          if (isActive) sync();
        })
      : null;
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", offline);
      window.removeEventListener("focus", sync);
      void listener?.then(handle => handle.remove());
    };
  }, [authenticated, isPublicInvite, refreshSnapshot]);

  // Capacitor Android hardware back button handling
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const backHandle = CapApp.addListener("backButton", ({ canGoBack }) => {
      // Let Radix dismiss only its top layer, including a dialog over a sheet.
      if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        return;
      }
      if (canGoBack) {
        navigate(-1);
      } else {
        void CapApp.exitApp();
      }
    });
    return () => {
      void backHandle.then((handle) => handle.remove());
    };
  }, [navigate]);

  return isPublicInvite ? children : (
    <PlannerNotices>
      {children}
      {authenticated && <SyncConflictDialog />}
      {authenticated && <ShareCapture />}
    </PlannerNotices>
  );
}

export default function App() {
  return (
    <TooltipProvider delayDuration={300}>
      <BrowserRouter>
        <AppBootstrap>
          <AppRoutes />
          <ToastHost />
        </AppBootstrap>
      </BrowserRouter>
    </TooltipProvider>
  );
}
