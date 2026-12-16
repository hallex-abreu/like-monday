import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface Toast {
  id: number;
  message: string;
  variant: "success" | "error";
}

export type Theme = "light" | "dark";

interface UIState {
  sidebarOpen: boolean;
  toasts: Toast[];
  theme: Theme;
  searchOpen: boolean; // busca global (⌘K)
  toggleSidebar: () => void;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  setSearchOpen: (open: boolean) => void;
  toast: (message: string, variant?: Toast["variant"]) => void;
  dismissToast: (id: number) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      sidebarOpen: true,
      toasts: [],
      theme: "dark",
      searchOpen: false,

      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

      setSearchOpen: (open) => set({ searchOpen: open }),

      toggleTheme: () =>
        set({ theme: get().theme === "dark" ? "light" : "dark" }),

      setTheme: (theme) => set({ theme }),

      toast: (message, variant = "success") =>
        set((s) => {
          const id = Date.now() + Math.random();
          setTimeout(() => {
            // remove automaticamente após 4s
            useUIStore.getState().dismissToast(id);
          }, 4000);
          return { toasts: [...s.toasts, { id, message, variant }] };
        }),

      dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    }),
    {
      name: "monday.ui",
      partialize: (s) => ({ theme: s.theme }),
    },
  ),
);
