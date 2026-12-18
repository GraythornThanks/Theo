import { useEffect, useRef, type ButtonHTMLAttributes } from "react";

/** A held pointer can still send a regular click when released. Consume that click only. */
export function useLongPress({
  id, onClick, onHold, onDoubleClick,
}: {
  id: string;
  onClick: () => void;
  onHold: () => void;
  onDoubleClick?: () => void;
}): ButtonHTMLAttributes<HTMLButtonElement> {
  const press = useRef<{ id: number; x: number; y: number; timer: number } | null>(null);
  const touch = useRef(false);
  const held = useRef(false);
  const cancel = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => cancel, [id]);

  return {
    onPointerDown(e) {
      cancel();
      held.current = false;
      touch.current = e.pointerType === "touch";
      if (!e.isPrimary || e.button !== 0 || (!touch.current && onDoubleClick)) return;
      const button = e.currentTarget;
      press.current = {
        id: e.pointerId, x: e.clientX, y: e.clientY,
        timer: window.setTimeout(() => {
          press.current = null;
          held.current = true;
          if (touch.current) {
            // Prevent the synthetic tap from activating a control under the finger in the new dialog.
            const finish = (event: TouchEvent) => {
              if (event.cancelable) event.preventDefault();
              button.removeEventListener("touchend", finish);
              button.removeEventListener("touchcancel", finish);
            };
            button.addEventListener("touchend", finish, { passive: false });
            button.addEventListener("touchcancel", finish);
          }
          onHold();
        }, 500),
      };
    },
    onPointerMove(e) {
      const p = press.current;
      if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(e) {
      if (touch.current) e.preventDefault();
    },
    onClick(e) {
      if (!held.current || e.detail === 0) onClick();
      held.current = false;
    },
    onDoubleClick() {
      if (!touch.current) onDoubleClick?.();
    },
  };
}
