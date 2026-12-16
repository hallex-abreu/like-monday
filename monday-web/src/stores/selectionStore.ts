import { create } from "zustand";

// Seleção de itens a nível do board (abrange todos os grupos), usada pela
// barra de ações em massa estilo monday.
interface SelectionState {
  selectedIds: number[];
  toggle: (id: number) => void;
  add: (ids: number[]) => void;
  remove: (ids: number[]) => void;
  clear: () => void;
}

export const useSelectionStore = create<SelectionState>((set) => ({
  selectedIds: [],
  toggle: (id) =>
    set((s) => ({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id],
    })),
  add: (ids) =>
    set((s) => ({ selectedIds: [...new Set([...s.selectedIds, ...ids])] })),
  remove: (ids) =>
    set((s) => ({ selectedIds: s.selectedIds.filter((x) => !ids.includes(x)) })),
  clear: () => set({ selectedIds: [] }),
}));
