import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowLeft, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScreenTitle } from "@/components/ui/screen-title";
import { INGREDIENT_EMOJI_PALETTE } from "@/core/kitchen/dict/ingredients";
import { cn } from "@/lib/utils";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";

function splitTagLabel(tag: string): { emoji: string; name: string } {
  const m = tag.trim().match(/^(\S+)\s+(.+)$/);
  if (m && /\p{Extended_Pictographic}/u.test(m[1])) {
    return { emoji: m[1], name: m[2].trim() };
  }
  return { emoji: "", name: tag.trim() };
}

function SortableTagRow({
  tag,
  onEdit,
  onRemove,
}: {
  tag: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: tag,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative flex items-center gap-1.5 px-2 py-1.5 bg-card border-b border-border last:border-b-0 first:rounded-t-[8px] last:rounded-b-[8px]",
        isDragging && "z-10 rounded-[8px] ic-selected shadow-[var(--shadow-float)]",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`拖动排序 ${tag}`}
        className="drag-handle grid place-items-center w-9 h-9 rounded-[6px] shrink-0 text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing touch-none"
      >
        <GripVertical className="w-4 h-4" aria-hidden="true" />
      </button>
      <span className="flex-1 min-w-0 truncate text-[14.5px] font-semibold text-foreground">
        {tag}
      </span>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`编辑分类 ${tag}`}
        className="grid place-items-center w-9 h-9 rounded-[6px] shrink-0 text-muted-foreground hover:text-primary hover:bg-muted cursor-pointer"
      >
        <Pencil className="w-4 h-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`删除分类 ${tag}`}
        className="grid place-items-center w-9 h-9 rounded-[6px] shrink-0 text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer"
      >
        <Trash2 className="w-4 h-4" aria-hidden="true" />
      </button>
    </li>
  );
}

