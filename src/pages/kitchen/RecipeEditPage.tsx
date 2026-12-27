import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Flame,
  GripVertical,
  Plus,
  Star,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { apiRepository } from "@/adapters/apiRepository";
import { compressImageFile, compressImageToBlob } from "@/adapters/device";
import {
  IngredientRow, RecipeEditorDrag, StepIngredients, type BowlChoice,
} from "@/components/kitchen/RecipeEditorDrag";
import { ingredientNames, makeUid, moveIngredient, type BatchDraft } from "@/core/kitchen/recipeEditing";
import { RecipeCover } from "@/components/kitchen/RecipeCover";
import { RecipeReference } from "@/components/kitchen/RecipeReference";
import { RecipeMenuSwitch } from "@/components/kitchen/RecipeMenuSwitch";
import { SpicePicker } from "@/components/kitchen/RecipeSpice";
import { Button } from "@/components/ui/button";
import { ScreenTitle } from "@/components/ui/screen-title";
import {
  deriveIngredientsFromBowls,
  extractTimerSeconds,
  parseRecipeText,
} from "@/core/kitchen/parser";
import { cn } from "@/lib/utils";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";
import {
  STEP_HEAT_OPTIONS,
  type IngredientBowl,
  type Recipe,
  type RecipeStep,
  type SpiceLevel,
} from "@/types/kitchen";

const BATCH_NAME_PRESETS = ["腌肉", "料汁", "粉浆", "香料", "调料"] as const;

interface StepDraft extends Pick<RecipeStep, "imageFileId" | "inlineIngredients"> {
  uid: string;
  text: string;
  heat: string;
  timerSeconds: number | "";
  showHeatOptions: boolean;
  showTimerOptions: boolean;
}

const emptyBatch = (): BatchDraft => ({
  uid: makeUid("batch"),
  name: "",
  showPresets: false,
  items: [{ uid: makeUid("item"), text: "" }],
});

const emptyStep = (): StepDraft => ({
  uid: makeUid("step"),
  text: "",
  heat: "",
  timerSeconds: "",
  showHeatOptions: false,
  showTimerOptions: false,
});

function formatTimerHint(sec: number | ""): string {
  const n = Number(sec);
  if (!n || n <= 0) return "";
  const m = Math.floor(n / 60);
  const s = n % 60;
  if (m > 0 && s > 0) return `${m}分${s}秒`;
  if (m > 0) return `${m}分钟`;
  return `${s}秒`;
}

