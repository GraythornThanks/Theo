import { useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { apiRepository } from "@/adapters/apiRepository";
import { compressImageFile, compressImageToBlob } from "@/adapters/device";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { duplicateDish, ideaGroups, inGroup, isPendingRecipe, referenceUrl, type PendingRecipe } from "@/core/kitchen/recipeIdeas";
import { cn } from "@/lib/utils";
import { useRecipeStore } from "@/stores/recipeStore";
import { toast } from "@/stores/toastStore";
import type { IdeaGroup, Recipe } from "@/types/kitchen";
import { RecipeCover } from "./RecipeCover";
import { RecipeReference } from "./RecipeReference";

const input = "mt-1.5 block w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2.5 text-[14px] font-normal text-foreground focus:outline-none focus:border-primary";

export function duplicateMessage(r: Recipe) {
  const where = isPendingRecipe(r) ? ideaGroups[r.idea.group] : r.isDraft ? "草稿箱" : "菜本";
  return `「${where}」已有「${r.title}」`;
}

export function IdeaEditor({ item, isNew, onClose, onSave }: {
  item: PendingRecipe;
  isNew: boolean;
  onClose: () => void;
  onSave: (recipe: PendingRecipe) => void;
}) {
  const recipes = useRecipeStore(s => s.recipes);
  const [title, setTitle] = useState(item.title);
  const [note, setNote] = useState(item.note ?? "");
  const [idea, setIdea] = useState(item.idea);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const duplicate = duplicateDish(recipes, title, item.id);
  const url = referenceUrl(idea.url);
  const invalid = !!idea.url.trim() && !url;

  const upload = async (image?: File) => {
    if (!image) return;
    setUploading(true);
    try {
      const blob = await compressImageToBlob(image);
      const result = await apiRepository.uploadMediaFile(blob, "reference.jpg").catch(() => null);
      const src = result?.url || await compressImageFile(image);
      setIdea(prev => ({ ...prev, image: src }));
    } catch {
      toast("无法读取图片，请换一张重试", "error");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent aria-describedby={undefined} className="gap-3 p-5">
        <DialogTitle>{isNew ? "加入待收录" : "编辑待收录"}</DialogTitle>
        <form className="grid min-w-0 gap-3 text-[13px] font-semibold" onSubmit={event => {
          event.preventDefault();
          if (!title.trim() || uploading || invalid) return;
          const position = idea.group === item.idea.group ? item.idea.position :
            (inGroup(recipes, idea.group)[0]?.idea.position ?? 1) - 1;
          onSave({ ...item, title: title.trim(), note: note.trim(),
            idea: { ...idea, position, source: idea.source.trim(), url } });
        }}>
          <div role="group" aria-label="收录状态" className="grid grid-cols-2 gap-2">
            {(Object.keys(ideaGroups) as IdeaGroup[]).map(group => (
              <Button key={group} type="button" variant="outline" aria-pressed={idea.group === group}
                className={cn(idea.group === group && "ic-selected bg-[var(--pastel-mint)]")}
                onClick={() => setIdea({ ...idea, group })}>{ideaGroups[group]}</Button>
            ))}
          </div>
          <label>菜名<input className={input} value={title} placeholder="输入菜名" required
            onChange={e => setTitle(e.target.value)} /></label>
          {duplicate && <p role="status" className="font-normal text-muted-foreground">{duplicateMessage(duplicate)}，仍可另存。</p>}
          <label>来源（选填）<input className={input} placeholder="厨师、博主或餐厅" value={idea.source}
            onChange={e => setIdea({ ...idea, source: e.target.value })} /></label>
          <label>参考链接（选填）<input className={input} placeholder="https://" inputMode="url" autoCapitalize="none"
            value={idea.url} aria-invalid={invalid} onChange={e => setIdea({ ...idea, url: e.target.value })} /></label>
          {invalid && <p role="alert" className="text-destructive">请填写完整的 http 或 https 链接</p>}
          <label>备注（选填）<textarea className={input} rows={3} placeholder="想学的技巧、配方或试做心得"
            value={note} onChange={e => setNote(e.target.value)} /></label>
          <div className="flex flex-wrap items-center gap-2">
            <input type="file" ref={file} accept="image/*" hidden aria-label="选择参考图"
              onChange={e => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
            {idea.image && <RecipeCover src={idea.image} alt="参考图缩略图" className="size-11 rounded-md object-cover" />}
            <Button variant="outline" type="button" disabled={uploading} onClick={() => file.current?.click()}>
              <Camera className="size-4" />{uploading ? "正在处理…" : idea.image ? "更换参考图" : "添加参考图"}
            </Button>
            {idea.image && <Button type="button" variant="ghost" size="icon" aria-label="移除参考图"
              onClick={() => setIdea({ ...idea, image: "" })}><X className="size-4" /></Button>}
          </div>
          <RecipeReference idea={{ ...idea, source: "", url }} />
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>取消</Button>
            <Button type="submit" disabled={!title.trim() || uploading || invalid}>{duplicate ? "仍然保存" : "保存"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
