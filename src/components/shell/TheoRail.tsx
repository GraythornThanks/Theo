import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  ChefHat,
  LayoutGrid,
  NotebookPen,
  RefreshCw,
  ShoppingBasket,
  SlidersHorizontal,
  UtensilsCrossed,
} from "lucide-react";
import { TheoMark } from "@/components/contour/TheoMark";
import { cn } from "@/lib/utils";
import { storage } from "@/adapters/storage";
import { useAuthStore } from "@/stores/authStore";
import { useKitchenStore } from "@/stores/kitchenStore";
import { useTimerStore } from "@/stores/timerStore";

interface NavItemDef {
  path: string;
  label: string;
  shortcut: string;
  domain: "planner" | "kitchen" | "settings";
}

const PLANNER_NAV: NavItemDef[] = [
  { path: "/tasks", label: "任务", shortcut: "1", domain: "planner" },
  { path: "/calendar", label: "日历", shortcut: "2", domain: "planner" },
  { path: "/matrix", label: "四象限", shortcut: "3", domain: "planner" },
  { path: "/habits", label: "习惯", shortcut: "4", domain: "planner" },
];

const NOTE_NAV: NavItemDef = { path: "/notes", label: "随手记", shortcut: "9", domain: "planner" };

const KITCHEN_NAV: NavItemDef[] = [
  { path: "/recipes", label: "菜本", shortcut: "5", domain: "kitchen" },
  { path: "/events", label: "聚餐", shortcut: "6", domain: "kitchen" },
  { path: "/kitchen", label: "采购", shortcut: "7", domain: "kitchen" },
];

function isPathInKitchen(pathname: string): boolean {
  return (
    pathname.startsWith("/recipes") ||
    pathname.startsWith("/events") ||
    pathname.startsWith("/kitchen") ||
    pathname.startsWith("/tags") ||
    pathname.startsWith("/settings")
  );
}

export function isKitchenSubFlowRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/recipes/") ||
    pathname === "/events/match" ||
    pathname === "/tags" ||
    pathname.startsWith("/tags/")
  );
}

function isPathInPlanner(pathname: string): boolean {
  return (
    pathname.startsWith("/tasks") ||
    pathname.startsWith("/calendar") ||
    pathname.startsWith("/matrix") ||
    pathname.startsWith("/habits")
  );
}

function LiveCalendarIcon({ active }: { active: boolean }) {
  const day = new Date().getDate();
  return (
    <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" aria-hidden="true">
      <rect
        x="3.5"
        y="5"
        width="17"
        height="15.5"
        rx="2.5"
        fill={active ? "color-mix(in oklab, var(--primary) 22%, transparent)" : "none"}
        stroke="currentColor"
        strokeWidth={active ? "1.9" : "1.6"}
      />
      <path
        d="M3.5 9.6h17M8.5 3v3.5M15.5 3v3.5"
        stroke="currentColor"
        strokeWidth={active ? "1.9" : "1.6"}
        strokeLinecap="round"
      />
      <text
        x="12"
        y="17.5"
        textAnchor="middle"
        fontSize="7.8"
        fontWeight="700"
        fill="currentColor"
        fontFamily="var(--font-sans)"
      >
        {day}
      </text>
    </svg>
  );
}

function NavIcon({ path, active }: { path: string; active: boolean }) {
  const cls = "h-[20px] w-[20px]";
  const sw = active ? 2.1 : 1.6;
  if (path === "/tasks") return <CheckSquare className={cls} strokeWidth={sw} />;
  if (path === "/calendar") return <LiveCalendarIcon active={active} />;
  if (path === "/matrix") return <LayoutGrid className={cls} strokeWidth={sw} />;
  if (path === "/habits") return <RefreshCw className={cls} strokeWidth={sw} />;
  if (path === "/notes") return <NotebookPen className={cls} strokeWidth={sw} />;
  if (path === "/recipes") return <BookOpen className={cls} strokeWidth={sw} />;
  if (path === "/events") return <UtensilsCrossed className={cls} strokeWidth={sw} />;
  if (path === "/kitchen") return <ShoppingBasket className={cls} strokeWidth={sw} />;
  return <SlidersHorizontal className={cls} strokeWidth={sw} />;
}

