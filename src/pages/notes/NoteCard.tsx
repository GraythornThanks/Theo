import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { Box, Pencil, Pin, Trash2 } from "lucide-react";
import { RecipeCover } from "@/components/kitchen/RecipeCover";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { noteLinks } from "@/core/notes";
import { cn } from "@/lib/utils";
import { useNoteStore } from "@/stores/noteStore";
import type { QuickNote } from "@/types/notes";
import { ConvertMenu, type Conversion } from "./ConvertNote";

const NoteText = memo(function NoteText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 360 || text.split("\n", 9).length > 8;
  const content: ReactNode[] = [];
  let offset = 0;
  for (const { start, label, url } of noteLinks(text)) {
    content.push(text.slice(offset, start), (
      <a key={start} className="underline underline-offset-4 decoration-primary hover:text-primary"
        target="_blank" rel="noopener noreferrer" href={url}>{label}</a>
    ));
    offset = start + label.length;
  }
  content.push(text.slice(offset));
  return (
    <>
      <p className={cn("whitespace-pre-wrap [overflow-wrap:anywhere] leading-[1.85] text-[15px]", long && !expanded && "line-clamp-6")}>{content}</p>
      {long && <Button size="xs" variant="text" className="px-0" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? "收起" : "展开全文"}</Button>}
    </>
  );
});

// Authenticated media uses fetch(), so a native lazy <img> alone would still
// download every photo in the notebook as soon as the page opens.
function Photo({ image, index, preview }: { image: string; index: number; preview: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(() => image.startsWith("data:") || typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (visible || !button.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(true);
    }, { rootMargin: "300px" });
    observer.observe(button.current);
    return () => observer.disconnect();
  }, [visible]);
  return (
    <button ref={button} type="button" onClick={preview} aria-label={"查看图片 " + (index + 1)}
      className="aspect-square cursor-zoom-in overflow-hidden rounded-[6px] bg-muted">
      {visible && <RecipeCover src={image} alt={"图片 " + (index + 1)} className="size-full object-cover" />}
    </button>
  );
}

interface NoteCardProps {
  note: QuickNote;
  onTag: (tag: string) => void;
  onEdit: (target: "edit" | Conversion) => void;
}

export function NoteCard({ note, onTag, onEdit }: NoteCardProps) {
  const [deleting, setDeleting] = useState<QuickNote>();
  const [preview, setPreview] = useState("");
  const created = new Date(note.createdAt);
  const { item, pinned } = note;
  const pinLabel = pinned ? "取消置顶" : "置顶";
  return (
    <article className="note-paper ic-card px-3.5 pt-2.5 pb-4 sm:px-5 sm:pb-5">
      <header className="mb-1.5 flex items-center gap-1 text-[12px] text-muted-foreground">
        <time className="tabular-nums" dateTime={note.createdAt} title={created.toLocaleString("zh-CN")}>
          {pinned && created.toLocaleDateString("zh-CN", { month: "short", day: "numeric" }) + " "}
          {created.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}
        </time>
        <div className="ml-auto flex items-center">
          <ConvertMenu onChoose={onEdit} />
          <Button size="icon" variant="ghost" aria-label={pinLabel} title={pinLabel} aria-pressed={pinned}
            onClick={() => useNoteStore.getState().save({ ...note, pinned: !pinned }, note)}
            className={pinned ? "text-primary" : ""}>
            <Pin size={16} fill={pinned ? "currentColor" : "none"} />
          </Button>
          <Button size="icon" variant="ghost" aria-label="编辑随手记" title="编辑" onClick={() => onEdit("edit")}><Pencil size={16} /></Button>
          <Button size="icon" variant="ghost" aria-label="删除随手记" title="删除" className="hover:text-destructive" onClick={() => setDeleting(note)}><Trash2 size={16} /></Button>
        </div>
      </header>
      {item && <div className="mb-2.5 flex items-start gap-2.5 rounded-[6px] bg-[var(--pastel-ice)] p-3 text-[14px] [overflow-wrap:anywhere]">
        <Box className="mt-0.5 shrink-0" size={17} />
        <div>
          <strong className="font-semibold">{item.name}</strong>
          <div className="flex flex-wrap gap-x-4 text-[13px] text-muted-foreground">
            {item.location && <span>存放于 {item.location}</span>}
            {item.purchased && <span>{item.purchased} 购入</span>}
            {item.price && <span>价格 {item.price}</span>}
          </div>
        </div>
      </div>}
      {note.text && <NoteText text={note.text} />}
      {!!note.images.length && <div className="mt-3 grid max-w-[480px] grid-cols-3 gap-2">
        {note.images.map((image, index) => (
          <Photo key={index} image={image} index={index} preview={() => setPreview(image)} />
        ))}
      </div>}
      {!!note.tags.length && <div className="mt-3 flex flex-wrap gap-1.5">
        {note.tags.map(tag => <button key={tag} type="button" onClick={() => onTag(tag)}
          className="rounded-[5px] bg-[var(--pastel-mint)] px-2 py-1 text-[12.5px] font-medium text-foreground hover:underline [overflow-wrap:anywhere]">#{tag}</button>)}
      </div>}
      {deleting && <Dialog open onOpenChange={open => { if (!open) setDeleting(undefined); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除这条随手记？</DialogTitle>
            <DialogDescription>删除后无法恢复。已转出的任务和菜品会保留。</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row justify-end">
            <Button variant="ghost" onClick={() => setDeleting(undefined)}>取消</Button>
            <Button variant="destructive" onClick={() => useNoteStore.getState().remove(deleting)}>确认删除</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>}
      {preview && <Dialog open onOpenChange={open => { if (!open) setPreview(""); }}>
        <DialogContent className="w-[min(920px,calc(100vw-20px))] p-3">
          <DialogTitle className="px-1 py-1 text-[15px]">查看图片</DialogTitle>
          <DialogDescription className="sr-only">随手记附图</DialogDescription>
          <RecipeCover src={preview} alt="随手记原图" className="mx-auto max-h-[74dvh] max-w-full object-contain" />
        </DialogContent>
      </Dialog>}
    </article>
  );
}
