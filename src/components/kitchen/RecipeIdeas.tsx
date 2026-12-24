import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin, useDraggable, useDroppable,
  useSensor, useSensors, type CollisionDetection,
} from "@dnd-kit/core";
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronRight, GripVertical, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { duplicateDish, ideaGroups, inGroup, moveIdea, newIdea, referenceUrl, type PendingRecipe } from "@/core/kitchen/recipeIdeas";
import { cn } from "@/lib/utils";
import { useRecipeStore } from "@/stores/recipeStore";
import type { IdeaGroup, Recipe } from "@/types/kitchen";
import { IdeaEditor, duplicateMessage } from "./IdeaEditor";
import { RecipeCover } from "./RecipeCover";

const groupKeys = Object.keys(ideaGroups) as IdeaGroup[];
const other = (group: IdeaGroup) => group === "learn" ? "record" : "learn";

// The drop indicator follows the pointer, including the space below the last row.
const insertion: CollisionDetection = args => {
  const hits = pointerWithin(args);
  const row = hits.find(h => h.data?.droppableContainer.data.current?.row);
  if (!row || !args.pointerCoordinates) return hits;
  const rect = args.droppableRects.get(row.id);
  const data = row.data?.droppableContainer.data.current;
  if (rect && args.pointerCoordinates.y > rect.top + rect.height / 2) {
    return [{ id: data.next ?? data.group }];
  }
  return [row];
};

type Actions = {
  edit: (r: PendingRecipe) => void;
  remove: (r: PendingRecipe) => void;
  start: (r: PendingRecipe) => void;
  move: (id: string, group: IdeaGroup, before?: string) => void;
};

function IdeaRow({ item, list, index, actions }: {
  item: PendingRecipe; list: PendingRecipe[]; index: number; actions: Actions;
}) {
  const { id, title, idea } = item;
  const [open, setOpen] = useState(false);
  const drag = useDraggable({ id, data: { title } });
  const drop = useDroppable({ id, data: { row: true, group: idea.group, next: list[index + 1]?.id } });
  const switchGroup = () => actions.move(id, other(idea.group));
  const link = referenceUrl(idea.url);
  const subtitle = [idea.source || (link && new URL(link).hostname), item.note].filter(Boolean).join(" · ");
  const option = "w-full justify-start text-[13px]";
  return (
    <li ref={drop.setNodeRef} className={cn("relative", drop.isOver && "before:absolute before:inset-x-1 before:top-0 before:h-0.5 before:bg-primary")}>
      <div ref={drag.setNodeRef} className={cn("flex min-h-16 items-center gap-1 py-2 pl-0.5 pr-1 sm:gap-2 sm:pr-2", drag.isDragging && "opacity-35")}>
        <button type="button" {...drag.attributes} {...drag.listeners} aria-label={`拖动「${title}」`}
          className="flex h-11 w-8 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-muted-foreground active:cursor-grabbing"
          onClick={() => setOpen(true)}>
          <GripVertical className="size-4" />
        </button>
        <button type="button" onClick={() => actions.edit(item)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1 text-left">
          {idea.image && <RecipeCover src={idea.image} alt="" className="size-10 shrink-0 rounded-md object-cover" />}
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold">{title}</span>
            {subtitle && <span className="mt-0.5 block truncate text-[12.5px] text-muted-foreground">{subtitle}</span>}
          </span>
        </button>
        {idea.group === "learn" && !idea.started ? (
          <Button variant="outline" size="sm" className="gap-1 px-2" onClick={switchGroup}><Check className="size-3.5" />学会了</Button>
        ) : (
          <Button variant="outline" size="sm" className="border-transparent bg-[var(--pastel-mint)] px-2.5" onClick={() => actions.start(item)}>
            {idea.started ? "继续录入" : "录入"}
          </Button>
        )}
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={`更多操作「${title}」`}><MoreHorizontal className="size-4" /></Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-40 p-1.5" onClick={() => setOpen(false)}>
            <Button variant="ghost" className={option} onClick={() => actions.edit(item)}><Pencil className="size-4" />编辑</Button>
            <Button variant="ghost" className={option} onClick={() => actions.start(item)}>
              <ChevronRight className="size-4" />{idea.started ? "继续录入" : "开始录入"}
            </Button>
            <Button variant="ghost" className={option} onClick={switchGroup}>
              <Check className="size-4" />移至{ideaGroups[other(idea.group)]}
            </Button>
            {index > 0 && <Button variant="ghost" className={option} onClick={() => actions.move(id, idea.group, list[index - 1].id)}><ArrowUp className="size-4" />上移</Button>}
            {index < list.length - 1 && <Button variant="ghost" className={option} onClick={() => actions.move(id, idea.group, list[index + 2]?.id)}><ArrowDown className="size-4" />下移</Button>}
            <Button variant="ghost" className={cn(option, "text-destructive")} onClick={() => actions.remove(item)}><Trash2 className="size-4" />删除</Button>
          </PopoverContent>
        </Popover>
      </div>
    </li>
  );
}

function IdeaSection({ group, list, collapsed, toggle, actions, searching }: {
  group: IdeaGroup; list: PendingRecipe[]; collapsed: boolean; toggle: () => void;
  actions: Actions; searching: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: group, data: { group } });
  return (
    <section ref={setNodeRef} aria-label={ideaGroups[group]} className="mt-4 pb-1">
      <button className="flex h-10 w-full cursor-pointer items-center gap-2 text-left text-[14px] font-semibold" type="button" onClick={toggle} aria-expanded={!collapsed}>
        <ChevronDown className={cn("size-4 text-muted-foreground", collapsed && "-rotate-90")} />
        {ideaGroups[group]} <span className={cn("rounded-[5px] px-2 py-0.5 text-xs tabular-nums", group === "learn" ? "bg-[var(--pastel-cream)]" : "bg-[var(--pastel-mint)]")}>{list.length}</span>
      </button>
      {!collapsed && (list.length ? (
        <ul className="ic-card m-0 list-none divide-y divide-border p-0">
          {list.map((item, index) => <IdeaRow key={item.id} {...{ item, list, index, actions }} />)}
        </ul>
      ) : (
        <div className={cn("rounded-lg border border-dashed border-border px-4 py-5 text-center text-[13px] text-muted-foreground", isOver && "bg-[var(--pastel-mint)]")}>
          {searching ? "没有匹配的菜品" : group === "learn" ? "看到感兴趣的菜，先记下菜名。" : "学会后点「学会了」，或直接拖到这里。"}
        </div>
      ))}
      {isOver && <div className="h-0.5 bg-primary" />}
    </section>
  );
}

