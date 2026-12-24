import { useState } from "react";
import { ExternalLink, Image as ImageIcon } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { RecipeCover } from "./RecipeCover";
import { referenceUrl } from "@/core/kitchen/recipeIdeas";
import type { RecipeIdea } from "@/types/kitchen";

export function RecipeReference({ idea }: { idea?: RecipeIdea | null }) {
  const [preview, setPreview] = useState(false);
  if (!idea || !(idea.source || idea.url || idea.image)) return null;
  const href = referenceUrl(idea.url);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted-foreground">
      {idea.source && <span className="break-all">来源 · {idea.source}</span>}
      {href && (
        <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary">
          <ExternalLink className="size-4" />参考链接
        </a>
      )}
      {idea.image && (
        <>
          <button type="button" className="inline-flex items-center gap-1 font-semibold text-primary cursor-pointer" onClick={() => setPreview(true)}>
            <ImageIcon className="size-4" />查看参考图
          </button>
          <Dialog open={preview} onOpenChange={setPreview}>
            <DialogContent aria-describedby={undefined} className="w-[min(720px,calc(100vw-24px))] p-4">
              <DialogTitle>参考图</DialogTitle>
              <RecipeCover src={idea.image} className="w-full rounded-md" alt="菜谱参考图" />
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
