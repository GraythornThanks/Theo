import { useEffect, useState } from "react";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { emptyNote } from "@/core/notes";
import { uid } from "@/lib/dates";
import { toast } from "@/stores/toastStore";
import { NoteComposer } from "./NoteComposer";

interface ShareData {
  text: string;
  images: string[];
  error?: string;
}

const NoteShare = registerPlugin<{
  addListener(event: "share", receive: (data: ShareData) => void): Promise<PluginListenerHandle>;
}>("NoteShare");

// Mounted only inside the authenticated workspace. Capacitor retains initial
// shares until the listener is ready, including when the user needs to log in.
export function ShareCapture() {
  const navigate = useNavigate();
  const [queue, setQueue] = useState<(ShareData & { id: string })[]>([]);
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("NoteShare")) return;
    let active = true;
    const listener = Promise.resolve().then(() => active ? NoteShare.addListener("share", data => {
      if (!active) return;
      if (!data.text?.trim() && !data.images?.length) {
        toast(data.error || "没有可保存的分享内容", "error");
        return;
      }
      const share = { ...data, id: uid() };
      setQueue(previous => [...previous, share]);
    }) : undefined);
    return () => {
      active = false;
      void listener.then(handle => handle?.remove());
    };
  }, []);

  const current = queue[0];
  if (!current) return null;
  const next = () => setQueue(previous => previous.slice(1));
  return (
    <Dialog open onOpenChange={open => { if (!open) next(); }}>
      <DialogContent className="w-[min(560px,calc(100vw-24px))] p-4 sm:p-5" onPointerDownOutside={e => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>保存到随手记</DialogTitle>
          <DialogDescription>{current.error || "可以先编辑分享内容，确认后保存。"}</DialogDescription>
        </DialogHeader>
        <NoteComposer key={current.id} initial={{ ...emptyNote(), text: current.text, images: current.images }}
          onCancel={next} onSaved={() => {
            next();
            toast({ message: "已保存到随手记", tone: "success", undoLabel: "查看", onUndo: () => navigate("/notes") });
          }} />
      </DialogContent>
    </Dialog>
  );
}
