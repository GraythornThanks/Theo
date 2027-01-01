import React from "react";
import { cn } from "@/lib/utils";
import { usePlannerStore } from "@/stores/plannerStore";
import { TableDrawing } from "./TableDrawing";

/**
 * Icemint Contour v2.0 Signature Illustrations (DESIGN.md §4.8):
 * - 1.5pt near-black Ink stroke (#1F2326 / #EEF3F5 dark), round caps & joins
 * - White & quiet pastel fills
 * - One pale stage disc behind subject (Cream #FDF3E1 on white card, White on mint band)
 * - One straight ground line under everything
 * - Strictly ONE shape filled with Teal (#2BB7BA)
 * - Dual-domain canonical suite: today | habit | timeline | cookbook | banquet | fridge | login
 */
export type ContourVariant =
  | "today"
  | "habit"
  | "timeline"
  | "cookbook"
  | "banquet"
  | "fridge"
  | "login";

interface ContourDrawingProps {
  variant: ContourVariant;
  onMintBand?: boolean;
  className?: string;
}

export function ContourDrawing({
  variant,
  onMintBand = false,
  className,
}: ContourDrawingProps) {
  const appearance = usePlannerStore(state => state.appearance);
  if ((appearance === "celadon" || appearance === "yuzu") &&
      (variant === "today" || variant === "login" || variant === "banquet")) {
    return <TableDrawing appearance={appearance} dinner={variant === "banquet"} className={className} />;
  }
  const discFill = onMintBand ? "var(--card)" : "var(--ic-disc)";

  if (variant === "today") {
    return (
      <svg
        viewBox="0 0 180 124"
        fill="none"
        aria-hidden="true"
        className={cn("select-none shrink-0", className)}
      >
        <circle cx="94" cy="60" r="46" fill={discFill} />
        <path
          d="M136 42c0-4 3-5 3-9M144 45c0-3 2.5-4 2.5-7.5"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <rect
          x="36"
          y="78"
          width="80"
          height="16"
          rx="3"
          fill="var(--pastel-blush)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect
          x="42"
          y="62"
          width="74"
          height="16"
          rx="3"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Single Teal piece: top planner slab */}
        <rect
          x="48"
          y="46"
          width="66"
          height="16"
          rx="3"
          fill="var(--primary)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M58 54h24M52 70h30"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <rect
          x="126"
          y="58"
          width="26"
          height="36"
          rx="5"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M152 66h5a5 5 0 0 1 0 10h-5"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="18"
          y1="94"
          x2="164"
          y2="94"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (variant === "habit") {
    return (
      <svg
        viewBox="0 0 180 120"
        fill="none"
        aria-hidden="true"
        className={cn("select-none shrink-0", className)}
      >
        <circle cx="90" cy="58" r="44" fill={discFill} />
        <path
          d="M90 70V36"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M90 54C75 54 66 44 68 32c11-1 22 7 22 22Z"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Single Teal piece: right leaf */}
        <path
          d="M90 48c14 0 24-9 22-22-11-1-22 8-22 22Z"
          fill="var(--primary)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect
          x="70"
          y="70"
          width="40"
          height="7"
          rx="2.5"
          fill="var(--pastel-cream)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        <path
          d="M74 77h32l-4 21H78l-4-21Z"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <line
          x1="28"
          y1="98"
          x2="152"
          y2="98"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (variant === "timeline") {
    return (
      <svg
        viewBox="0 0 180 120"
        fill="none"
        aria-hidden="true"
        className={cn("select-none shrink-0", className)}
      >
        <circle cx="90" cy="58" r="44" fill={discFill} />
        <path
          d="M54 32v64M90 32v64M126 32v64"
          stroke="var(--border)"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
        <rect
          x="38"
          y="36"
          width="64"
          height="15"
          rx="4"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        {/* Single Teal piece: middle span bar */}
        <rect
          x="62"
          y="56"
          width="80"
          height="15"
          rx="4"
          fill="var(--primary)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        <rect
          x="46"
          y="76"
          width="56"
          height="15"
          rx="4"
          fill="var(--pastel-blush)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        <line
          x1="24"
          y1="96"
          x2="156"
          y2="96"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (variant === "cookbook") {
    return (
      <svg
        viewBox="0 0 180 124"
        fill="none"
        aria-hidden="true"
        className={cn("select-none shrink-0", className)}
      >
        <circle cx="90" cy="60" r="45" fill={discFill} />
        {/* Steam curls */}
        <path
          d="M78 36c0-4 3-5 3-9M92 33c0-4 3-5 3-9"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Leaning chopsticks */}
        <path
          d="M112 34L142 64M122 30L148 56"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Upper bowl (Single Teal piece) */}
        <path
          d="M58 50h60c0 18-13 28-30 28S58 68 58 50Z"
          fill="var(--primary)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect
          x="54"
          y="45"
          width="68"
          height="6"
          rx="3"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        {/* Base wide bowl */}
        <path
          d="M44 74h88c0 14-14 22-44 22S44 88 44 74Z"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect
          x="40"
          y="69"
          width="96"
          height="6"
          rx="3"
          fill="var(--pastel-blush)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        <line
          x1="22"
          y1="96"
          x2="158"
          y2="96"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (variant === "banquet") {
    return (
      <svg
        viewBox="0 0 180 124"
        fill="none"
        aria-hidden="true"
        className={cn("select-none shrink-0", className)}
      >
        <circle cx="90" cy="60" r="45" fill={discFill} />
        {/* Steam curls */}
        <path
          d="M80 34c0-4 3-5 3-9M96 32c0-4 3-5 3-9"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Pot handles */}
        <path
          d="M48 64h-7a4 4 0 0 0 0 8h7M124 64h7a4 4 0 0 1 0 8h-7"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Pot body */}
        <path
          d="M48 58h76v22c0 9-8 16-18 16H66c-10 0-18-7-18-16V58Z"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Pot lid (Single Teal piece) */}
        <path
          d="M46 58c4-11 18-16 40-16s36 5 40 16H46Z"
          fill="var(--primary)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle
          cx="86"
          cy="39"
          r="3.5"
          fill="var(--pastel-cream)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        {/* Ladle resting beside pot */}
        <path
          d="M140 46v42a8 8 0 0 1-8 8h-4a6 6 0 0 1-6-6v-2h18"
          fill="var(--pastel-blush)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="20"
          y1="96"
          x2="160"
          y2="96"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (variant === "fridge") {
    return (
      <svg
        viewBox="0 0 180 124"
        fill="none"
        aria-hidden="true"
        className={cn("select-none shrink-0", className)}
      >
        <circle cx="90" cy="60" r="45" fill={discFill} />
        {/* Two-door mini fridge */}
        <rect
          x="52"
          y="28"
          width="50"
          height="68"
          rx="6"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        <line
          x1="52"
          y1="56"
          x2="102"
          y2="56"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        {/* Door handles */}
        <path
          d="M60 40v8M60 64v12"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Fridge status badge (Single Teal piece) */}
        <rect
          x="76"
          y="36"
          width="16"
          height="12"
          rx="3"
          fill="var(--primary)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        {/* Produce basket beside fridge */}
        <circle
          cx="126"
          cy="68"
          r="9"
          fill="var(--pastel-blush)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        <rect
          x="110"
          y="72"
          width="34"
          height="24"
          rx="4"
          fill="var(--pastel-cream)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
        />
        <path
          d="M118 80h18M118 87h18"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <line
          x1="22"
          y1="96"
          x2="158"
          y2="96"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // variant === "login": Planner notebook beside steaming prep bowl (dual-domain fusion)
  return (
    <svg
      viewBox="0 0 180 124"
      fill="none"
      aria-hidden="true"
      className={cn("select-none shrink-0", className)}
    >
      <circle cx="90" cy="60" r="46" fill={discFill} />
      {/* Steam above prep bowl */}
      <path
        d="M122 48c0-4 3-5 3-9M132 50c0-3.5 2.5-4.5 2.5-8"
        stroke="var(--ic-ink)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Left: Planner notebook */}
      <rect
        x="38"
        y="40"
        width="52"
        height="56"
        rx="5"
        fill="var(--card)"
        stroke="var(--ic-ink)"
        strokeWidth="1.5"
      />
      <rect
        x="38"
        y="40"
        width="10"
        height="56"
        rx="3"
        fill="var(--pastel-lavender)"
        stroke="var(--ic-ink)"
        strokeWidth="1.5"
      />
      <path
        d="M56 54h24M56 64h18M56 74h22"
        stroke="var(--ic-ink)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Right: Steaming prep bowl (Single Teal piece) */}
      <path
        d="M100 68h50c0 17-11 28-25 28s-25-11-25-28Z"
        fill="var(--primary)"
        stroke="var(--ic-ink)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect
        x="96"
        y="62"
        width="58"
        height="6"
        rx="3"
        fill="var(--pastel-cream)"
        stroke="var(--ic-ink)"
        strokeWidth="1.5"
      />
      <line
        x1="20"
        y1="96"
        x2="160"
        y2="96"
        stroke="var(--ic-ink)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
