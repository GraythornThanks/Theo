import { create } from "zustand";
import { apiRepository, resolveServerOrigin } from "@/adapters/apiRepository";
import { storage } from "@/adapters/storage";
import { uid } from "@/lib/dates";
import type { NoteDraft, QuickNote } from "@/types/notes";

interface NoteStore {
  scope: string;
  notes: QuickNote[];
  supported: boolean;
  hydrate: (user: string, notes?: QuickNote[]) => void;
  loadCached: (user: string) => Promise<void>;
  resetStore: () => void;
  save: (draft: NoteDraft, original?: QuickNote) => void;
  remove: (note: QuickNote) => void;
}

const scopeFor = (user: string) => JSON.stringify([resolveServerOrigin(), user]);

export const useNoteStore = create<NoteStore>((set, get) => {
  function update(notes: QuickNote[]) {
    set({ notes });
    void storage.setNotes(get().scope, notes);
  }
  return {
    scope: "", notes: [], supported: false,
    hydrate(user, notes) {
      const scope = scopeFor(user);
      // An older server omits notes and would reject then discard queued writes.
      if (!Array.isArray(notes)) {
        set({ scope, notes: [], supported: false });
        return;
      }
      set({ scope, notes, supported: true });
      void storage.setNotes(scope, notes);
    },
    async loadCached(user) {
      const scope = scopeFor(user);
      const cache = await storage.getNotes();
      set({ scope, supported: cache?.scope === scope, notes: cache?.scope === scope ? cache.notes : [] });
    },
    resetStore: () => set({ notes: [], scope: "", supported: false }),
    save(draft, original) {
      const now = new Date().toISOString();
      const note = {
        ...draft, id: original?.id ?? uid(), version: uid(),
        createdAt: original?.createdAt ?? now, updatedAt: now,
      };
      update([note, ...get().notes.filter(entry => entry.id !== note.id)]);
      void apiRepository.saveNote(note, original);
    },
    remove(note) {
      update(get().notes.filter(entry => entry.id !== note.id));
      void apiRepository.deleteNote(note);
    },
  };
});
