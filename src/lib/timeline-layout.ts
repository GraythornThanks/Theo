import type { Task } from "@/types/domain";
import { diffDays, effectiveEndDate, spanDays } from "@/lib/dates";

export interface PlacedTimelineBar {
  task: Task;
  row: number;
  startCol: number; // inclusive 0..totalDays-1
  endCol: number;   // inclusive 0..totalDays-1
  colSpan: number;
  totalSpan: number; // true multi-day duration of task
  clippedLeft: boolean;
  clippedRight: boolean;
}

export interface PackedLane {
  bars: PlacedTimelineBar[];
  rowCount: number;
}

/**
 * Greedy non-overlapping horizontal interval packing for a single swimlane.
 * Ensures concurrent multi-day tasks stack cleanly into sub-rows without overlap.
 */
export function packTimelineLane(
  tasks: Task[],
  rangeStart: string,
  rangeEnd: string
): PackedLane {
  const totalDays = Math.max(1, diffDays(rangeEnd, rangeStart) + 1);

  const visible = tasks
    .filter((t) => {
      const end = effectiveEndDate(t);
      return Boolean(t.date && end && end >= rangeStart && t.date <= rangeEnd);
    })
    .sort((a, b) => {
      const byStart = (a.date ?? "").localeCompare(b.date ?? "");
      if (byStart !== 0) return byStart;
      const bySpan = spanDays(b) - spanDays(a);
      if (bySpan !== 0) return bySpan;
      if (b.pri !== a.pri) return b.pri - a.pri;
      return a.order - b.order;
    });

  // Tracks the last occupied endCol (inclusive) for each sub-row
  const rowEnds: number[] = [];
  const bars: PlacedTimelineBar[] = [];

  for (const task of visible) {
    const rawStart = task.date!;
    const rawEnd = effectiveEndDate(task)!;
    const startCol = Math.max(0, diffDays(rawStart, rangeStart));
    const endCol = Math.min(totalDays - 1, diffDays(rawEnd, rangeStart));

    let row = rowEnds.findIndex((lastEnd) => lastEnd < startCol);
    if (row === -1) {
      row = rowEnds.length;
      rowEnds.push(endCol);
    } else {
      rowEnds[row] = endCol;
    }

    bars.push({
      task,
      row,
      startCol,
      endCol,
      colSpan: endCol - startCol + 1,
      totalSpan: spanDays(task),
      clippedLeft: rawStart < rangeStart,
      clippedRight: rawEnd > rangeEnd,
    });
  }

  return {
    bars,
    rowCount: Math.max(1, rowEnds.length),
  };
}
