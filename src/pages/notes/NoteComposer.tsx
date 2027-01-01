import { useEffect, useRef, useState } from "react";
import { Check, Hash, ImagePlus, Pin, X } from "lucide-react";
import { compressImageFile } from "@/adapters/device";
import { storage } from "@/adapters/storage";
import { RecipeCover } from "@/components/kitchen/RecipeCover";
import { Button } from "@/components/ui/button";
import { emptyNote, parseTags } from "@/core/notes";
import { cn } from "@/lib/utils";
import { useNoteStore } from "@/stores/noteStore";
import { toast } from "@/stores/toastStore";
import type { ItemDetails, NoteDraft, QuickNote } from "@/types/notes";

export const fieldClass = "w-full min-w-0 h-10 rounded-[6px] px-3 bg-background border border-border text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

export function ItemFields({ item, change }: { item: ItemDetails; change: (item: ItemDetails) => void }) {
  return (
    <div className="grid grid-cols-[1.2fr_1fr] gap-3 text-[13px] font-medium [&_input]:mt-1.5">
      <label className="col-span-2">物品名称
        <input required maxLength={120} value={item.name} className={fieldClass}
          onChange={e => change({ ...item, name: e.target.value })} />
      </label>
      <label className="col-span-2">存放位置
        <input maxLength={160} placeholder="选填" value={item.location} className={fieldClass}
          onChange={e => change({ ...item, location: e.target.value })} />
      </label>
      <label className="min-w-0">购入日期
        <input type="date" max="9999-12-31" value={item.purchased ?? ""} className={cn(fieldClass, "px-1.5")}
          onChange={e => change({ ...item, purchased: e.target.value || null })} />
      </label>
      <label className="min-w-0">价格
        <input inputMode="decimal" pattern="[0-9]{1,10}([.][0-9]{1,2})?" title="请输入金额，最多两位小数"
          value={item.price} placeholder="选填" className={fieldClass}
          onChange={e => change({ ...item, price: e.target.value })} />
      </label>
    </div>
  );
}

export function QuickComposer({ onSaved }: { onSaved: () => void }) {
  const scope = useNoteStore(s => s.scope);
  const [initial, setInitial] = useState<NoteDraft>();
  useEffect(() => {
    let active = true;
    void storage.getNoteDraft(scope).then(value => {
      if (active) setInitial(value ?? emptyNote());
    });
    return () => { active = false; };
  }, [scope]);
  return (
    <section aria-label="新建随手记" className="note-entry ic-card px-4 pt-3.5 pb-2.5 sm:px-5 sm:pt-4 sm:pb-3 focus-within:ring-1 focus-within:ring-primary">
      {initial ? <NoteComposer initial={initial} cacheKey={scope} onSaved={onSaved} /> : <div className="h-32" />}
    </section>
  );
}

interface ComposerProps {
  initial: NoteDraft;
  original?: QuickNote;
  cacheKey?: string;
  onSaved: () => void;
  onCancel?: () => void;
}