function SortableBatchCard({
  batch,
  index,
  bowls,
  onMove,
  onChange,
  onRemove,
}: {
  batch: BatchDraft;
  index: number;
  bowls: BowlChoice[];
  onMove: (itemId: string, batchId: string) => void;
  onChange: (next: BatchDraft) => void;
  onRemove: () => void;
}) {
  const { label: groupLabel, text } = bowls[index];
  const { attributes, listeners, setNodeRef, isDragging, active, over } = useSortable({
    id: batch.uid, data: { kind: "batch", label: groupLabel, text },
  });
  // Keep all bowls stationary while the user drags past them to reach a step.
  const source = active?.data.current;
  const receive = source?.kind === "ingredient" &&
    (over?.id === batch.uid || over?.data.current?.batchId === batch.uid);
  const reorder = source?.kind === "batch" && !isDragging && over?.id === batch.uid;
  const cardClass = cn(
    "relative",
    isDragging && "opacity-35",
    receive && "rounded-lg outline-2 outline-primary outline-offset-2",
    reorder && "after:pointer-events-none after:absolute after:inset-x-0 after:h-0.5 after:rounded-full after:bg-primary",
    reorder && (source.sortable.index < index ? "after:-bottom-2" : "after:-top-2"),
  );

  const isShelf = batch.name.trim() === "调料";
  const canDrag = bowls.length > 1 || Boolean(text);

  const updateItem = (iIdx: number, text: string) => {
    const nextItems = batch.items.map((it, idx) => (idx === iIdx ? { ...it, text } : it));
    onChange({ ...batch, items: nextItems });
  };

  const removeItem = (iIdx: number) => {
    if (batch.items.length <= 1) {
      onChange({ ...batch, items: [{ uid: makeUid("item"), text: "" }] });
    } else {
      onChange({ ...batch, items: batch.items.filter((_, idx) => idx !== iIdx) });
    }
  };

  const addItem = () =>
    onChange({ ...batch, items: [...batch.items, { uid: makeUid("item"), text: "" }] });

  const dragHandle = (
    <button
      type="button"
      {...attributes}
      {...listeners}
      disabled={!canDrag}
      aria-label={`拖动「${groupLabel}」调整顺序或填入步骤`}
      title="拖动整碗排序，拖到步骤可插入食材名"
      className="drag-handle grid place-items-center w-9 h-9 rounded-[6px] shrink-0 text-muted-foreground hover:text-foreground disabled:invisible"
    >
      <GripVertical className="w-4 h-4" aria-hidden="true" />
    </button>
  );

  const presets = batch.showPresets && (
    <div className="flex flex-wrap gap-1.5 pb-3 mb-3 border-b border-border">
      {BATCH_NAME_PRESETS.map((preset) => {
        const active = batch.name === preset;
        return (
          <button
            key={preset}
            type="button"
            aria-pressed={active}
            onClick={() =>
              onChange({
                ...batch,
                name: active ? "" : preset,
                showPresets: false,
              })
            }
            className={cn(
              "h-8 px-2.5 rounded-[6px] text-[12.5px] font-medium cursor-pointer transition-colors",
              active
                ? "bg-[var(--pastel-mint)] text-foreground ic-selected font-semibold"
                : preset === "调料"
                  ? "bg-[var(--pastel-cream)] text-foreground hover:opacity-85"
                  : "bg-muted text-foreground hover:bg-muted/80",
            )}
          >
            {preset}
          </button>
        );
      })}
    </div>
  );

  const itemRows = (
    <div className="flex flex-col gap-2">
      {batch.items.map((item, iIdx) => (
        <IngredientRow key={item.uid} batchId={batch.uid} item={item}
          last={iIdx === batch.items.length - 1} bowls={bowls} onMove={onMove}>
          <input
            type="text"
            value={item.text}
            onChange={(e) => updateItem(iIdx, e.target.value)}
            placeholder={isShelf ? "如：生抽 1勺" : "如：牛腩 600g 切块"}
            aria-label={`${groupLabel}：第 ${iIdx + 1} 样`}
            className={cn(
              "flex-1 min-w-0 h-10 rounded-[6px] border border-border bg-background px-3 text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary",
              isShelf && "bg-[var(--pastel-cream)]/45 border-[#C98223]/30",
            )}
          />
          <button
            type="button"
            onClick={() => removeItem(iIdx)}
            aria-label={`删除这样${isShelf ? "调料" : "用料"}`}
            className="grid place-items-center w-9 h-9 rounded-[6px] shrink-0 text-muted-foreground hover:text-[#C4483E] hover:bg-muted cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </IngredientRow>
      ))}
    </div>
  );

  if (isShelf) {
    return (
      <div ref={setNodeRef} className={cn("ic-card p-3.5 border-b-[3px] border-[#C98223]", cardClass)}>
        <div className="flex items-center gap-1 mb-2.5">
          {dragHandle}
          <input
            type="text"
            value={batch.name}
            onChange={(e) => onChange({ ...batch, name: e.target.value })}
            placeholder="调料"
            aria-label={`第 ${index + 1} 组用料的名字`}
            className="flex-1 min-w-0 h-9 px-1 bg-transparent text-[16px] font-semibold text-[#9B6211] dark:text-[#F4C46A] focus:outline-none"
          />
          <span className="hidden sm:inline text-[12px] text-muted-foreground mr-1">
            直放调料台
          </span>
          <button
            type="button"
            onClick={() => onChange({ ...batch, showPresets: !batch.showPresets })}
            aria-label="选常用名字"
            aria-expanded={batch.showPresets}
            className="grid place-items-center w-9 h-9 rounded-[6px] text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            {batch.showPresets ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`删除「${groupLabel}」这组用料`}
            className="grid place-items-center w-9 h-9 rounded-[6px] text-muted-foreground hover:text-[#C4483E] hover:bg-muted cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {presets}
        {itemRows}
        <button
          type="button"
          onClick={addItem}
          className="mt-2.5 inline-flex items-center gap-1.5 h-8 px-3 rounded-[6px] border border-dashed border-border text-[12.5px] font-medium text-muted-foreground hover:text-foreground hover:border-primary/60 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>添加调料</span>
        </button>
      </div>
    );
  }

  return (
    <div ref={setNodeRef} className={cardClass}>
      <div className="bowl-rim !justify-start !gap-1 !px-1.5 !py-1 min-h-11">
        {dragHandle}
        <input
          type="text"
          value={batch.name}
          onChange={(e) => onChange({ ...batch, name: e.target.value })}
          placeholder={groupLabel}
          aria-label={`第 ${index + 1} 组用料的名字`}
          className="flex-1 min-w-0 bg-transparent text-[15px] font-semibold text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <button
          type="button"
          onClick={() => onChange({ ...batch, showPresets: !batch.showPresets })}
          aria-label="选常用名字"
          aria-expanded={batch.showPresets}
          className="grid place-items-center w-8 h-8 rounded-[5px] text-foreground/75 hover:bg-card/60 cursor-pointer"
        >
          {batch.showPresets ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`删除「${groupLabel}」这组用料`}
          className="grid place-items-center w-8 h-8 rounded-[5px] text-foreground/75 hover:text-[#C4483E] hover:bg-card/60 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mx-1.5 -mt-1 px-3 pt-4 pb-5 bg-card border-[1.2px] border-t-0 border-[var(--ic-ink)] rounded-b-[1.5rem]">
        {presets}
        {itemRows}
        <button
          type="button"
          onClick={addItem}
          className="mt-2.5 inline-flex items-center gap-1.5 h-8 px-3 rounded-[6px] border border-dashed border-border text-[12.5px] font-medium text-muted-foreground hover:text-foreground hover:border-primary/60 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>添加食材</span>
        </button>
      </div>
    </div>
  );
}

