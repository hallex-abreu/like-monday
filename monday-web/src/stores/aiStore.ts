import { create } from "zustand";
import { api } from "@/lib/api";

interface AIState {
  generating: boolean;
  // generate envia um prompt e devolve o texto gerado pelo provedor da conta.
  generate: (prompt: string) => Promise<string>;
  // generateFromFile envia um arquivo anexado (por id) + prompt à IA.
  generateFromFile: (prompt: string, fileId: number) => Promise<string>;
}

export const useAIStore = create<AIState>((set) => ({
  generating: false,

  generate: async (prompt) => {
    set({ generating: true });
    try {
      const res = await api.post<{ text: string }>("/ai/generate", { prompt });
      return res.text;
    } finally {
      set({ generating: false });
    }
  },

  generateFromFile: async (prompt, fileId) => {
    set({ generating: true });
    try {
      const res = await api.post<{ text: string }>("/ai/generate-from-file", {
        prompt,
        file_id: fileId,
      });
      return res.text;
    } finally {
      set({ generating: false });
    }
  },
}));
