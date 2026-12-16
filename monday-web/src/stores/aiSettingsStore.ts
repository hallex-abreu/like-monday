import { create } from "zustand";
import { api } from "@/lib/api";
import type { AISettings, LLMProvider } from "@/lib/types";

interface SavePayload {
  provider: LLMProvider;
  api_key?: string;
  model?: string;
}

interface AISettingsState {
  settings: AISettings | null;
  loading: boolean;
  saving: boolean;
  fetch: () => Promise<void>;
  save: (data: SavePayload) => Promise<void>;
}

export const useAISettingsStore = create<AISettingsState>((set) => ({
  settings: null,
  loading: false,
  saving: false,

  fetch: async () => {
    set({ loading: true });
    try {
      const settings = await api.get<AISettings>("/integrations/llm");
      set({ settings });
    } finally {
      set({ loading: false });
    }
  },

  save: async (data) => {
    set({ saving: true });
    try {
      const settings = await api.put<AISettings>("/integrations/llm", data);
      set({ settings });
    } finally {
      set({ saving: false });
    }
  },
}));
