import { Fragment, useMemo, useState } from "react";
import { Box, Hash, Image, Link2, NotebookPen, Pin, Search, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScreenTitle } from "@/components/ui/screen-title";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented";
import { filterNotes, type NoteFilter } from "@/core/notes";
import { dayWord, iso, todayISO } from "@/lib/dates";
import { useNoteStore } from "@/stores/noteStore";
import { toast } from "@/stores/toastStore";
import { NoteCard } from "./NoteCard";
import type { QuickNote } from "@/types/notes";
import { ConvertDialog, type Conversion } from "./ConvertNote";
import { NoteComposer, QuickComposer } from "./NoteComposer";

function sectionTitle(key: string) {
  if (key === "pinned") return "置顶";
  const today = todayISO();
  return (key.slice(0, 4) === today.slice(0, 4) ? "" : key.slice(0, 4) + "年") + dayWord(key, today);
}

export function NotesPage() {
  const notes = useNoteStore(s => s.notes);
  const scope = useNoteStore(s => s.scope);
  // Keep the edit and its base version alive even if a remote update removes
  // the card from the active filter (or deletes the note entirely).
  const [action, setAction] = useState<{ note: QuickNote; target: "edit" | Conversion }>();
  const close = () => setAction(undefined);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const [filter, setFilter] = useState<NoteFilter>("all");
  const tags = useMemo(() => Array.from(new Set(notes.flatMap(n => n.tags))).sort((a, b) => a.localeCompare(b, "zh")), [notes]);
  const visible = useMemo(() => filterNotes(notes, query, filter, tag), [notes, query, filter, tag]);
  const keys = visible.map(note => note.pinned ? "pinned" : iso(new Date(note.createdAt)));
  const reset = () => { setQuery(""); setTag(""); setFilter("all"); };
  const filtered = filter !== "all" || !!query || !!tag;
  return (
    <div className="h-full overflow-y-auto px-4 pt-4 pb-12 sm:px-6 sm:pt-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <header className="mb-4 flex items-center justify-between gap-3">
          <ScreenTitle bold="随手" light="记" className="shrink-0" />
          <div className="relative w-1/2 max-w-72">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
            <input type="search" id="note-search" aria-label="搜索随手记" placeholder="搜索随手记"
              className="ic-card h-10 w-full border border-border pr-3 pl-9 text-[14px] outline-none focus:border-primary"
              value={query} onChange={e => setQuery(e.target.value)} />
          </div>
        </header>
        <QuickComposer key={scope} onSaved={() => { reset(); toast("随手记已保存", "success"); }} />
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <SegmentedControl<NoteFilter> value={filter} onChange={setFilter} ariaLabel="筛选随手记" size="sm"
            className="grid w-full grid-cols-5 sm:flex sm:w-auto [&_button]:px-1 sm:[&_button]:px-3 [&_svg]:hidden sm:[&_svg]:block"
            options={[
              { value: "all", label: "全部" },
              { value: "pinned", label: "置顶", icon: <Pin size={14} /> },
              { value: "images", label: "图片", icon: <Image size={14} /> },
              { value: "links", label: "链接", icon: <Link2 size={14} /> },
              { value: "items", label: "物品", icon: <Box size={14} /> },
            ]} />
          {(tags.length > 0 || tag) && <Select value={"#" + tag} onValueChange={value => setTag(value.slice(1))}>
            <SelectTrigger aria-label="按标签筛选" className="h-8 max-w-40 px-2.5 text-[13px]">
              <Hash size={14} className="mr-1 inline text-muted-foreground" />{tag || "全部标签"}
            </SelectTrigger>
            <SelectContent className="max-w-[min(280px,90vw)]">
              <SelectItem value="#">全部标签</SelectItem>
              {tags.map(t => <SelectItem key={t} value={"#" + t} className="[overflow-wrap:anywhere]">{t}</SelectItem>)}
            </SelectContent>
          </Select>}
          {filtered && <Button variant="ghost" size="xs" className="px-1" onClick={reset}><X size={14} />清除筛选</Button>}
          {(tags.length > 0 || filtered || notes.length > 0) && <span role="status" className="ml-auto shrink-0 text-[12.5px] tabular-nums text-muted-foreground">{visible.length} 条</span>}
        </div>
        {!visible.length && <div className="mt-16 flex flex-col items-center gap-2 text-center text-muted-foreground">
          {filtered ? <Search size={32} strokeWidth={1.4} /> : <NotebookPen size={36} strokeWidth={1.4} />}
          <p className="mt-1 text-[15px] font-semibold text-foreground">{filtered ? "没有匹配的随手记" : "还没有随手记"}</p>
          {filtered ? <Button variant="outline" size="sm" onClick={reset}>查看全部</Button>
            : <p className="text-[13px] leading-relaxed">记下灵感、链接或照片，稍后可转为待办、事件、菜谱或物品记录。</p>}
        </div>}
        <div className="flex flex-col gap-3">
          {visible.map((note, index) => (
            <Fragment key={note.id}>
              {keys[index] !== keys[index - 1] && <h2 className="mt-5 flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
                {note.pinned && <Pin size={14} className="text-primary" fill="currentColor" />}
                {sectionTitle(keys[index])}<span className="ml-1 h-px flex-1 bg-border" />
              </h2>}
              <NoteCard note={note} onTag={setTag} onEdit={target => setAction({ note, target })} />
            </Fragment>
          ))}
        </div>
      </div>
      {action && (action.target === "edit" ? <Dialog open onOpenChange={open => { if (!open) close(); }}>
        <DialogContent className="w-[min(580px,calc(100vw-24px))] p-4 sm:p-5">
          <DialogHeader>
            <DialogTitle>编辑随手记</DialogTitle>
            <DialogDescription className="sr-only">编辑内容、图片、标签和置顶状态</DialogDescription>
          </DialogHeader>
          <NoteComposer initial={action.note} original={action.note} onCancel={close} onSaved={() => {
            close();
            toast("随手记已更新", "success");
          }} />
        </DialogContent>
      </Dialog> : <ConvertDialog note={action.note} target={action.target} close={close} />)}
    </div>
  );
}