function SortableStepCard({
  step,
  bowls,
  index,
  canDrag,
  onChange,
  onRemove,
}: {
  step: StepDraft;
  bowls: BowlChoice[];
  index: number;
  canDrag: boolean;
  onChange: (next: StepDraft) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const selection = useRef<{ start: number; end: number } | null>(null);
  const rememberSelection = (el: HTMLTextAreaElement) => {
    selection.current = { start: el.selectionStart, end: el.selectionEnd };
  };
  const insert = (names: string) => {
    if (!names) return;
    const { start, end } = selection.current ?? { start: step.text.length, end: step.text.length };
    const text = step.text.slice(0, start) + names + step.text.slice(end);
    const next = start + names.length;
    selection.current = { start: next, end: next };
    onChange({ ...step, text });
    requestAnimationFrame(() => {
      const el = input.current;
      if (!el || el.value !== text) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(next, next);
    });
  };
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, active, isOver } = useSortable({
    id: step.uid, data: { kind: "step", label: `第 ${index + 1} 步`, insert },
  });
  const receiving = isOver && active?.data.current?.kind !== "step";
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
    opacity: isDragging ? 0.35 : 1,
  };

  const adjustTimer = (deltaSec: number) => {
    const base = Number(step.timerSeconds) || 0;
    const next = Math.max(0, base + deltaSec);
    onChange({ ...step, timerSeconds: next > 0 ? next : "" });
  };

  const timerHint = formatTimerHint(step.timerSeconds);

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        "grid grid-cols-[2.25rem_1fr] gap-x-2.5 py-3.5 border-b border-border last:border-b-0",
        isDragging && "bg-card rounded-[8px] px-2 shadow-[var(--shadow-float)]",
      )}
    >
      <div className="flex flex-col items-center">
        <span
          aria-hidden="true"
          className="text-[22px] font-semibold leading-none text-primary tabular-nums pt-1.5"
        >
          {index + 1}
        </span>
        {canDrag && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`拖动第 ${index + 1} 步调整顺序`}
            className="drag-handle mt-1.5 grid place-items-center w-8 h-8 rounded-[6px] text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing touch-none"
          >
            <GripVertical className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="min-w-0">
        <textarea
          ref={input}
          value={step.text}
          onSelect={(e) => rememberSelection(e.currentTarget)}
          onChange={(e) => {
            rememberSelection(e.currentTarget);
            onChange({ ...step, text: e.target.value });
          }}
          onBlur={(e) => {
            rememberSelection(e.currentTarget);
            if (step.timerSeconds !== "") return;
            const detected = extractTimerSeconds(step.text);
            if (detected) {
              // Do not shift the next button between pointerdown and click.
              onChange({ ...step, timerSeconds: detected });
            }
          }}
          rows={3}
          placeholder={`第 ${index + 1} 步做法`}
          aria-label={`第 ${index + 1} 步做法`}
          className={cn(
            "w-full rounded-[8px] border border-border bg-card px-3 py-2.5 text-[14.5px] text-foreground placeholder:text-muted-foreground leading-relaxed resize-y focus:outline-none focus:border-primary",
            receiving && "border-primary ring-2 ring-primary/40 bg-[var(--pastel-mint)]/40",
          )}
        />

        <div className="flex flex-wrap items-center gap-2 mt-2 max-[410px]:gap-1 max-[410px]:[&>button]:px-1.5">
          <StepIngredients bowls={bowls} onInsert={insert} />
          <button
            type="button"
            onClick={() => onChange({ ...step, showHeatOptions: !step.showHeatOptions })}
            aria-label="标注火候"
            aria-expanded={step.showHeatOptions}
            className={cn(
              "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] text-[12.5px] font-semibold cursor-pointer transition-colors",
              step.heat
                ? "bg-[var(--pastel-blush)] text-[#B83B32] dark:text-[#F89C94] ic-selected"
                : "bg-card border border-border text-muted-foreground hover:text-foreground",
            )}
          >
            <Flame className={cn("size-3.5", step.heat && "fill-current max-[410px]:hidden")} aria-hidden="true" />
            <span>{step.heat || "火候"}</span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...step, showTimerOptions: !step.showTimerOptions })}
            aria-label="设置倒计时"
            aria-expanded={step.showTimerOptions}
            className={cn(
              "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] text-[12.5px] font-semibold tabular-nums cursor-pointer transition-colors",
              timerHint
                ? "bg-[var(--pastel-mint)] text-foreground ic-selected"
                : "bg-card border border-border text-muted-foreground hover:text-foreground",
            )}
          >
            <Timer className={cn("size-3.5", timerHint && "max-[410px]:hidden")} aria-hidden="true" />
            <span>{timerHint || "计时"}</span>
          </button>

          <button
            type="button"
            onClick={onRemove}
            aria-label={`删除第 ${index + 1} 步`}
            className="ml-auto grid place-items-center w-8 h-8 rounded-[6px] text-muted-foreground hover:text-[#C4483E] hover:bg-muted cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {step.showHeatOptions && (
          <div className="flex flex-wrap gap-1.5 mt-2.5" role="group" aria-label="火候">
            {STEP_HEAT_OPTIONS.map((opt) => {
              const active = step.heat === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ ...step, heat: active ? "" : opt })}
                  className={cn(
                    "h-8 px-2.5 rounded-[6px] text-[12.5px] font-semibold cursor-pointer transition-colors",
                    active
                      ? "bg-[#C4483E] text-white"
                      : "bg-card border border-border text-foreground hover:border-[#C4483E]/60",
                  )}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {step.showTimerOptions && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={step.timerSeconds}
                onChange={(e) => {
                  const v = e.target.value === "" ? "" : Math.max(0, Number(e.target.value));
                  onChange({ ...step, timerSeconds: v });
                }}
                placeholder="0"
                aria-label="倒计时秒数"
                className="w-24 h-8 rounded-[6px] border border-border bg-card px-2.5 text-[13px] tabular-nums text-foreground focus:outline-none focus:border-primary"
              />
              <span className="text-[12.5px] text-muted-foreground">秒</span>
            </label>
            {[
              { label: "-30秒", delta: -30 },
              { label: "+30秒", delta: 30 },
              { label: "+1分", delta: 60 },
              { label: "+5分", delta: 300 },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => adjustTimer(btn.delta)}
                className="h-8 px-2.5 rounded-[6px] bg-card border border-border text-[12.5px] font-medium tabular-nums text-foreground hover:bg-muted cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

export function RecipeEditPage() {
  const { id } = useParams();
  const [reload, setReload] = useState(0);
  const loaded = useRecipeStore((s) => s.loaded);
  const found = useRecipeStore((s) => (id ? s.recipes.some((r) => r.id === id) : true));
  if (id && !found && !loaded) {
    return (
      <div className="h-full flex items-center justify-center py-24 text-[13.5px] text-muted-foreground">
        正在打开菜谱…
      </div>
    );
  }
  return <RecipeEditor key={`${id || "new"}-${reload}`} reload={() => setReload(n => n + 1)} />;
}

function RecipeEditor({ reload }: { reload: () => void }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const recipes = useRecipeStore((s) => s.recipes);
  const managedTags = useRecipeStore((s) => s.managedTags);
  const upsertRecipe = useRecipeStore((s) => s.upsertRecipe);
  const addManagedTag = useRecipeStore((s) => s.addManagedTag);

  const existing = useMemo(() => (id ? recipes.find((r) => r.id === id) : undefined), [id, recipes]);
  // Retain fields that aren't editable here when saving a change such as spice level.
  const { baseServings, cookMinutes, sortOrder, idea } = existing ?? {};
  const originalIngredients = useRef(existing?.ingredients);

  const [editingId, setEditingId] = useState(existing?.id || "");
  const [editBase, setEditBase] = useState(() => apiRepository.recipeVersion(editingId));
  const remoteVersion = apiRepository.recipeVersion(editingId);
  const staleEdit = useCallback(() => {
    const version = apiRepository.recipeVersion(editingId);
    return editBase !== version && (!version || !apiRepository.isOwnVersion(editingId, version));
  }, [editingId, editBase]);
  const conflict = staleEdit();
  useEffect(() => {
    if (!conflict && remoteVersion) setEditBase(remoteVersion);
  }, [conflict, remoteVersion]);
  const [title, setTitle] = useState(existing?.title || "");
  const [coverImage, setCoverImage] = useState(existing?.coverImage || "");
  const [uploadingCover, setUploadingCover] = useState(false);
  const [isSignature, setIsSignature] = useState(Boolean(existing?.isSignature));
  const [showOnMenu, setShowOnMenu] = useState<boolean | null>(existing?.showOnMenu ?? null);
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel | null>(existing?.spiceLevel ?? null);
  const [isDraftFlag, setIsDraftFlag] = useState(existing ? Boolean(existing.isDraft) : true);
  const [selectedTags, setSelectedTags] = useState<string[]>(existing?.tags || []);
  const [note, setNote] = useState(existing?.note || existing?.pinnedTip || "");

  const [batchCards, setBatchCards] = useState<BatchDraft[]>(() => {
    if (existing?.ingredientBowls && existing.ingredientBowls.length > 0) {
      return existing.ingredientBowls.map((b) => ({
        uid: b.id || makeUid("batch"),
        name: /^(?:碗|材料)\s*\d+$/.test(b.name) ? "" : b.name,
        showPresets: false,
        items:
          b.items.length > 0
            ? b.items.map((text) => ({ uid: makeUid("item"), text }))
            : [{ uid: makeUid("item"), text: "" }],
      }));
    }
    return [emptyBatch()];
  });

  const [stepCards, setStepCards] = useState<StepDraft[]>(() => {
    if (existing?.steps && existing.steps.length > 0) {
      return existing.steps.map((s) => ({
        uid: makeUid("step"),
        imageFileId: s.imageFileId,
        inlineIngredients: s.inlineIngredients,
        text: s.text,
        heat: s.heat || "",
        timerSeconds: s.timerSeconds ?? "",
        showHeatOptions: false,
        showTimerOptions: false,
      }));
    }
    return [emptyStep()];
  });

  const [showPasteDrawer, setShowPasteDrawer] = useState(false);
  const [rawMemo, setRawMemo] = useState("");
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const [quickTagInput, setQuickTagInput] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hydratedRef = useRef(false);
  const lastSnapRef = useRef("");
  const pendingSave = useRef<(() => void) | null>(null);
  useEffect(() => () => { pendingSave.current?.(); }, []);

  const bowls = useMemo(() => {
    let number = 0;
    return batchCards.map((b) => {
      if (b.name.trim() !== "调料") number++;
      return { id: b.uid, label: b.name.trim() || `碗 ${number}`, text: ingredientNames(b) };
    });
  }, [batchCards]);

  const selectableTags = useMemo(() => {
    const merged = [...managedTags];
    for (const r of recipes) {
      for (const t of r.tags) {
        if (!merged.includes(t)) merged.push(t);
      }
    }
    for (const t of selectedTags) {
      if (!merged.includes(t)) merged.push(t);
    }
    return merged;
  }, [managedTags, recipes, selectedTags]);

  const editBowlCount = useMemo(
    () => batchCards.filter((b) => b.name.trim() !== "调料").length,
    [batchCards],
  );

  const collectParts = useCallback(() => {
    let bowlSeq = 0;
    const validBatches: IngredientBowl[] = batchCards
      .map((b) => ({
        id: b.uid,
        rawName: b.name.trim(),
        items: b.items.map((i) => i.text.trim()).filter(Boolean),
      }))
      .filter((b) => b.items.length > 0)
      .map((b) => {
        if (b.rawName === "调料") {
          return { id: b.id, name: "调料", items: b.items };
        }
        bowlSeq += 1;
        return { id: b.id, name: b.rawName || `碗 ${bowlSeq}`, items: b.items };
      });

    const validSteps: RecipeStep[] = stepCards
      .map((s) => ({
        imageFileId: s.imageFileId,
        inlineIngredients: s.inlineIngredients,
        text: s.text.trim(),
        heat: s.heat.trim() || undefined,
        timerSeconds: Number(s.timerSeconds) > 0 ? Number(s.timerSeconds) : undefined,
      }))
      .filter((s) => Boolean(s.text))
      .map((s, idx) => ({ stepNo: idx + 1, ...s }));

    return { validBatches, validSteps };
  }, [batchCards, stepCards]);

  // Debounced 800ms auto-save as draft
  useEffect(() => {
    const { validBatches, validSteps } = collectParts();
    const trimmedTitle = title.trim();
    const snap = JSON.stringify({
      title: trimmedTitle,
      coverImage,
      isSignature,
      showOnMenu,
      spiceLevel,
      isDraftFlag,
      selectedTags,
      note: note.trim(),
      validBatches,
      validSteps,
    });

    if (!hydratedRef.current) {
      hydratedRef.current = true;
      lastSnapRef.current = snap;
      return;
    }
    pendingSave.current = null;
    if (conflict || snap === lastSnapRef.current || !trimmedTitle) return;

    const save = () => {
      pendingSave.current = null;
      if (staleEdit()) return;
      const targetId = editingId || `private-${Date.now()}`;
      if (!editingId) setEditingId(targetId);
      const draftRecipe: Recipe = {
        id: targetId,
        title: trimmedTitle,
        coverImage: coverImage || undefined,
        isPublicDemo: false,
        isDraft: isDraftFlag || undefined,
        idea,
        isSignature,
        showOnMenu,
        spiceLevel,
        baseServings,
        cookMinutes,
        sortOrder,
        tags: [...selectedTags],
        ingredientBowls: validBatches,
        ingredients: deriveIngredientsFromBowls(validBatches, originalIngredients.current),
        steps: validSteps,
        note: note.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };
      lastSnapRef.current = snap;
      void upsertRecipe(draftRecipe);
    };
    // Returning to the inbox immediately after typing must not lose the last edit.
    if (idea && isDraftFlag) pendingSave.current = save;
    const handle = window.setTimeout(save, 800);

    return () => window.clearTimeout(handle);
  }, [
    title,
    coverImage,
    isSignature,
    showOnMenu,
    spiceLevel,
    baseServings,
    cookMinutes,
    sortOrder,
    isDraftFlag,
    idea,
    selectedTags,
    note,
    collectParts,
    editingId,
    conflict,
    staleEdit,
    upsertRecipe,
  ]);

  const commitPendingQuickTag = async (): Promise<string[]> => {
    const clean = quickTagInput.trim().slice(0, 16);
    if (!clean || clean === "全部" || clean === "招牌") return selectedTags;
    await addManagedTag(clean);
    const nextTags = selectedTags.includes(clean) ? selectedTags : [...selectedTags, clean];
    setSelectedTags(nextTags);
    setQuickTagInput("");
    return nextTags;
  };

  const handleConfirmTags = async () => {
    await commitPendingQuickTag();
    setShowTagDropdown(false);
  };

  const handleApplyMemo = () => {
    if (!rawMemo.trim()) {
      toast("请先粘贴菜谱文本");
      return;
    }
    const parsed = parseRecipeText(rawMemo);
    if (parsed.title) setTitle(parsed.title);
    if (parsed.ingredientBowls.length > 0) {
      setBatchCards(
        parsed.ingredientBowls.map((b) => ({
          uid: makeUid("batch"),
          name: /^(?:碗|材料)\s*\d+$/.test(b.name) ? "" : b.name,
          showPresets: false,
          items: b.items.map((text) => ({ uid: makeUid("item"), text })),
        })),
      );
    }
    if (parsed.steps.length > 0) {
      setStepCards(
        parsed.steps.map((s) => ({
          uid: makeUid("step"),
          text: s.text,
          heat: s.heat || "",
          timerSeconds: s.timerSeconds ?? "",
          showHeatOptions: false,
          showTimerOptions: false,
        })),
      );
    }
    setShowPasteDrawer(false);
    toast(
      `已拆解出 ${parsed.ingredientBowls.length} 组用料与 ${parsed.steps.length} 步`,
      "success",
    );
  };

  const handleCoverUpload = async (file?: File) => {
    if (!file) return;
    setUploadingCover(true);
    try {
      const blob = await compressImageToBlob(file);
      try {
        const res = await apiRepository.uploadMediaFile(blob, "cover.jpg");
        if (res.ok && res.url) {
          setCoverImage(res.url);
          toast("成品配图已上传", "success");
          return;
        }
      } catch {
        // Offline fallback: inline compressed DataURL
      }
      const dataUrl = await compressImageFile(file);
      setCoverImage(dataUrl);
      toast("配图已本地压缩暂存", "success");
    } catch {
      toast("图片读取失败", "error");
    } finally {
      setUploadingCover(false);
    }
  };

  const moveItem = (itemId: string, batchId: string, beforeId?: string) => {
    setBatchCards((prev) => moveIngredient(prev, itemId, batchId, beforeId));
  };

  const handleDrop = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const source = active.data.current;
    const target = over.data.current;
    if (!source || !target) return;
    if (target.kind === "step" && source.kind !== "step") {
      target.insert(source.text);
    } else if (source.kind === "ingredient") {
      moveItem(String(active.id), target.batchId ?? String(over.id), target.beforeId);
    } else if (source.kind === target.kind) {
      const from = source.sortable.index;
      const to = target.sortable.index;
      if (source.kind === "batch") setBatchCards((prev) => arrayMove(prev, from, to));
      if (source.kind === "step") setStepCards((prev) => arrayMove(prev, from, to));
    }
  };

  const handleSaveFinish = async () => {
    const finalTags = await commitPendingQuickTag();
    if (staleEdit()) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast("请先填写菜谱名称", "error");
      return;
    }
    const { validBatches, validSteps } = collectParts();
    if (validSteps.length === 0) {
      toast("请至少填写 1 步做法", "error");
      return;
    }

    const targetId = editingId || `private-${Date.now()}`;
    const finalRecipe: Recipe = {
      id: targetId,
      title: trimmedTitle,
      coverImage: coverImage || undefined,
      isPublicDemo: false,
      isDraft: false,
      idea,
      isSignature,
      showOnMenu,
      spiceLevel,
      baseServings,
      cookMinutes,
      sortOrder,
      tags: finalTags,
      ingredientBowls: validBatches,
      ingredients: deriveIngredientsFromBowls(validBatches, originalIngredients.current),
      steps: validSteps,
      note: note.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    pendingSave.current = null;
    setIsDraftFlag(false);
    await upsertRecipe(finalRecipe);
    if (idea && isDraftFlag) {
      useRecipeStore.getState().clearFilters();
      useRecipeStore.getState().setStatusFilter("completed");
    }
    toast("菜谱已保存", "success");
    navigate(`/recipes/${targetId}`, { replace: true });
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-32">
      <div className="max-w-3xl mx-auto">
        {conflict && (
          <div role="alert" className="ic-card sticky top-0 z-30 mb-3 p-3 text-sm">
            <p className="mt-0 mb-2">
              其他设备已{remoteVersion ? "修改" : "删除"}此菜谱。已暂停自动保存，当前输入仍在这里。
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => {
                if (!remoteVersion) navigate("/recipes", { replace: true });
                else if (!id) navigate(`/recipes/${editingId}/edit`, { replace: true });
                else reload();
              }}>{remoteVersion ? "使用云端版本" : "放弃并返回"}</Button>
              <Button size="sm" onClick={() => {
                lastSnapRef.current = "";
                setEditBase(remoteVersion);
              }}>{remoteVersion ? "用本机内容覆盖" : "恢复本机内容"}</Button>
            </div>
          </div>
        )}
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 -mx-1 mb-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => navigate(-1)}
            aria-label="返回"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant={showPasteDrawer ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowPasteDrawer((v) => !v)}
            aria-expanded={showPasteDrawer}
            className={showPasteDrawer ? "ic-selected" : ""}
          >
            <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
            <span>粘贴文本拆解</span>
          </Button>
        </div>

        <div className="mb-4">
          <ScreenTitle bold={existing ? "编辑" : "新建"} light="菜谱" />
        </div>

        {/* Paste Text Parser Drawer */}
        {showPasteDrawer && (
          <section
            className="ic-card p-4 mb-6 flex flex-col gap-2.5"
            aria-label="粘贴文本拆解"
          >
            <p className="m-0 text-[13px] text-muted-foreground">
              把备忘录里的整篇菜谱贴进来，自动拆成分碗用料、火候和步骤，覆盖下方内容。
            </p>
            <textarea
              value={rawMemo}
              onChange={(e) => setRawMemo(e.target.value)}
              rows={6}
              placeholder="粘贴完整菜谱文本"
              aria-label="菜谱原文"
              className="w-full rounded-[8px] border border-border bg-background p-3 text-[13.5px] text-foreground placeholder:text-muted-foreground resize-y focus:outline-none focus:border-primary"
            />
            <div className="flex justify-end">
              <Button type="button" size="sm" onClick={handleApplyMemo}>
                拆解填入下方
              </Button>
            </div>
          </section>
        )}

        {/* Basic Info */}
        <section className="mb-7 flex flex-col gap-3" aria-label="基本信息">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="菜谱名称"
              aria-label="菜谱名称"
              className="flex-1 min-w-0 h-12 rounded-[8px] bg-card border border-border px-3.5 text-[17px] font-semibold text-foreground placeholder:text-muted-foreground shadow-[var(--shadow-card)] focus:outline-none focus:border-primary"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setIsSignature((v) => !v)}
              aria-label={isSignature ? "取消招牌" : "设为招牌"}
              aria-pressed={isSignature}
              className={cn(
                "h-12 w-12 shrink-0",
                isSignature && "bg-[var(--pastel-blush)] text-[#C4483E] ic-selected",
              )}
            >
              <Star
                className={cn("w-5 h-5", isSignature && "fill-[#C4483E]")}
                aria-hidden="true"
              />
            </Button>
          </div>

          <RecipeReference idea={idea} />
          {/* Cover Upload */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleCoverUpload(e.target.files?.[0])}
          />
          {coverImage ? (
            <div className="relative rounded-[8px] overflow-hidden border border-border shadow-[var(--shadow-card)]">
              <RecipeCover src={coverImage} alt="成品配图" className="w-full max-h-56 object-cover" />
              <div className="absolute top-2 right-2 flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingCover}
                  className="bg-black/70 text-white hover:bg-black/85"
                >
                  {uploadingCover ? "上传中…" : "换图"}
                </Button>
                <button
                  type="button"
                  onClick={() => setCoverImage("")}
                  aria-label="移除配图"
                  className="grid place-items-center w-8 h-8 rounded-[6px] bg-black/70 text-white hover:bg-black/85 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={uploadingCover}
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-12 rounded-[8px] border border-dashed border-border bg-card/60 text-[13.5px] text-muted-foreground hover:text-primary hover:border-primary flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>{uploadingCover ? "正在压缩上传…" : "加一张成品图（选填）"}</span>
            </button>
          )}

          {/* Tag Picker */}
          <div>
            <button
              type="button"
              onClick={() => setShowTagDropdown((v) => !v)}
              aria-expanded={showTagDropdown}
              className={cn(
                "w-full min-h-12 rounded-[8px] bg-card border border-border px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer shadow-[var(--shadow-card)]",
                showTagDropdown && "border-primary",
              )}
            >
              <span className="flex-1 min-w-0 flex flex-wrap gap-1.5">
                {selectedTags.length > 0 ? (
                  selectedTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-[5px] bg-[var(--pastel-mint)] text-foreground text-[12.5px] font-semibold"
                    >
                      {tag}
                    </span>
                  ))
                ) : (
                  <span className="text-[14px] text-muted-foreground">选分类</span>
                )}
              </span>
              {showTagDropdown ? (
                <ChevronUp className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
              )}
            </button>

            {showTagDropdown && (
              <div className="ic-card mt-2 p-3 flex flex-col gap-3">
                <div
                  className="flex flex-wrap gap-1.5 max-h-52 overflow-y-auto"
                  role="group"
                  aria-label="分类"
                >
                  {selectableTags.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setSelectedTags((prev) =>
                            prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
                          )
                        }
                        className={cn(
                          "inline-flex items-center gap-1 h-8 px-2.5 rounded-[6px] text-[13px] font-medium cursor-pointer transition-colors",
                          active
                            ? "bg-[var(--pastel-mint)] text-foreground ic-selected font-semibold"
                            : "bg-muted text-foreground hover:bg-muted/80",
                        )}
                      >
                        {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-border">
                  <input
                    type="text"
                    value={quickTagInput}
                    onChange={(e) => setQuickTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        void handleConfirmTags();
                      }
                    }}
                    placeholder="新建分类"
                    aria-label="新建分类"
                    className="flex-1 min-w-0 h-9 rounded-[6px] border border-border bg-background px-2.5 text-[13.5px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleConfirmTags()}
                    className="shrink-0"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>选好了</span>
                  </Button>
                </div>
              </div>
            )}
          </div>

          <RecipeMenuSwitch recipe={{ title, tags: selectedTags, showOnMenu }} onChange={setShowOnMenu} />
          <SpicePicker value={spiceLevel} onChange={setSpiceLevel} />

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="心得备注（选填）"
            aria-label="心得备注"
            className="w-full rounded-[8px] border border-border border-l-[3px] border-l-[#C98223] bg-card px-3 py-2.5 text-[14px] text-foreground placeholder:text-muted-foreground resize-y shadow-[var(--shadow-card)] focus:outline-none focus:border-primary"
          />
        </section>

        <RecipeEditorDrag onDrop={handleDrop}>
          {/* Prep Bowls */}
          <section className="mb-8" aria-labelledby="edit-bowls-heading">
            <h2
              id="edit-bowls-heading"
              className="text-[15px] font-semibold text-foreground m-0 mb-3 tabular-nums"
            >
              {editBowlCount > 0 ? `用料（${editBowlCount} 碗）` : "用料"}
            </h2>
            <p className="-mt-1 mb-3 text-[12.5px] text-muted-foreground">
              拖动食材可换碗，拖食材或整碗到步骤可插入名称。
            </p>

            <SortableContext
              items={batchCards.map((b) => b.uid)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-4">
                {batchCards.map((batch, idx) => (
                  <SortableBatchCard
                    key={batch.uid}
                    batch={batch}
                    index={idx}
                    bowls={bowls}
                    onMove={moveItem}
                    onChange={(next) =>
                      setBatchCards((prev) => prev.map((b) => (b.uid === batch.uid ? next : b)))
                    }
                    onRemove={() =>
                      setBatchCards((prev) =>
                        prev.length <= 1 ? [emptyBatch()] : prev.filter((b) => b.uid !== batch.uid),
                      )
                    }
                  />
                ))}
              </div>
            </SortableContext>

            <button
              type="button"
              onClick={() => setBatchCards((prev) => [...prev, emptyBatch()])}
              className="mt-4 w-full h-11 rounded-[8px] border border-dashed border-primary/50 text-primary text-[13.5px] font-semibold hover:bg-[var(--pastel-mint)]/50 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>再加一碗</span>
            </button>
          </section>

          {/* Steps */}
          <section className="mb-6" aria-labelledby="edit-steps-heading">
            <h2
              id="edit-steps-heading"
              className="text-[15px] font-semibold text-foreground m-0 mb-2 tabular-nums"
            >
              步骤（{stepCards.length}）
            </h2>

            <SortableContext
              items={stepCards.map((s) => s.uid)}
              strategy={verticalListSortingStrategy}
            >
              <ol className="list-none m-0 p-0">
                {stepCards.map((step, idx) => (
                  <SortableStepCard
                    key={step.uid}
                    step={step}
                    bowls={bowls}
                    index={idx}
                    canDrag={stepCards.length > 1}
                    onChange={(next) =>
                      setStepCards((prev) => prev.map((s) => (s.uid === step.uid ? next : s)))
                    }
                    onRemove={() =>
                      setStepCards((prev) =>
                        prev.length <= 1 ? [emptyStep()] : prev.filter((s) => s.uid !== step.uid),
                      )
                    }
                  />
                ))}
              </ol>
            </SortableContext>

            <button
              type="button"
              onClick={() => setStepCards((prev) => [...prev, emptyStep()])}
              className="mt-3 w-full h-11 rounded-[8px] border border-dashed border-primary/50 text-primary text-[13.5px] font-semibold hover:bg-[var(--pastel-mint)]/50 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>再加一步</span>
            </button>
          </section>
        </RecipeEditorDrag>
      </div>

      {/* Fixed Bottom Save Bar */}
      <div data-recipe-actions className="fixed bottom-0 left-0 md:left-[68px] right-0 z-30 bg-card/95 backdrop-blur-sm border-t border-border safe-bottom-bar">
        <div className="max-w-3xl mx-auto px-3 py-2.5 flex items-center justify-between gap-3">
          <span className="text-[12px] text-muted-foreground">
            {conflict ? "自动保存已暂停，请选择版本" : "输入菜名后 0.8 秒自动保存草稿"}
          </span>
          <Button
            type="button"
            disabled={conflict}
            onClick={() => void handleSaveFinish()}
            className="h-11 px-8 text-[15px]"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>完成</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export default RecipeEditPage;