export function RecipeIdeas({ visible, adding, setAdding }: {
  visible: Recipe[]; adding: boolean; setAdding: (value: boolean) => void;
}) {
  const recipes = useRecipeStore(s => s.recipes);
  const keyword = useRecipeStore(s => s.keyword);
  const setKeyword = useRecipeStore(s => s.setKeyword);
  const save = useRecipeStore(s => s.upsertRecipe);
  const remove = useRecipeStore(s => s.removeRecipe);
  const navigate = useNavigate();
  const [group, setGroup] = useState<IdeaGroup>("learn");
  const [title, setTitle] = useState("");
  const [collapsed, setCollapsed] = useState({ learn: false, record: false });
  const [editing, setEditing] = useState<PendingRecipe>();
  const [deleting, setDeleting] = useState<PendingRecipe>();
  const [dragTitle, setDragTitle] = useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const input = useRef<HTMLInputElement>(null);
  const duplicate = duplicateDish(recipes, title);
  const reveal = (target: IdeaGroup) => setCollapsed(prev => ({ ...prev, [target]: false }));
  const persist = (item: PendingRecipe) => save({ ...item, updatedAt: new Date().toISOString() });
  const close = () => { setEditing(undefined); setAdding(false); };
  const add = (item: PendingRecipe) => {
    void persist(item);
    reveal(item.idea.group);
    setKeyword("");
    if (!editing) setTitle("");
    close();
  };
  const actions: Actions = {
    edit: setEditing,
    remove: setDeleting,
    start(item) {
      if (!item.idea.started) void persist({ ...item, idea: { ...item.idea, started: true } });
      navigate(`/recipes/${item.id}/edit`);
    },
    move(id, destination, before) {
      const changes = moveIdea(recipes, id, destination, before);
      changes.forEach(r => void persist(r));
      if (changes.length) reveal(destination);
    },
  };

  return (
    <>
      <form className="flex items-center gap-2" onSubmit={event => {
        event.preventDefault();
        if (!title.trim()) return;
        if (duplicate) { setAdding(true); return; }
        add(newIdea(recipes, group, title));
        input.current?.focus();
      }}>
        <div className="ic-card flex min-w-0 flex-1 items-center overflow-hidden border border-border focus-within:border-primary">
          <select aria-label="快速添加到" className="h-11 max-w-24 cursor-pointer bg-card px-1.5 text-[13px] font-semibold text-foreground focus-visible:outline-none" value={group}
            onChange={e => setGroup(e.target.value as IdeaGroup)}>
            {groupKeys.map(key => <option key={key} value={key}>{ideaGroups[key]}</option>)}
          </select>
          <input ref={input} className="h-11 min-w-0 flex-1 border-l border-border bg-transparent px-3 text-[15px] focus-visible:outline-none"
            aria-label="快速添加菜名" placeholder="输入菜名，回车添加" value={title} onChange={e => setTitle(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault(); }} />
        </div>
        <Button type="submit" size="icon" className="size-11" aria-label="快速添加" disabled={!title.trim()}><Plus className="size-5" /></Button>
      </form>
      {duplicate && <p role="status" className="mt-2 break-all text-[13px] text-muted-foreground">{duplicateMessage(duplicate)}，可点加号确认另存。</p>}
      <DndContext sensors={sensors} collisionDetection={insertion}
        onDragStart={({ active }) => setDragTitle(active.data.current?.title)}
        onDragCancel={() => setDragTitle("")}
        onDragEnd={({ active, over }) => {
          setDragTitle("");
          if (over?.data.current) actions.move(String(active.id), over.data.current.group, over.data.current.row ? String(over.id) : undefined);
        }}>
        {groupKeys.map(key => <IdeaSection key={key} group={key} list={inGroup(visible, key)} searching={!!keyword}
          actions={actions} collapsed={collapsed[key]} toggle={() => setCollapsed(prev => ({ ...prev, [key]: !prev[key] }))} />)}
        <DragOverlay dropAnimation={null} style={{ pointerEvents: "none" }}>
          {dragTitle && <div className="ic-card truncate border border-primary px-4 py-3 font-semibold">{dragTitle}</div>}
        </DragOverlay>
      </DndContext>
      {(editing || adding) && <IdeaEditor item={editing ?? newIdea(recipes, group, title)} isNew={!editing} onClose={close} onSave={add} />}
      <Dialog open={!!deleting} onOpenChange={open => { if (!open) setDeleting(undefined); }}>
        <DialogContent>
          <DialogTitle>删除待收录的菜品？</DialogTitle>
          <DialogDescription className="break-all">将删除「{deleting?.title}」{deleting?.idea.started ? "及其草稿" : ""}，无法恢复。</DialogDescription>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(undefined)}>取消</Button>
            <Button variant="destructive" onClick={() => { if (deleting) void remove(deleting.id); setDeleting(undefined); }}>确认删除</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
