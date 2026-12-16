import { create } from "zustand";
import { api } from "@/lib/api";
import type { DocFull } from "@/lib/types";

type SaveState = "idle" | "saving" | "saved";

interface DocsState {
  doc: DocFull | null;
  loading: boolean;
  saving: SaveState;

  load: (docId: number) => Promise<void>;
  reset: () => void;
  updateTitle: (title: string) => Promise<void>;
  updateContent: (content: string) => void;
}

// Debounce do autosave de conteúdo: agrupa edições rápidas em uma única gravação.
let contentTimer: ReturnType<typeof setTimeout> | null = null;
const CONTENT_DEBOUNCE_MS = 700;

export const useDocsStore = create<DocsState>((set, get) => ({
  doc: null,
  loading: false,
  saving: "idle",

  load: async (docId) => {
    set({ loading: true });
    try {
      const doc = await api.get<DocFull>(`/docs/${docId}`);
      set({ doc, saving: "idle" });
    } finally {
      set({ loading: false });
    }
  },

  reset: () => {
    if (contentTimer) {
      clearTimeout(contentTimer);
      contentTimer = null;
    }
    set({ doc: null, loading: false, saving: "idle" });
  },

  updateTitle: async (title) => {
    const doc = get().doc;
    if (!doc) return;
    set({ doc: { ...doc, title }, saving: "saving" });
    await api.patch<DocFull>(`/docs/${doc.id}`, { title });
    set({ saving: "saved" });
  },

  // Atualização otimista local + gravação com debounce (autosave).
  updateContent: (content) => {
    const doc = get().doc;
    if (!doc) return;
    set({ doc: { ...doc, content }, saving: "saving" });

    if (contentTimer) clearTimeout(contentTimer);
    contentTimer = setTimeout(async () => {
      const current = get().doc;
      if (!current) return;
      try {
        await api.patch<DocFull>(`/docs/${current.id}`, { content });
        set({ saving: "saved" });
      } catch {
        set({ saving: "idle" });
      }
    }, CONTENT_DEBOUNCE_MS);
  },
}));