export function TheoRail({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();

  const syncStatus = useAuthStore((s) => s.syncStatus);
  const pendingMutations = useAuthStore((s) => s.pendingMutations);

  const activeOrderedCount = useKitchenStore((s) => s.getActiveOrderedCount());
  const pendingShoppingCount = useKitchenStore((s) => s.getPendingShoppingCount());
  const hasRunningTimer = useTimerStore((s) =>
    s.timers.some((t) => t.status === "running")
  );

  const [mobileFace, setMobileFace] = useState<"planner" | "kitchen">(() => {
    if (isPathInKitchen(location.pathname)) return "kitchen";
    if (isPathInPlanner(location.pathname)) return "planner";
    return storage.getUiPrefs().mobileFace;
  });

  useEffect(() => {
    const p = location.pathname;
    if (isPathInPlanner(p)) {
      setMobileFace("planner");
      storage.setUiPrefs({ mobileFace: "planner", lastPlannerPath: p });
    } else if (isPathInKitchen(p)) {
      setMobileFace("kitchen");
      if (p !== "/settings") {
        storage.setUiPrefs({ mobileFace: "kitchen", lastKitchenPath: p });
      } else {
        storage.setUiPrefs({ mobileFace: "kitchen" });
      }
    }
  }, [location.pathname]);

  const isActive = (path: string): boolean => {
    if (path === "/recipes") return location.pathname.startsWith("/recipes");
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  const badgeFor = (path: string): number => {
    if (path === "/events") return activeOrderedCount;
    if (path === "/kitchen") return pendingShoppingCount;
    return 0;
  };

  const goTo = (path: string) => {
    onNavigate?.();
    navigate(path);
  };

  const handleMobileFlip = () => {
    const prefs = storage.getUiPrefs();
    onNavigate?.();
    if (mobileFace === "planner") {
      setMobileFace("kitchen");
      storage.setUiPrefs({ mobileFace: "kitchen" });
      navigate(prefs.lastKitchenPath || "/recipes");
    } else {
      setMobileFace("planner");
      storage.setUiPrefs({ mobileFace: "planner" });
      navigate(prefs.lastPlannerPath || "/tasks");
    }
  };

  const syncDotClass =
    syncStatus === "syncing"
      ? "bg-[#C98223]"
      : syncStatus === "offline" || syncStatus === "error" || pendingMutations > 0
        ? "bg-[#C4483E]"
        : "bg-primary";

  const syncLabel =
    syncStatus === "syncing"
      ? "正在同步"
      : syncStatus === "offline"
        ? `离线暂存 (${pendingMutations})`
        : syncStatus === "error"
          ? "同步异常"
          : "云端已同步";

  const mobileTabs: NavItemDef[] =
    mobileFace === "planner"
      ? PLANNER_NAV
      : [
          ...KITCHEN_NAV,
          { path: "/settings", label: "设置", shortcut: "8", domain: "settings" },
        ];

  const kitchenActivityDot =
    hasRunningTimer
      ? "bg-[#C4483E]"
      : activeOrderedCount > 0 || pendingShoppingCount > 0
        ? "bg-primary"
        : "";

  const hideMobileBar = isKitchenSubFlowRoute(location.pathname);

  return (
    <nav
      aria-label="主导航"
      className={cn(
        "theo-nav bg-card z-30 select-none shrink-0",
        hideMobileBar ? "hidden md:flex" : "flex",
        // Mobile fixed bottom bar
        "safe-bottom-bar fixed inset-x-0 bottom-0 flex-row items-center justify-around px-1.5 pt-1.5 shadow-[var(--shadow-bar)]",
        // Desktop rail, shared with the fixed kitchen action bars
        "md:static md:overflow-y-auto md:[&>*]:shrink-0 md:inset-auto md:h-full md:w-[var(--nav-width)] md:flex-col md:justify-start md:gap-1 md:px-0 md:py-3.5 md:shadow-none md:border-r md:border-border"
      )}
    >
      {/* Desktop brand mark */}
      <button
        type="button"
        onClick={() => goTo("/tasks")}
        aria-label="Theo 首页"
        title="Theo · 日程与私房厨房"
        className="nav-brand hidden md:block h-9 w-9 shrink-0 mb-2.5 rounded-[8px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ic-ink)] focus-visible:ring-offset-2"
      >
        <TheoMark size={36} />
        <span aria-hidden="true">Theo</span>
      </button>

      {/* Desktop Rail */}
      <div className="nav-sections hidden md:flex flex-col items-center gap-1 w-full">
        {[...PLANNER_NAV, NOTE_NAV].map((item) => {
          const active = isActive(item.path);
          return (
            <button
              key={item.path}
              type="button"
              aria-current={active ? "page" : undefined}
              title={`${item.label}（${item.shortcut}）`}
              onClick={() => goTo(item.path)}
              className={cn(
                "nav-item relative flex flex-col items-center justify-center gap-1 rounded-[6px] h-[48px] w-[52px] transition-colors cursor-pointer",
                active
                  ? "text-primary font-semibold bg-[color-mix(in_oklab,var(--primary)_9%,transparent)]"
                  : "text-[var(--ic-tab-rest)] hover:text-foreground hover:bg-[var(--ic-hover)] font-medium"
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="nav-mark absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-[2px] bg-primary"
                />
              )}
              <NavIcon path={item.path} active={active} />
              <span className="nav-label text-[10.5px] leading-none">{item.label}</span>
            </button>
          );
        })}

        <div aria-hidden="true" className="nav-divider w-8 h-px bg-border my-1.5" />

        {KITCHEN_NAV.map((item) => {
          const active = isActive(item.path);
          const count = badgeFor(item.path);
          return (
            <button
              key={item.path}
              type="button"
              aria-current={active ? "page" : undefined}
              title={`${item.label}（${item.shortcut}）`}
              onClick={() => goTo(item.path)}
              className={cn(
                "nav-item relative flex flex-col items-center justify-center gap-1 rounded-[6px] h-[48px] w-[52px] transition-colors cursor-pointer",
                active
                  ? "text-primary font-semibold bg-[color-mix(in_oklab,var(--primary)_9%,transparent)]"
                  : "text-[var(--ic-tab-rest)] hover:text-foreground hover:bg-[var(--ic-hover)] font-medium"
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="nav-mark absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-[2px] bg-primary"
                />
              )}
              <NavIcon path={item.path} active={active} />
              <span className="nav-label text-[10.5px] leading-none">{item.label}</span>
              {count > 0 && (
                <span className="nav-count absolute right-1 top-1 min-w-[16px] h-4 px-1 rounded-[5px] bg-primary text-primary-foreground text-[10px] font-semibold leading-4 text-center tabular-nums">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Desktop Bottom Settings [8] + Sync Dot */}
      <button
        type="button"
        aria-current={isActive("/settings") ? "page" : undefined}
        title={`设置（8）· ${syncLabel}`}
        onClick={() => goTo("/settings")}
        className={cn(
          "nav-item nav-settings hidden md:flex relative mt-auto flex-col items-center justify-center gap-1 rounded-[6px] h-[48px] w-[52px] transition-colors cursor-pointer",
          isActive("/settings")
            ? "text-primary font-semibold bg-[color-mix(in_oklab,var(--primary)_9%,transparent)]"
            : "text-[var(--ic-tab-rest)] hover:text-foreground hover:bg-[var(--ic-hover)] font-medium"
        )}
      >
        {isActive("/settings") && (
          <span
            aria-hidden="true"
            className="nav-mark absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-[2px] bg-primary"
          />
        )}
        <span
          title={syncLabel}
          className={cn(
            "nav-status absolute right-2 top-1.5 h-2 w-2 rounded-full",
            syncDotClass
          )}
        />
        <SlidersHorizontal
          className="h-[20px] w-[20px]"
          strokeWidth={isActive("/settings") ? 2.1 : 1.6}
        />
        <span className="nav-label text-[10.5px] leading-none">设置</span>
      </button>

      {/* Mobile Dual-Face Bottom Bar */}
      <div className="nav-tabs flex md:hidden flex-1 flex-row items-center justify-around">
        {[...mobileTabs, NOTE_NAV].map((item) => {
          const active = isActive(item.path);
          const count = badgeFor(item.path);
          return (
            <button
              key={item.path}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => goTo(item.path)}
              className={cn(
                "nav-tab relative flex flex-col items-center justify-center gap-1 rounded-[6px] min-h-[44px] min-w-0 flex-1 px-1 py-1 transition-colors cursor-pointer",
                active
                  ? "text-primary font-semibold"
                  : "text-[var(--ic-tab-rest)] hover:text-foreground font-medium"
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="nav-mark absolute top-0 left-3 right-3 h-[2px] rounded-[2px] bg-primary"
                />
              )}
              <NavIcon path={item.path} active={active} />
              <span className="nav-label text-[10.5px] leading-none">{item.label}</span>
              {count > 0 && (
                <span className="absolute right-1.5 top-0.5 min-w-[15px] h-[15px] px-1 rounded-[5px] bg-primary text-primary-foreground text-[9.5px] font-semibold leading-[15px] text-center tabular-nums">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </button>
          );
        })}

        {/* Dual-Face Flip Button (效率 ⇄ 厨房) */}
        <button
          type="button"
          onClick={handleMobileFlip}
          aria-label={mobileFace === "planner" ? "切换到厨房" : "切换到日程"}
          className="nav-flip nav-tab relative flex flex-col items-center justify-center gap-1 rounded-[6px] min-h-[44px] min-w-0 flex-1 px-1.5 py-1 bg-[var(--pastel-mint)] text-foreground font-semibold cursor-pointer active:opacity-85"
        >
          {mobileFace === "planner" && kitchenActivityDot && (
            <span
              aria-hidden="true"
              className={cn(
                "absolute right-1.5 top-1 h-2 w-2 rounded-full",
                kitchenActivityDot
              )}
            />
          )}
          {mobileFace === "planner" ? (
            <ChefHat className="h-[20px] w-[20px]" strokeWidth={1.9} />
          ) : (
            <CalendarDays className="h-[20px] w-[20px]" strokeWidth={1.9} />
          )}
          <span className="nav-label text-[10.5px] leading-none">
            {mobileFace === "planner" ? "厨房" : "日程"}
          </span>
        </button>
      </div>
    </nav>
  );
}
