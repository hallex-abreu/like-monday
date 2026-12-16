import { create } from "zustand";
import { api } from "@/lib/api";
import type { PanelFull, Widget } from "@/lib/types";

type SaveState = "idle" | "saving" | "saved";

interface PanelsState {
  panel: PanelFull | null;
  loading: boolean;
  saving: SaveState;

  load: (panelId: number) => Promise<void>;
  reset: () => void;
  updateName: (name: string) => Promise<void>;
  updateConfig: (widgets: Widget[]) => void;
}

// Debounce do autosave da config de widgets.
let configTimer: ReturnType<typeof setTimeout> | null = null;
const CONFIG_DEBOUNCE_MS = 600;

export const usePanelsStore = create<PanelsState>((set, get) => ({
  panel: null,
  loading: false,
  saving: "idle",

  load: async (panelId) => {
    set({ loading: true });
    try {
      const panel = await api.get<PanelFull>(`/panels/${panelId}`);
      set({ panel, saving: "idle" });
    } finally {
      set({ loading: false });
    }
  },

  reset: () => {
    if (configTimer) {
      clearTimeout(configTimer);
      configTimer = null;
    }
    set({ panel: null, loading: false, saving: "idle" });
  },

  updateName: async (name) => {
    const panel = get().panel;
    if (!panel) return;
    set({ panel: { ...panel, name }, saving: "saving" });
    await api.patch<PanelFull>(`/panels/${panel.id}`, { name });
    set({ saving: "saved" });
  },

  // Atualização otimista local + gravação com debounce (autosave).
  updateConfig: (widgets) => {
    const panel = get().panel;
    if (!panel) return;
    const config = JSON.stringify(widgets);
    set({ panel: { ...panel, config }, saving: "saving" });

    if (configTimer) clearTimeout(configTimer);
    configTimer = setTimeout(async () => {
      const current = get().panel;
      if (!current) return;
      try {
        await api.patch<PanelFull>(`/panels/${current.id}`, { config });
        set({ saving: "saved" });
      } catch {
        set({ saving: "idle" });
      }
    }, CONFIG_DEBOUNCE_MS);
  },
}));
