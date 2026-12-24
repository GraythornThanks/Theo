import { useState, type ReactNode } from "react";
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin, useDndContext,
  useDraggable, useDroppable, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type Modifier,
} from "@dnd-kit/core";
import { GripVertical, CookingPot, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ingredientName } from "@/core/kitchen/recipeEditing";
import { cn } from "@/lib/utils";

export interface BowlChoice {
  id: string;
  label: string;
  text: string;
}

// Resolve the card under the finger first. For an ingredient, the first row
// whose midpoint is below the pointer is the insertion point in that bowl.
const recipeCollision: CollisionDetection = (args) => {
  const { active, droppableContainers, droppableRects, pointerCoordinates } = args;
  const kind = active.data.current?.kind;
  if (!pointerCoordinates) return [];
  const hit = document.elementFromPoint(pointerCoordinates.x, pointerCoordinates.y);
  if (!hit || hit.closest("[data-recipe-actions]")) return [];
  const cards = droppableContainers.filter(({ data }) => {
    const target = data.current?.kind;
    if (target === "batch") return kind !== "step";
    if (target === "step") return kind === "step" || Boolean(active.data.current?.text);
    return false;
  });
  const hits = pointerWithin({ ...args, droppableContainers: cards });
  const card = hits[0]?.data?.droppableContainer;
  if (kind !== "ingredient" || card?.data.current?.kind !== "batch") return hits;

  let next = null;
  let nearest = Infinity;
  for (const row of droppableContainers) {
    if (row.data.current?.batchId !== card.id) continue;
    const rect = droppableRects.get(row.id);
    if (!rect) continue;
    const middle = rect.top + rect.height / 2;
    if (pointerCoordinates.y < middle && middle < nearest) {
      nearest = middle;
      next = row;
    }
  }
  return next ? [{ id: next.id }] : hits;
};

// Constrain just the preview. The drop point stays directly under the finger.
const keepPreviewVisible: Modifier = ({ transform, activeNodeRect, overlayNodeRect, windowRect }) => {
  if (!activeNodeRect || !overlayNodeRect || !windowRect) return transform;
  const left = activeNodeRect.left + transform.x;
  const maxLeft = windowRect.width - overlayNodeRect.width - 8;
  return { ...transform, x: Math.max(8, Math.min(maxLeft, left)) - activeNodeRect.left };
};

function DragPreview() {
  const { active, over } = useDndContext();
  const source = active?.data.current;
  const step = over?.data.current?.kind === "step" && source?.kind !== "step";
  return (
    <DragOverlay dropAnimation={null} modifiers={[keepPreviewVisible]}
      style={{ width: "max-content", height: "auto", pointerEvents: "none" }}>
      {source && (
        <div className="flex max-w-[min(70vw,18rem)] -translate-y-full items-center gap-1.5 rounded-md border border-primary bg-card px-3 py-2 text-sm font-semibold text-foreground shadow-[var(--shadow-float)]">
          <GripVertical className="size-4 shrink-0 text-primary" />
          <span className="truncate">{step ? source.text : source.label}</span>
        </div>
      )}
    </DragOverlay>
  );
}

export function RecipeEditorDrag({ children, onDrop }: {
  children: ReactNode;
  onDrop: (event: DragEndEvent) => void;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  return (
    <DndContext sensors={sensors} collisionDetection={recipeCollision} onDragEnd={onDrop}
      autoScroll={{ threshold: { x: 0, y: 0.18 }, acceleration: 7 }}>
      {children}
      <DragPreview />
    </DndContext>
  );
}

export function IngredientRow({ children, batchId, item, last, bowls, onMove }: {
  children: ReactNode;
  batchId: string;
  item: { uid: string; text: string };
  last: boolean;
  bowls: BowlChoice[];
  onMove: (itemId: string, batchId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const name = ingredientName(item.text);
  const { setNodeRef, attributes, listeners, isDragging, active, over } = useDraggable({
    id: item.uid, disabled: !name, data: { kind: "ingredient", label: item.text, text: name },
  });
  const position = useDroppable({
    id: `before-${item.uid}`, data: { kind: "position", batchId, beforeId: item.uid },
  });
  const append = last && active?.data.current?.kind === "ingredient" && over?.id === batchId;
  const showLine = !isDragging && (position.isOver || append);
  return (
    <div ref={position.setNodeRef} className={cn("relative flex items-center gap-1.5", isDragging && "opacity-40")}>
      {showLine && <span aria-hidden="true"
        className={cn("pointer-events-none absolute inset-x-0 h-0.5 rounded-full bg-primary", append ? "-bottom-1" : "-top-1")} />}
      <Popover open={open} onOpenChange={(value) => setOpen(value && bowls.length > 1)}>
        <PopoverTrigger asChild>
          <button type="button" ref={setNodeRef} {...attributes} {...listeners}
            disabled={!name} aria-label={`拖动食材「${name || "未填写"}」`}
            title={bowls.length > 1 ? "拖动排序、换碗或填入步骤，点击选择目标碗" : "拖动排序或填入步骤"}
            className="drag-handle grid size-8 pointer-coarse:size-10 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:invisible">
            <GripVertical aria-hidden="true" className="size-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-56 max-h-[50dvh] overflow-y-auto p-1.5" aria-label="移动食材">
          <p className="truncate px-2 py-1 text-xs text-muted-foreground">将{name}移到</p>
          {bowls.filter((b) => b.id !== batchId).map((b) => (
            <button key={b.id} type="button" className="block w-full cursor-pointer truncate rounded-md px-2 py-2.5 text-left text-sm hover:bg-muted"
              onClick={() => { setOpen(false); onMove(item.uid, b.id); }}>
              {b.label}
            </button>
          ))}
        </PopoverContent>
      </Popover>
      {children}
    </div>
  );
}

export function StepIngredients({ bowls, onInsert }: {
  bowls: BowlChoice[];
  onInsert: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const available = bowls.filter((b) => b.text);
  if (!available.length) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" title="插入整碗食材名"
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2 text-[12.5px] font-semibold hover:border-primary/60">
          <CookingPot className="size-3.5 max-[360px]:hidden" aria-hidden="true" />用料
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-h-[min(50dvh,var(--radix-popover-content-available-height))] max-w-[90vw] overflow-y-auto p-1.5"
        aria-label="插入用料" onCloseAutoFocus={(event) => event.preventDefault()}>
        <p className="px-2 py-1 text-xs text-muted-foreground">选择一碗，插入食材名</p>
        {available.map((b) => (
          <button key={b.id} type="button" className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-muted"
            onClick={() => { setOpen(false); onInsert(b.text); }}>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{b.label}</span>
              <span className="block text-xs leading-relaxed text-muted-foreground">{b.text}</span>
            </span>
            <Plus className="size-4 shrink-0 text-primary" />
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
