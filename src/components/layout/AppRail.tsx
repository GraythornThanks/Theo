import React from "react";
import { CheckSquare, LayoutGrid, RefreshCw, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import type { ModuleKey } from "@/types/domain";

/**
 * Dynamic Calendar Icon showing today's day-of-month, matching Icemint Contour two-tone style.
 */
function LiveCalendarIcon({ active }: { active: boolean }) {
  const day = new Date().getDate();
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" aria-hidden="true">
      <rect
        x="3.5"
        y="5"
        width="17"
        height="15.5"
        rx="2.5"
        fill={active ? "color-mix(in oklab, var(--primary) 22%, transparent)" : "none"}
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M3.5 9.6h17M8.5 3v3.5M15.5 3v3.5"
        stroke="currentColor"
        strokeWidth="1.6"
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

const NAV_ITEMS: Array<{ key: ModuleKey; label: string; shortcut: string }> = [
  { key: "tasks", label: "任务", shortcut: "1" },
  { key: "calendar", label: "日历", shortcut: "2" },
  { key: "matrix", label: "四象限", shortcut: "3" },
  { key: "habits", label: "习惯", shortcut: "4" },
];

export function AppRail() {
  const { data, setUI, setDialog, setMobileDrawerOpen } = useAppStore();
  const activeMod = data.ui.module;

  const renderIcon = (key: ModuleKey, active: boolean) => {
    const cls = "h-[21px] w-[21px]";
    const strokeW = active ? 2 : 1.6;
    if (key === "calendar") return <LiveCalendarIcon active={active} />;
    if (key === "tasks") return <CheckSquare className={cls} strokeWidth={strokeW} />;
    if (key === "matrix") return <LayoutGrid className={cls} strokeWidth={strokeW} />;
    return <RefreshCw className={cls} strokeWidth={strokeW} />;
  };

  return (
    <nav
      aria-label="主导航"
      className={cn(
        "bg-card z-30 flex select-none",
        // Mobile fixed bottom tab bar (DESIGN.md §4 Tab Bar: white, upward shadow, no top hairline, safe-area)
        "fixed inset-x-0 bottom-0 flex-row items-center justify-around px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] shadow-[var(--shadow-bar)]",
        // Desktop 64px vertical left rail
        "md:static md:inset-auto md:h-full md:w-16 md:flex-col md:justify-start md:gap-1.5 md:px-0 md:py-4 md:shadow-none md:border-r md:border-border"
      )}
    >
      {/* Brand Mark (Desktop) — Icemint Contour 5px Icon Tile */}
      <div
        aria-hidden="true"
        title="Theo"
        className="hidden md:grid place-items-center h-9 w-9 mb-3 rounded-[5px] bg-[var(--pastel-mint)] border-[1.5px] border-[var(--ic-ink)] text-foreground font-semibold text-[16px] tracking-tight"
      >
        <span className="relative">
          T
          <span className="absolute -right-1.5 -bottom-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
        </span>
      </div>

      <div className="flex flex-1 flex-row items-center justify-around md:flex-none md:flex-col md:gap-1.5">
        {NAV_ITEMS.map((item) => {
          const active = activeMod === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-current={active ? "page" : undefined}
              title={`${item.label}（${item.shortcut}）`}
              onClick={() => {
                setMobileDrawerOpen(false);
                setUI({ module: item.key, sel: null, habitSel: null });
              }}
              className={cn(
                "flex flex-col items-center justify-center gap-1 rounded-[6px] min-h-[44px] min-w-[54px] md:min-h-[48px] md:w-12 px-1 py-1.5 transition-colors cursor-pointer",
                active
                  ? "text-primary font-semibold"
                  : "text-[var(--ic-tab-rest)] hover:text-foreground hover:bg-[var(--ic-hover)] font-medium"
              )}
            >
              {renderIcon(item.key, active)}
              <span className="text-[10.5px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Settings button (Desktop bottom) */}
      <button
        type="button"
        title="设置"
        aria-label="设置"
        onClick={() => setDialog("settings")}
        className="hidden md:flex mt-auto flex-col items-center justify-center gap-1 rounded-[6px] h-12 w-12 text-[var(--ic-tab-rest)] hover:text-foreground hover:bg-[var(--ic-hover)] transition-colors cursor-pointer"
      >
        <SlidersHorizontal className="h-[20px] w-[20px]" strokeWidth={1.6} />
        <span className="text-[10.5px] leading-none font-medium">设置</span>
      </button>
    </nav>
  );
}
