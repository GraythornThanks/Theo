import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRightLeft, Bell, BookOpen, Box, CheckSquare, ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { duplicateDish, newIdea } from "@/core/kitchen/recipeIdeas";
import { noteLinks } from "@/core/notes";
import { todayISO, uid } from "@/lib/dates";
import { useNoteStore } from "@/stores/noteStore";
import { usePlannerStore } from "@/stores/plannerStore";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";
import type { ItemDetails, QuickNote } from "@/types/notes";
import { fieldClass, ItemFields } from "./NoteComposer";

const options = [
  { key: "todo", label: "待办", icon: CheckSquare },
  { key: "event", label: "日历事件", icon: Bell },
  { key: "recipe", label: "菜谱草稿", icon: BookOpen },
  { key: "learn", label: "想学的菜", icon: ChefHat },
  { key: "item", label: "物品记录", icon: Box },
] as const;
export type Conversion = typeof options[number];

export function ConvertMenu({ onChoose }: { onChoose: (target: Conversion) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="px-2"><ArrowRightLeft size={15} />转为</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options.map(option => (
          <DropdownMenuItem key={option.key} onSelect={() => onChoose(option)}>
            <option.icon size={16} />{option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ConvertDialog({ note, target, close }: { note: QuickNote; target: Conversion; close: () => void }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(() => Array.from(note.item?.name ?? note.text.trim().split("\n", 1)[0]).slice(0, 120).join(""));
  const [item, setItem] = useState<ItemDetails>(() => note.item ?? { name: title, location: "", price: "", purchased: null });
  const [date, setDate] = useState(todayISO);
  const [time, setTime] = useState("");
  const kind = target.key;
  const planner = kind === "todo" || kind === "event";
  const recipe = kind === "recipe" || kind === "learn";
  const recipes = useRecipeStore(s => s.recipes);
  const name = (kind === "item" ? item.name : title).trim();
  const valid = !!name && (kind !== "event" || !!date);
  const description = planner ? "正文会复制到备注，原随手记和图片会保留。"
    : kind === "item" ? "物品信息保存在原随手记中，可按「物品」筛选。"
    : kind === "recipe" ? "原文会复制到菜谱备注，图片保留在原随手记中。"
    : "将正文、首个链接和首张图放入菜本的「想学」，保留原随手记。";

  function convert() {
    if (!valid) return;
    let view: (() => void) | undefined;
    if (planner) {
      const task = usePlannerStore.getState().createTask({
        title: name, kind, notes: note.text, tags: note.tags, date: date || null, time: date && time ? time : null,
      });
      view = () => {
        const store = usePlannerStore.getState();
        if (kind === "event") {
          store.setUI({ calDate: date, sel: task.id, habitSel: null });
          navigate("/calendar");
        } else {
          store.setUI({ view: "inbox", sel: task.id, habitSel: null });
          navigate("/tasks");
        }
      };
    } else if (kind === "item") {
      useNoteStore.getState().save({ ...note, item: { ...item, name } }, note);
    } else if (kind === "learn") {
      const store = useRecipeStore.getState();
      const idea = newIdea(store.recipes, "learn", name);
      void store.upsertRecipe({ ...idea, note: note.text, idea: {
        ...idea.idea, source: "随手记", url: noteLinks(note.text)[0]?.url ?? "", image: note.images[0] ?? "",
      } });
      view = () => {
        store.clearFilters();
        store.setStatusFilter("ideas");
        navigate("/recipes");
      };
    } else {
      const id = uid();
      void useRecipeStore.getState().upsertRecipe({
        id, title: name, note: note.text, isDraft: true, tags: [], ingredientBowls: [], ingredients: [], steps: [],
      });
      view = () => navigate("/recipes/" + id + "/edit");
    }
    close();
    toast({ message: "已保存" + target.label, tone: "success", undoLabel: "查看", onUndo: view });
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="p-5">
        <DialogHeader>
          <DialogTitle>转为{target.label}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form className="grid min-w-0 gap-3" onSubmit={e => { e.preventDefault(); convert(); }}>
          {kind === "item" ? <ItemFields item={item} change={setItem} /> : (
            <label className="text-[13px] font-medium">{recipe ? "菜名" : "标题"}
              <input className={fieldClass + " mt-1.5"} required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} />
            </label>
          )}
          {recipe && duplicateDish(recipes, name) && <p className="text-[13px] text-muted-foreground">菜本里已有同名菜品，继续会另存一份。</p>}
          {planner && <div className="grid grid-cols-[1.2fr_1fr] gap-2 text-[13px] font-medium [&_input]:mt-1.5">
            <label className="min-w-0">日期{kind === "todo" && "（选填）"}
              <input type="date" className={fieldClass} value={date} max="9999-12-31" required={kind === "event"} onChange={e => setDate(e.target.value)} />
            </label>
            <label className="min-w-0">时间（选填）
              <input type="time" className={fieldClass} value={time} disabled={!date} onChange={e => setTime(e.target.value)} />
            </label>
          </div>}
          <DialogFooter className="flex-row justify-end">
            <Button type="button" variant="ghost" onClick={close}>取消</Button>
            <Button type="submit" disabled={!valid}>确认保存</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
