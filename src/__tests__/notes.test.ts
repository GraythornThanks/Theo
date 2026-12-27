import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRepository } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";
import { buildFullBackupJson, parseBackupPayload } from "@/core/kitchen/exporter";
import { emptyNote, filterNotes, noteLinks, parseTags } from "@/core/notes";
import { useNoteStore } from "@/stores/noteStore";
import type { QuickNote } from "@/types/notes";

const note: QuickNote = {
  ...emptyNote(), id: "one", text: "蒸 2 小时\nhttps://example.org/recipe。", tags: ["想法", "烹饪"],
  createdAt: "2026-12-01T08:00:00Z", updatedAt: "2026-12-01T08:00:00Z", version: "v1",
};

afterEach(async () => {
  vi.unstubAllGlobals();
  useNoteStore.getState().resetStore();
  await apiRepository.clearSyncQueue();
  storage.resetMemoryStorageForTests();
});

describe("private quick notes", () => {
  it("only links HTTP(S) URLs and keeps punctuation out of links", () => {
    const text = "javascript:alert(1) file:///a https://user:pass@example.org （https://example.org/a?x=3），http://example.org/b.";
    const links = noteLinks(text);
    expect(links.map(link => link.url)).toEqual(["https://example.org/a?x=3", "http://example.org/b"]);
    for (const link of links) expect(text.slice(link.start, link.start + link.label.length)).toBe(link.label);
  });

  it("matches the original, tags and item fields, with pins first and exact tag filtering", () => {
    expect(parseTags("厨房，灵感 #厨房、＃菜谱")).toEqual(["厨房", "灵感", "菜谱"]);
    const item = { ...note, id: "two", text: "", tags: ["家中"], pinned: true,
      item: { name: "USB 线", location: "客厅", purchased: "2026-12-02", price: "12.50" } };
    const notes = [note, item];
    expect(filterNotes(notes, "", "all", "")).toEqual([item, note]);
    expect(filterNotes(notes, "烹饪 ２小", "all", "")).toEqual([]);
    expect(filterNotes(notes, "烹饪 ２ EXAMPLE", "links", "")).toEqual([note]);
    expect(filterNotes(notes, "usb 客厅 12.50", "items", "家中")).toEqual([item]);
    expect(filterNotes(notes, "", "items", "家")).toEqual([]);
    expect(filterNotes(notes, "", "images", "")).toEqual([]);
  });

  it("round trips through JSON without requiring notes in older exports", () => {
    const backup = { recipes: [], tags: [], pantryStaples: [], friendTaboos: [] };
    expect(parseBackupPayload(buildFullBackupJson({ ...backup, notes: [note] })).notes).toEqual([note]);
    expect(parseBackupPayload(buildFullBackupJson(backup)).notes).toBeUndefined();
    expect(parseBackupPayload(JSON.stringify({ app: "theo", version: 2, notes: [note] })).ok).toBe(true);
    expect(parseBackupPayload(JSON.stringify({ app: "theo", version: 2, notes: {} })).ok).toBe(false);
  });

  it("keeps the local draft and snapshots scoped by user and server", async () => {
    const store = useNoteStore.getState();
    store.hydrate("owner", [note]);
    const scope = useNoteStore.getState().scope;
    await storage.setNoteDraft(scope, note);
    await store.loadCached("different");
    expect(useNoteStore.getState().notes).toEqual([]);
    storage.setServerOrigin("https://example.org");
    await store.loadCached("owner");
    expect(useNoteStore.getState().notes).toEqual([]);
    expect(await storage.getNoteDraft(useNoteStore.getState().scope)).toBeNull();
    storage.setServerOrigin("");
    await store.loadCached("owner");
    expect(useNoteStore.getState().notes).toEqual([note]);
    expect(await storage.getNoteDraft(scope)).toEqual(note);
  });

  it("preserves version preconditions across offline creation, edit and delete", async () => {
    storage.setAuthToken("local-test");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const edited = { ...note, version: "v2", pinned: true };
    await apiRepository.saveNote(note);
    await apiRepository.flushQueue();
    await apiRepository.saveNote(edited, note);
    await apiRepository.flushQueue();
    await apiRepository.deleteNote(edited);
    await apiRepository.flushQueue();
    expect(apiRepository.getSyncState().pendingCount).toBe(3);
    const calls: unknown[] = [];
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      calls.push([init.method, body.ifCurrent?.version, body.version]);
      return Response.json({ ok: true });
    });
    await apiRepository.flushQueue();
    expect(calls).toEqual([["PUT", undefined, "v1"], ["PUT", "v1", "v2"], ["DELETE", "v2", undefined]]);
    expect(apiRepository.getSyncState().pendingCount).toBe(0);
  });
});