export function NoteComposer({ initial, original, cacheKey, onSaved, onCancel }: ComposerProps) {
  const supported = useNoteStore(s => s.supported);
  const [draft, setDraft] = useState(initial);
  const [tagsOpen, setTagsOpen] = useState(!!initial.tags.length);
  const [tagInput, setTagInput] = useState(initial.tags.join(" "));
  const [loading, setLoading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const tagField = useRef<HTMLInputElement>(null);
  const hasContent = Boolean(draft.text.trim() || draft.images.length || draft.item);
  const badTags = draft.tags.length > 20 || draft.tags.some(t => t.length > 32);
  const canSave = supported && hasContent && !loading && !badTags && (!draft.item || !!draft.item.name.trim());

  // Keep the inline composer separate from incoming shares and existing notes.
  const flushDraft = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!cacheKey || draft === initial) return;
    const flush = () => {
      flushDraft.current = null;
      void storage.setNoteDraft(cacheKey, hasContent || draft.tags.length || draft.pinned ? draft : null);
    };
    // Coalesce keystrokes when the draft includes large photos.
    if (!draft.images.length) return flush();
    const timer = window.setTimeout(flush, 250);
    flushDraft.current = () => { window.clearTimeout(timer); flush(); };
    return () => window.clearTimeout(timer);
  }, [cacheKey, draft, initial, hasContent]);
  useEffect(() => {
    const flush = () => flushDraft.current?.();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      flush();
    };
  }, []);

  async function addImages(files: File[]) {
    if (loading || !files.length) return;
    const available = 6 - draft.images.length;
    if (files.length > available) toast("每条随手记最多添加 6 张图片");
    setLoading(true);
    try {
      for (const image of files.slice(0, available)) {
        try {
          if (!image.type.startsWith("image/")) throw new Error();
          let src = await compressImageFile(image, 1440, 0.84);
          if (src.length > 1400000) src = await compressImageFile(image, 960, 0.72);
          if (src.length > 1400000 || !/^data:image\/(jpeg|png|webp);base64,/.test(src)) throw new Error();
          setDraft(d => ({ ...d, images: [...d.images, src] }));
        } catch {
          toast("图片过大或格式不支持，请换一张图片", "error");
        }
      }
    } finally {
      setLoading(false);
    }
  }

  function save() {
    if (!canSave) return;
    useNoteStore.getState().save(draft, original);
    if (cacheKey) {
      setDraft(emptyNote());
      setTagInput("");
      setTagsOpen(false);
    }
    onSaved();
  }

  return (
    <form className="min-w-0" onSubmit={e => { e.preventDefault(); save(); }}>
      <textarea rows={cacheKey ? 3 : 5} id={cacheKey ? "quick-note" : undefined}
        aria-label="随手记正文" placeholder="写下想法，或粘贴链接、图片…" maxLength={50000}
        className={cn("block w-full resize-none bg-transparent text-[16px] leading-7 outline-none placeholder:text-muted-foreground [field-sizing:content] max-h-[36dvh]", cacheKey ? "min-h-[84px]" : "min-h-32")}
        value={draft.text} onChange={e => setDraft({ ...draft, text: e.target.value })}
        onPaste={e => {
          const images = Array.from(e.clipboardData.files).filter(f => f.type.startsWith("image/"));
          if (images.length) {
            e.preventDefault();
            void addImages(images);
          }
        }}
        onKeyDown={e => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }} />
      {!!draft.images.length && <div className="my-3 flex flex-wrap gap-2">
        {draft.images.map((image, i) => (
          <div key={i} className="relative size-[76px] overflow-hidden rounded-[6px] bg-muted">
            <RecipeCover src={image} alt={"附图 " + (i + 1)} className="size-full object-cover" />
            <button type="button" aria-label={"移除图片 " + (i + 1)} className="absolute right-0 top-0 grid size-7 place-items-center rounded-bl-[6px] bg-black/60 text-white"
              onClick={() => setDraft({ ...draft, images: draft.images.filter((_, index) => index !== i) })}>
              <X size={16} />
            </button>
          </div>
        ))}
      </div>}
      {draft.item && <div className="border-t py-3">
        <ItemFields item={draft.item} change={item => setDraft({ ...draft, item })} />
        <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setDraft({ ...draft, item: null })}>移除物品信息</Button>
      </div>}
      {tagsOpen && <div className="mb-2 flex items-center gap-1.5 text-muted-foreground">
        <Hash size={16} />
        <input ref={tagField} aria-label="标签" value={tagInput} placeholder="用空格或逗号分隔标签"
          className="h-9 min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none"
          onChange={e => { setTagInput(e.target.value); setDraft({ ...draft, tags: parseTags(e.target.value) }); }}
          onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} />
      </div>}
      {!supported && <p role="status" className="mb-2 text-[13px] text-muted-foreground">尚未连接支持随手记的服务器，请检查网络或更新服务端后再保存。</p>}
      {badTags && <p role="alert" className="text-xs text-destructive">最多 20 个标签，每个不超过 32 个字</p>}
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => {
        void addImages(Array.from(e.target.files ?? []));
        e.target.value = "";
      }} />
      <div className="flex flex-wrap items-center gap-0.5 border-t border-border pt-2.5">
        <Button type="button" size="icon" variant="ghost" title="添加图片" aria-label="添加图片"
          onClick={() => file.current?.click()} disabled={loading || draft.images.length >= 6}><ImagePlus size={19} /></Button>
        <Button type="button" size="icon" variant="ghost" title="添加标签" aria-label="添加标签" aria-expanded={tagsOpen}
          className={tagsOpen ? "text-primary" : ""} onClick={() => {
            if (tagsOpen && !tagInput) setTagsOpen(false);
            else { setTagsOpen(true); requestAnimationFrame(() => tagField.current?.focus()); }
          }}><Hash size={19} /></Button>
        <Button type="button" size="icon" variant="ghost" title="置顶" aria-label="置顶这条随手记" aria-pressed={draft.pinned}
          className={draft.pinned ? "text-primary" : ""} onClick={() => setDraft({ ...draft, pinned: !draft.pinned })}>
          <Pin size={18} fill={draft.pinned ? "currentColor" : "none"} />
        </Button>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {onCancel ? <Button type="button" size="sm" variant="ghost" className="px-2" onClick={onCancel}>取消</Button>
            : <span className="hidden sm:inline text-[12px] text-muted-foreground mr-2">Ctrl / ⌘ + Enter</span>}
          <Button type="submit" size="sm" className="h-9 px-2.5 sm:px-4" disabled={!canSave}>
            <Check size={16} />{loading ? "处理中" : original ? "保存修改" : "保存"}
          </Button>
        </div>
      </div>
    </form>
  );
}
