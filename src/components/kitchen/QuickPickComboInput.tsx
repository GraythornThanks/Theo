import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Pencil, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface QuickPickComboInputProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  placeholder: string;
  inputAriaLabel: string;
  submitLabel: string;
  submitAriaLabel: string;
  dropdownLabel: string;
  panelTitle: string;
  options: string[];
  isOptionActive?: (item: string) => boolean;
  onPickOption: (item: string) => void;
  onAddOption: (name: string) => Promise<boolean> | void;
  onRemoveOption: (name: string) => Promise<void> | void;
  newOptionPlaceholder: string;
}

export function QuickPickComboInput({
  value,
  onChange,
  onSubmit,
  placeholder,
  inputAriaLabel,
  submitLabel,
  submitAriaLabel,
  dropdownLabel,
  panelTitle,
  options,
  isOptionActive,
  onPickOption,
  onAddOption,
  onRemoveOption,
  newOptionPlaceholder,
}: QuickPickComboInputProps) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [newOption, setNewOption] = useState("");

  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setEditing(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setEditing(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const displayedOptions = useMemo(() => {
    if (editing) return options;
    const q = value.trim().toLowerCase();
    if (!q) return options;
    const matched = options.filter((item) => item.toLowerCase().includes(q));
    return matched.length > 0 ? matched : options;
  }, [editing, options, value]);

  const handleAddOption = async () => {
    const clean = newOption.trim();
    if (!clean) return;
    await onAddOption(clean);
    setNewOption("");
  };

  return (
    <div ref={rootRef} className="relative z-20">
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 flex items-center rounded-[8px] bg-card border border-border focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors shadow-[var(--shadow-card)]">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                onSubmit();
              }
            }}
            placeholder={placeholder}
            aria-label={inputAriaLabel}
            className="flex-1 min-w-0 h-11 bg-transparent pl-3.5 pr-1 text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            ref={triggerRef}
            type="button"
            aria-label={dropdownLabel}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => {
              setOpen((prev) => {
                if (prev) setEditing(false);
                return !prev;
              });
            }}
            className={cn(
              "shrink-0 inline-flex items-center justify-center w-9 h-9 mr-1 rounded-[6px] transition-colors cursor-pointer",
              open
                ? "text-primary bg-[var(--pastel-mint)]"
                : "text-muted-foreground hover:text-foreground hover:bg-muted",
            )}
          >
            <ChevronDown
              className={cn("w-4 h-4 transition-transform duration-150", open && "rotate-180")}
              aria-hidden="true"
            />
          </button>
        </div>

        <Button
          type="button"
          onClick={onSubmit}
          aria-label={submitAriaLabel}
          className="h-11 px-4 shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{submitLabel}</span>
        </Button>
      </div>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label={panelTitle}
          className="absolute left-0 right-0 top-[calc(100%+0.375rem)] z-30 rounded-[8px] bg-card border border-border shadow-[var(--shadow-float)] p-3 flex flex-col gap-2.5 max-h-[55dvh] overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-muted-foreground tabular-nums">
              {panelTitle}
              {options.length > 0 ? `（${options.length}）` : ""}
            </span>
            <button
              type="button"
              aria-pressed={editing}
              onClick={() => setEditing((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1 px-2.5 h-7 rounded-[6px] text-[12px] font-semibold border cursor-pointer transition-colors",
                editing
                  ? "border-primary bg-[var(--pastel-mint)] text-foreground"
                  : "border-dashed border-border text-muted-foreground hover:text-foreground hover:border-primary/50",
              )}
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>{editing ? "完成" : "编辑"}</span>
            </button>
          </div>

          {displayedOptions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {displayedOptions.map((item) => {
                const active = Boolean(isOptionActive?.(item));
                const baseCls = cn(
                  "inline-flex items-center gap-1 h-8 px-2.5 rounded-[6px] text-[13px] font-medium transition-colors",
                  active
                    ? "bg-[var(--pastel-mint)] text-foreground ic-selected font-semibold"
                    : "bg-muted text-foreground hover:bg-muted/80",
                );
                return editing ? (
                  <span key={item} className={cn(baseCls, "pr-1")}>
                    <button
                      type="button"
                      onClick={() => onPickOption(item)}
                      className="cursor-pointer"
                    >
                      {active ? "✓ " : "+ "}
                      {item}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRemoveOption(item)}
                      aria-label={`移除常用项 ${item}`}
                      className="w-6 h-6 rounded-[4px] inline-flex items-center justify-center text-destructive hover:bg-[#C4483E]/12 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => onPickOption(item)}
                    className={cn(baseCls, "cursor-pointer")}
                  >
                    {active ? "✓ " : "+ "}
                    {item}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="m-0 text-[12.5px] text-muted-foreground py-1">
              {editing ? "在下方添加常用项" : "还没有常用项，点右上角「编辑」添加"}
            </p>
          )}

          {editing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAddOption();
              }}
              className="flex items-center gap-2 pt-2 border-t border-border"
            >
              <input
                type="text"
                value={newOption}
                onChange={(e) => setNewOption(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && e.nativeEvent.isComposing) {
                    e.preventDefault();
                  }
                }}
                placeholder={newOptionPlaceholder}
                aria-label={newOptionPlaceholder}
                className="flex-1 min-w-0 h-9 rounded-[6px] border border-border bg-background px-2.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
              <Button type="submit" size="sm" variant="secondary" className="shrink-0">
                添加
              </Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export default QuickPickComboInput;
