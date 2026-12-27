import { referenceUrl } from "@/core/kitchen/recipeIdeas";
import type { NoteDraft, QuickNote } from "@/types/notes";

export function emptyNote(): NoteDraft {
  return { text: "", images: [], tags: [], pinned: false, item: null };
}

export function parseTags(value: string) {
  return [...new Set(value.split(/[\s,，、#＃]+/).filter(Boolean))];
}

export function noteLinks(text: string) {
  const links: { start: number; label: string; url: string }[] = [];
  for (const match of text.matchAll(/https?:\/\/[^\s<>"'，。！？；、（）《》【】“”]+/gi)) {
    const label = match[0].replace(/[.,;!?]+$/, "").replace(/\)$/, s => match[0].includes("(") ? s : "");
    const url = referenceUrl(label);
    if (url) links.push({ start: match.index, label, url });
  }
  return links;
}

export type NoteFilter = "all" | "pinned" | "images" | "links" | "items";

const normalize = (value: string) => value.normalize("NFKC").toLowerCase();

export function filterNotes(notes: QuickNote[], query: string, filter: NoteFilter, tag: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return notes.filter(note => {
    if (tag && !note.tags.includes(tag)) return false;
    if (filter === "pinned" && !note.pinned) return false;
    if (filter === "images" && !note.images.length) return false;
    if (filter === "links" && !noteLinks(note.text).length) return false;
    if (filter === "items" && !note.item) return false;
    if (!words.length) return true;
    const text = normalize([note.text, ...note.tags.map(t => "#" + t), ...Object.values(note.item ?? {})].join("\n"));
    return words.every(word => text.includes(word));
  }).sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
