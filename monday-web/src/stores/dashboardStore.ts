import { create } from "zustand";
import { api } from "@/lib/api";
import type { DashboardStats } from "@/lib/types";

interface DashboardState {
  stats: DashboardStats | null;
  loading: boolean;
  fetch: () => Promise<void>;
}

export const useDashboardStore = create<DashboardState>((set) => ({
  stats: null,
  loading: false,
  fetch: async () => {
    set({ loading: true });
    try {
      const stats = await api.get<DashboardStats>("/dashboard");
      set({ stats });
    } catch (e) {
      // Backend indisponível: não derruba a app (caller é fire-and-forget).
      console.warn("Falha ao buscar dashboard:", e);
    } finally {
      set({ loading: false });
    }
  },
}));
