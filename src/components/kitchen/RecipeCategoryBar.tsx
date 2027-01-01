import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RecipeCategoryBar({ children, label = "按分类筛选" }: {
  children: ReactNode;
  label?: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const [overflow, setOverflow] = useState(false);
  const [canGoLeft, setCanGoLeft] = useState(false);
  const [canGoRight, setCanGoRight] = useState(false);

  useEffect(() => {
    const row = bar.current!;
    const scroller = viewport.current!;
    const content = tags.current!;
    function updateEdges() {
      setCanGoLeft(scroller.scrollLeft > 0.5);
      setCanGoRight(scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 0.5);
    }

    // Measure against the full row so the arrows don't cause their own overflow.
    const resize = new ResizeObserver(() => {
      setOverflow(content.offsetWidth > row.clientWidth);
      updateEdges();
    });
    resize.observe(row);
    resize.observe(scroller);
    resize.observe(content);

    function onWheel(event: WheelEvent) {
      // Preserve native horizontal gestures, browser zoom and page scrolling at either edge.
      if (event.deltaX || !event.deltaY || event.shiftKey || event.ctrlKey || event.metaKey || !event.cancelable) return;
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? scroller.clientWidth : 1;
      const before = scroller.scrollLeft;
      scroller.scrollLeft += event.deltaY * unit;
      if (scroller.scrollLeft !== before) event.preventDefault();
    }

    scroller.addEventListener("scroll", updateEdges);
    row.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      resize.disconnect();
      scroller.removeEventListener("scroll", updateEdges);
      row.removeEventListener("wheel", onWheel);
    };
  }, []);

  function arrow(left: boolean) {
    const Icon = left ? ChevronLeft : ChevronRight;
    return (
      <Button type="button" variant="ghost" size="icon-sm"
        className="size-8 shrink-0 pointer-coarse:hidden"
        aria-label={left ? "向左滚动分类" : "向右滚动分类"}
        disabled={left ? !canGoLeft : !canGoRight}
        onClick={() => {
          const el = viewport.current!;
          el.scrollBy({
            left: el.clientWidth * (left ? -0.8 : 0.8),
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
          });
        }}>
        <Icon className="size-4" aria-hidden="true" />
      </Button>
    );
  }

  const endDrag = () => { drag.current = null; };
  return (
    <div ref={bar} className="category-bar flex min-w-0 items-center gap-1.5">
      {overflow && arrow(true)}
      <div
        ref={viewport}
        role="group"
        aria-label={label}
        className="min-w-0 flex-1 overflow-x-auto no-scrollbar select-none"
        onPointerDown={(event) => {
          if (overflow && event.pointerType === "mouse" && event.button === 0) {
            drag.current = { x: event.clientX, left: event.currentTarget.scrollLeft };
          }
        }}
        onPointerMove={(event) => {
          if (!drag.current || event.pointerType !== "mouse") return;
          if (!(event.buttons & 1)) return endDrag();
          const el = event.currentTarget;
          const dx = event.clientX - drag.current.x;
          if (!el.hasPointerCapture(event.pointerId)) {
            if (Math.abs(dx) < 5) return;
            // Capture on the scroller only after a drag, so release won't click a tag.
            el.setPointerCapture(event.pointerId);
          }
          el.scrollLeft = drag.current.left - dx;
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
      >
        <div ref={tags} className="flex w-max items-center gap-1.5 whitespace-nowrap py-1">
          {children}
        </div>
      </div>
      {overflow && arrow(false)}
    </div>
  );
}
