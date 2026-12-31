import { useSyncExternalStore } from "react";
import { apiRepository } from "@/adapters/apiRepository";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePlannerStore } from "@/stores/plannerStore";
import { PRI_LABELS, type Task } from "@/types/planner";
import { useAuthStore } from "@/stores/authStore";

function taskSummary(task: Partial<Task>, keys: Partial<Task>) {
  const parts = [
    "title" in keys && task.title,
    "notes" in keys && (task.notes || "无备注"),
    "date" in keys && (task.date || "无日期"),
    "endDate" in keys && (task.endDate ? "至 " + task.endDate : "无结束日期"),
    "time" in keys && (task.time || "全天"),
    "pri" in keys && PRI_LABELS[task.pri ?? 0],
    "done" in keys && (task.done ? "已完成" : "未完成"),
    "tags" in keys && (task.tags?.join("、") || "无标签"),
    "items" in keys && (task.items?.map(item => (item.done ? "✓ " : "○ ") + item.text).join("、") || "无子任务"),
  ];
  return parts.filter(Boolean).join(" · ");
}

export function SyncConflictDialog() {
  const conflict = useSyncExternalStore(apiRepository.subscribeSyncState, apiRepository.getEditConflict);
  if (!conflict) return null;

  const restoreTask = conflict.restoreTaskId ? usePlannerStore.getState().taskOf(conflict.restoreTaskId) ?? undefined : undefined;
  const local = conflict.localTask;
  const resolve = async (keepLocal: boolean) => {
    await apiRepository.resolveEditConflict(keepLocal, restoreTask);
    await useAuthStore.getState().refreshSnapshot("已同步所选版本");
  };

  return (
    <Dialog open>
      <DialogContent className="[&>button]:hidden">
        <DialogHeader>
          <DialogTitle>请选择要保留的版本</DialogTitle>
          <DialogDescription className="break-words leading-relaxed">
            其他设备已{conflict.current ? "修改" : "删除"}「{restoreTask?.title ?? conflict.label}」。本机修改仍在待同步队列中。
            采用云端会放弃这条本机修改，保留本机会{conflict.deleting ? "删除云端记录" : conflict.current ? "覆盖云端内容" : "恢复这条记录"}。
          </DialogDescription>
        </DialogHeader>
        {local && conflict.current && taskSummary(local, local) && (
          <div className="max-h-44 overflow-auto rounded-md bg-muted p-3 text-sm space-y-2 [overflow-wrap:anywhere]">
            <p><strong>本机</strong>　{taskSummary(local, local)}</p>
            <p><strong>云端</strong>　{taskSummary(conflict.current, local)}</p>
          </div>
        )}
        {conflict.day && (
          <div className="rounded-md bg-muted p-3 text-sm">
            <p className="mb-2 font-semibold">{conflict.day} 打卡记录</p>
            <div className="flex gap-6 tabular-nums">
              <span>本机 {conflict.localCount} 次</span>
              <span>云端 {conflict.remoteCount} 次</span>
            </div>
          </div>
        )}
        {conflict.key.startsWith("note:") && typeof conflict.current?.text === "string" && conflict.current.text && (
          <div className="max-h-40 overflow-auto rounded-[6px] bg-muted p-3 text-sm">
            <p className="mb-1 font-semibold">云端正文</p>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{conflict.current.text}</p>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => void resolve(false)}>采用云端</Button>
          <Button disabled={!!conflict.restoreTaskId && !restoreTask} onClick={() => void resolve(true)}>保留本机</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
