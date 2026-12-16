import React from "react";
import { cn } from "@/lib/utils";
import type { IngredientBowl } from "@/types/kitchen";

/** "牛肉 逆纹切片" → { name: "牛肉", note: "逆纹切片" } */
export function splitBowlItem(line: string): { name: string; note: string } {
  const trimmed = line.trim();
  const idx = trimmed.search(/\s/);
  if (idx < 0) return { name: trimmed, note: "" };
  return { name: trimmed.slice(0, idx), note: trimmed.slice(idx).trim() };
}

export const isSeasoningBatch = (b: IngredientBowl): boolean => b.name.trim() === "调料";

export function classifyBowlColor(batch: IngredientBowl, index: number): string {
  const text = `${batch.name} ${batch.items.slice(0, 3).join(" ")}`;
  if (/主料|肉|牛|猪|鸡|鸭|羊|排骨|五花|鱼|虾|蟹|蛙|蛤|鱿/.test(text)) {
    return "bowl-blush";
  }
  if (/碗汁|料汁|酱汁|腌|裹粉|调料|味汁|勾芡/.test(text)) {
    return "bowl-lavender";
  }
  if (/料头|香料|葱|姜|蒜|椒|干料|炒香/.test(text)) {
    return "bowl-cream";
  }
  if (/配菜|素菜|青菜|萝卜|菌菇|蔬菜|豆腐/.test(text)) {
    return "bowl-ice";
  }
  const cycle = ["bowl-blush", "bowl-ice", "bowl-cream", "bowl-lavender"];
  return cycle[index % cycle.length];
}

/** One tiny bowl silhouette per prep bowl. */
export function BowlGlyphs({
  count,
  className = "",
}: {
  count: number;
  className?: string;
}) {
  if (count <= 0) return null;
  const shown = Math.min(count, 5);
  return (
    <span
      className={cn("bowl-glyphs", className)}
      role="img"
      aria-label={`${count} 碗备菜`}
    >
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className="bowl-glyph" />
      ))}
      {count > shown && (
        <span className="text-[10px] leading-none font-semibold ml-0.5 tabular-nums">
          +{count - shown}
        </span>
      )}
    </span>
  );
}

interface BowlProps {
  batch: IngredientBowl;
  index: number;
  ready?: boolean;
  onToggle?: () => void;
  className?: string;
}

export function Bowl({ batch, index, ready = false, onToggle, className }: BowlProps) {
  const label = batch.name || `碗 ${index + 1}`;
  const colorClass = classifyBowlColor(batch, index);
  const body = (
    <>
      <span className="bowl-rim">{label}</span>
      <span className="bowl-body">
        {batch.items.map((line, i) => {
          const { name, note } = splitBowlItem(line);
          return (
            <span key={`${batch.id}-${i}`} className="bowl-item">
              <b>{name}</b>
              {note && <small>{note}</small>}
            </span>
          );
        })}
      </span>
    </>
  );

  if (onToggle) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={ready}
        aria-label={`${label}${ready ? "，已备齐" : ""}`}
        className={cn("bowl cursor-pointer", colorClass, ready && "is-ready", className)}
      >
        {body}
      </button>
    );
  }

  return <div className={cn("bowl", colorClass, ready && "is-ready", className)}>{body}</div>;
}

export function SeasoningShelf({ batch }: { batch: IngredientBowl }) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <span className="text-[13px] font-semibold text-foreground tracking-tight">
          调料台
        </span>
        <span className="text-[12px] text-muted-foreground tabular-nums">
          {batch.items.length} 项顺手放
        </span>
      </div>
      <div className="shelf">
        {batch.items.map((item, i) => (
          <span key={`${batch.id}-${i}`} className="shelf-item">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
