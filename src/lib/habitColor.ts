import type { CSSProperties } from "react";
import { PASTEL_ORDER, type HabitColor } from "@/types/planner";

export function isHexColor(value: string): value is `#${string}` {
  return /^#[0-9a-f]{6}$/i.test(value);
}

// Keep preset colors theme-aware. For a custom background, choose the higher
// contrast text color for habits that use a letter instead of an emoji.
export function habitColorStyle(color: HabitColor): CSSProperties {
  if (!isHexColor(color)) {
    const preset = PASTEL_ORDER.includes(color) ? color : "mint";
    return {
      backgroundColor: `var(--pastel-${preset})`,
      borderColor: `var(--pastel-${preset}-edge)`,
    };
  }
  const [r, g, b] = [1, 3, 5].map((i) => {
    const s = parseInt(color.slice(i, i + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return {
    backgroundColor: color,
    color: 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff",
    borderColor: `color-mix(in srgb, ${color} 75%, var(--ic-ink))`,
  };
}
