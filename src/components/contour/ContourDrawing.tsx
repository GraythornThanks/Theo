import React from "react";
import { cn } from "@/lib/utils";

/**
 * Icemint Contour Signature Illustration (DESIGN.md §4):
 * - 1.5pt near-black Ink stroke (#1F2326 / #EEF3F5 dark), round caps & joins
 * - White & quiet pastel fills
 * - One pale disc behind subject (Cream #FDF3E1 on white card, White on mint band)
 * - One straight ground line under everything
 * - Exactly ONE piece filled with Teal (#2BB7BA)
 */
interface ContourDrawingProps {
  variant: "today" | "habit" | "timeline";
  onMintBand?: boolean;
  className?: string;
}

export function ContourDrawing({
  variant,
  onMintBand = false,
  className,
}: ContourDrawingProps) {
  const discFill = onMintBand ? "var(--card)" : "var(--ic-disc)";

  if (variant === "today") {
    return (
      <svg
        viewBox="0 0 180 124"
        fill="none"
        aria-hidden="true"
        className={cn("select-none shrink-0", className)}
      >
        {/* Pale stage disc */}
        <circle cx="94" cy="60" r="46" fill={discFill} />
        {/* Tiny ambient steam ticks */}
        <path
          d="M136 42c0-4 3-5 3-9M144 45c0-3 2.5-4 2.5-7.5"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Open notebook stack */}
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
        {/* One Teal accent piece: top planner slab */}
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
        {/* Notebook bookmark lines */}
        <path
          d="M58 54h24M52 70h30"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Ceramic mug */}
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
        {/* Ground line */}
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
        {/* White disc on Mint hero band */}
        <circle cx="90" cy="58" r="44" fill={discFill} />
        {/* Stem */}
        <path
          d="M90 70V36"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Left white leaf */}
        <path
          d="M90 54C75 54 66 44 68 32c11-1 22 7 22 22Z"
          fill="var(--card)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Right Teal leaf (the single teal piece) */}
        <path
          d="M90 48c14 0 24-9 22-22-11-1-22 8-22 22Z"
          fill="var(--primary)"
          stroke="var(--ic-ink)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Pot rim & body */}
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
        {/* Ground line */}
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

  // variant === "timeline"
  return (
    <svg
      viewBox="0 0 180 120"
      fill="none"
      aria-hidden="true"
      className={cn("select-none shrink-0", className)}
    >
      <circle cx="90" cy="58" r="44" fill={discFill} />
      {/* Vertical guide ticks */}
      <path
        d="M54 32v64M90 32v64M126 32v64"
        stroke="var(--border)"
        strokeWidth="1.2"
        strokeDasharray="3 3"
      />
      {/* Top white bar */}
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
      {/* Middle Teal bar (the single teal piece) */}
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
      {/* Bottom blush bar */}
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
      {/* Ground line */}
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