export function TagsManagePage() {
  const navigate = useNavigate();
  const managedTags = useRecipeStore((s) => s.managedTags);
  const addManagedTag = useRecipeStore((s) => s.addManagedTag);
  const renameManagedTag = useRecipeStore((s) => s.renameManagedTag);
  const removeManagedTag = useRecipeStore((s) => s.removeManagedTag);
  const reorderManagedTags = useRecipeStore((s) => s.reorderManagedTags);

  const [pickedEmoji, setPickedEmoji] = useState("🍳");
  const [tagName, setTagName] = useState("");
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [editEmoji, setEditEmoji] = useState("");
  const [editName, setEditName] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 5 } }),
  );

  const handleAdd = async () => {
    const clean = tagName.trim();
    if (!clean) {
      toast("请输入分类名称");
      return;
    }
    const label = pickedEmoji ? `${pickedEmoji} ${clean}` : clean;
    const ok = await addManagedTag(label);
    if (ok) {
      setTagName("");
      toast(`已新增分类：${label}`, "success");
    } else {
      toast("分类已存在或名称无效", "error");
    }
  };

  const openEdit = (tag: string) => {
    const { emoji, name } = splitTagLabel(tag);
    setEditingTag(tag);
    setEditEmoji(emoji);
    setEditName(name);
  };

  const handleSaveEdit = async () => {
    if (!editingTag) return;
    const clean = editName.trim();
    if (!clean) {
      toast("请输入分类名称");
      return;
    }
    const nextLabel = editEmoji ? `${editEmoji} ${clean}` : clean;
    const ok = await renameManagedTag(editingTag, nextLabel);
    if (ok) {
      setEditingTag(null);
      if (nextLabel !== editingTag) {
        toast(`已更新分类：${nextLabel}`, "success");
      }
    } else {
      toast("分类已存在或名称无效", "error");
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = managedTags.indexOf(String(active.id));
    const newIdx = managedTags.indexOf(String(over.id));
    if (oldIdx >= 0 && newIdx >= 0) {
      void reorderManagedTags(arrayMove(managedTags, oldIdx, newIdx));
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-16">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center gap-1 -mx-1 mb-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => navigate("/recipes")}
            aria-label="返回菜本"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </Button>
        </div>

        <header className="flex items-baseline justify-between gap-3 mb-6">
          <ScreenTitle bold="菜谱" light="分类" />
          <span className="text-[13px] text-muted-foreground tabular-nums">
            共 {managedTags.length} 个
          </span>
        </header>

        <section aria-labelledby="new-tag-heading" className="ic-card p-4 mb-6">
          <h2 id="new-tag-heading" className="text-[14.5px] font-semibold text-foreground m-0 mb-3">
            新建分类
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAdd();
            }}
            className="flex items-center gap-2"
          >
            <span
              className="w-11 h-11 rounded-[6px] bg-[var(--pastel-mint)] border border-[var(--ic-ink)] flex items-center justify-center text-xl shrink-0"
              aria-hidden="true"
            >
              {pickedEmoji}
            </span>
            <input
              type="text"
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder="分类名，如：海鲜"
              aria-label="分类名"
              className="flex-1 min-w-0 h-11 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
            <Button type="submit" className="h-11 shrink-0">
              <Plus className="w-4 h-4" aria-hidden="true" />
              添加
            </Button>
          </form>

          <div className="text-[12.5px] text-muted-foreground mt-4 mb-2">选一个图标</div>
          <div role="group" aria-label="分类图标" className="flex flex-wrap gap-1.5">
            {INGREDIENT_EMOJI_PALETTE.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setPickedEmoji(em)}
                aria-pressed={pickedEmoji === em}
                aria-label={`图标 ${em}`}
                className={cn(
                  "w-10 h-10 rounded-[6px] text-xl flex items-center justify-center cursor-pointer transition-colors",
                  pickedEmoji === em
                    ? "bg-[var(--pastel-mint)] ic-selected"
                    : "bg-muted/70 hover:bg-muted",
                )}
              >
                {em}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="tag-order-heading">
          <h2
            id="tag-order-heading"
            className="text-[14.5px] font-semibold text-foreground m-0 mb-3"
          >
            菜本分类按该顺序显示
          </h2>

          {managedTags.length === 0 ? (
            <p className="text-[13.5px] text-muted-foreground m-0">
              还没有分类。在上面建一个，比如「猪肉」或「素菜」。
            </p>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={managedTags} strategy={verticalListSortingStrategy}>
                <ul className="ic-card list-none m-0 p-0">
                  {managedTags.map((tag) => (
                    <SortableTagRow
                      key={tag}
                      tag={tag}
                      onEdit={() => openEdit(tag)}
                      onRemove={() => void removeManagedTag(tag)}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          )}
        </section>
      </div>

      <Dialog open={editingTag !== null} onOpenChange={(open) => !open && setEditingTag(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>编辑分类</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveEdit();
            }}
            className="flex flex-col gap-4"
          >
            <div className="flex items-center gap-2">
              <span
                className="w-11 h-11 rounded-[6px] bg-muted border border-border flex items-center justify-center text-xl shrink-0"
                aria-hidden="true"
              >
                {editEmoji || "—"}
              </span>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="分类名"
                aria-label="编辑分类名"
                className="flex-1 min-w-0 h-11 rounded-[8px] border border-border bg-background px-3 text-[14px] text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[12.5px] text-muted-foreground">选一个图标</span>
                {editEmoji && (
                  <button
                    type="button"
                    onClick={() => setEditEmoji("")}
                    className="text-[12px] font-semibold text-muted-foreground hover:text-primary cursor-pointer"
                  >
                    清除图标
                  </button>
                )}
              </div>
              <div role="group" aria-label="编辑分类图标" className="flex flex-wrap gap-1.5">
                {INGREDIENT_EMOJI_PALETTE.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEditEmoji((prev) => (prev === em ? "" : em))}
                    aria-pressed={editEmoji === em}
                    aria-label={`选择图标 ${em}`}
                    className={cn(
                      "w-10 h-10 rounded-[6px] text-xl flex items-center justify-center cursor-pointer transition-colors",
                      editEmoji === em
                        ? "bg-[var(--pastel-mint)] ic-selected"
                        : "bg-muted/70 hover:bg-muted",
                    )}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <Button type="submit" className="w-full h-11">
              保存
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default TagsManagePage;
