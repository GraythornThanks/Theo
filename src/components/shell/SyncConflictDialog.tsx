import { useSyncExternalStore } from "react";
import { apiRepository } from "@/adapters/apiRepository";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuthStore } from "@/stores/authStore";

export function SyncConflictDialog() {
  const conflict = useSyncExternalStore(apiRepository.subscribeSyncState, apiRepository.getEditConflict);
  if (!conflict) return null;

  const resolve = async (keepLocal: boolean) => {
    await apiRepository.resolveEditConflict(keepLocal);
    await useAuthStore.getState().refreshSnapshot("已同步所选版本");
  };

  return (
    <Dialog open>
      <DialogContent className="[&>button]:hidden">
        <DialogHeader>
          <DialogTitle>请选择要保留的版本</DialogTitle>
          <DialogDescription className="break-words leading-relaxed">
            其他设备已{conflict.current ? "修改" : "删除"}「{conflict.label}」。本机修改仍在待同步队列中。
            采用云端会放弃这条本机修改，保留本机会{conflict.deleting ? "删除云端记录" : conflict.current ? "覆盖云端内容" : "恢复这条记录"}。
          </DialogDescription>
        </DialogHeader>
        {conflict.key.startsWith("note:") && typeof conflict.current?.text === "string" && conflict.current.text && (
          <div className="max-h-40 overflow-auto rounded-[6px] bg-muted p-3 text-sm">
            <p className="mb-1 font-semibold">云端正文</p>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{conflict.current.text}</p>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => void resolve(false)}>采用云端</Button>
          <Button onClick={() => void resolve(true)}>保留本机</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
