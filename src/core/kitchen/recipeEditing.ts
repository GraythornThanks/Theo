let seq = 0;
export const makeUid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${++seq}`;

export interface BatchDraft {
  uid: string;
  name: string;
  showPresets: boolean;
  items: Array<{ uid: string; text: string }>;
}

// Steps should use the cook's wording, not the shopping dictionary's aliases.
export function ingredientName(text: string): string {
  const line = text.trim();
  return line.match(/^[^\s:：\d，,（(]+/)?.[0] ?? line;
}

export function ingredientNames(batch: BatchDraft): string {
  return batch.items.map((item) => ingredientName(item.text)).filter(Boolean).join("、");
}

/** Insert before the indicated row, or append on the bowl itself. Commit only on drop. */
export function moveIngredient(
  batches: BatchDraft[], itemId: string, targetId: string, beforeId?: string,
): BatchDraft[] {
  const source = batches.find((b) => b.items.some((item) => item.uid === itemId));
  const target = batches.find((b) => b.uid === targetId);
  if (!source || !target || beforeId === itemId) return batches;
  const moved = source.items.find((item) => item.uid === itemId);
  if (!moved?.text.trim()) return batches;

  const remaining = source.items.filter((item) => item.uid !== itemId);
  const items = source === target ? remaining : [...target.items];
  const index = beforeId ? items.findIndex((item) => item.uid === beforeId) : items.length;
  if (index < 0) return batches;
  // Reuse the destination's blank input, including when dropping on the lower half.
  const blank = items[index]?.text.trim() === "" ? index
    : items[index - 1]?.text.trim() === "" ? index - 1 : -1;
  if (blank >= 0) items.splice(blank, 1, moved);
  else items.splice(index, 0, moved);

  return batches.map((batch) => {
    if (batch === target) return { ...batch, items };
    if (batch !== source) return batch;
    return { ...batch, items: remaining.length ? remaining : [{ uid: makeUid("item"), text: "" }] };
  });
}
