import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Check, SlidersHorizontal, Star } from "lucide-react";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { cn } from "@/lib/utils";
import { RecipeCategoryBar } from "./RecipeCategoryBar";

interface RecipeBrowserProps {
  tags: string[];
  selectedTags: string[];
  keyword: string;
  onChange: (tags: string[], signature: boolean) => void;
  // Only the private cookbook offers a signature filter and tag management.
  signature?: boolean;
  onManage?: () => void;
  onClearAll?: () => void;
  total?: number;
  children: ReactNode;
}

export function RecipeBrowser({
  tags, selectedTags, keyword, signature, onChange, onManage, onClearAll, total, children,
}: RecipeBrowserProps) {
  // Keep the draggable strip in narrow desktop windows with a mouse.
  const phone = useMediaQuery("(width < 480px), (width < 768px) and (pointer: coarse)");
  const cookbook = signature !== undefined;
  const sidebar = phone && (cookbook || tags.length > 0);
  const results = useRef<HTMLDivElement>(null);
  const all = !signature && !selectedTags.length;
  const clearCategories = () => onChange([], false);
  const choices = tags.map(tag => {
    const active = selectedTags.includes(tag);
    return {
      name: tag,
      star: false,
      active,
      select: () => onChange([tag], false),
      toggle: () => onChange(
        active ? selectedTags.filter(t => t !== tag) : [...selectedTags, tag],
        !!signature,
      ),
    };
  });
  if (cookbook) {
    choices.unshift({
      name: "招牌",
      star: true,
      active: signature,
      select: () => onChange([], true),
      toggle: () => onChange(selectedTags, !signature),
    });
  }

  // Start a new result set at the top without moving the user's place in the category list.
  useLayoutEffect(() => {
    if (results.current) results.current.scrollTop = 0;
  }, [selectedTags, signature, keyword]);

  const controls = (
    <>
      <button
        type="button"
        aria-pressed={all}
        onClick={!sidebar && onClearAll ? onClearAll : clearCategories}
        className={cn("category-all", !sidebar && "bg-card", !sidebar && all && "ic-selected")}
      >
        全部 {total !== undefined && <span className="tabular-nums opacity-70">{total}</span>}
      </button>
      {choices.map(({ name, star, active, select, toggle }) => {
        const title = (
          <>
            {star && <Star className={cn("size-3.5 shrink-0 text-destructive", active && "fill-current")} aria-hidden="true" />}
            <span>{name}</span>
          </>
        );
        const key = star ? "signature" : "tag:" + name;
        if (!sidebar) {
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={cookbook ? toggle : active ? clearCategories : select}
              className={cn(active ? "ic-selected bg-pastel-mint" : "bg-card", star && active && "bg-pastel-blush")}
            >
              {title}
            </button>
          );
        }
        return (
          <div key={key} className="category-choice" data-selected={active}>
            <button type="button" aria-pressed={active} onClick={select}>{title}</button>
            <label className="category-check">
              <input type="checkbox" aria-label={`多选 ${name}`} checked={active} onChange={toggle} />
              <span aria-hidden="true">{active && <Check size={14} strokeWidth={3} />}</span>
            </label>
          </div>
        );
      })}
      {onManage && (
        <button type="button" onClick={onManage} className="category-manage">
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          管理分类
        </button>
      )}
    </>
  );

  if (!sidebar) {
    return (
      <>
        <div className="category-strip mb-4">
          <RecipeCategoryBar label={cookbook ? "按分类筛选，可多选" : "按分类筛选"}>
            {controls}
          </RecipeCategoryBar>
        </div>
        {children}
      </>
    );
  }

  return (
    <div className="recipe-split">
      <div role="group" aria-label="按分类筛选，点名称单选，勾选可多选" className="category-sidebar">
        {controls}
      </div>
      <div className="category-results" ref={results}>{children}</div>
    </div>
  );
}
