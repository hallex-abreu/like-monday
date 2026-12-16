import { create } from "zustand";

export type SortDir = "asc" | "desc";
export type SortColumn = number | "name";

// Estado de visualização do board (cliente): busca, ordenação, colunas ocultas,
// filtros por coluna e agrupamento. Tudo aplicado sobre os dados já carregados.
interface BoardViewState {
  search: string;
  sortColumn: SortColumn | null;
  sortDir: SortDir;
  hiddenColumnIds: number[];
  filters: Record<number, string[]>; // columnId -> tokens selecionados
  groupByColumnId: number | null;

  setSearch: (s: string) => void;
  setSort: (col: SortColumn | null, dir?: SortDir) => void;
  toggleHidden: (id: number) => void;
  toggleFilter: (columnId: number, token: string) => void;
  clearColumnFilter: (columnId: number) => void;
  clearFilters: () => void;
  setGroupBy: (id: number | null) => void;
  reset: () => void;
}

const initial = {
  search: "",
  sortColumn: null as SortColumn | null,
  sortDir: "asc" as SortDir,
  hiddenColumnIds: [] as number[],
  filters: {} as Record<number, string[]>,
  groupByColumnId: null as number | null,
};

export const useBoardViewStore = create<BoardViewState>((set) => ({
  ...initial,

  setSearch: (search) => set({ search }),

  setSort: (sortColumn, sortDir) =>
    set((s) => ({ sortColumn, sortDir: sortDir ?? s.sortDir })),

  toggleHidden: (id) =>
    set((s) => ({
      hiddenColumnIds: s.hiddenColumnIds.includes(id)
        ? s.hiddenColumnIds.filter((x) => x !== id)
        : [...s.hiddenColumnIds, id],
    })),

  toggleFilter: (columnId, token) =>
    set((s) => {
      const cur = s.filters[columnId] ?? [];
      const next = cur.includes(token)
        ? cur.filter((t) => t !== token)
        : [...cur, token];
      const filters = { ...s.filters };
      if (next.length) filters[columnId] = next;
      else delete filters[columnId];
      return { filters };
    }),

  clearColumnFilter: (columnId) =>
    set((s) => {
      const filters = { ...s.filters };
      delete filters[columnId];
      return { filters };
    }),

  clearFilters: () => set({ filters: {} }),

  setGroupBy: (groupByColumnId) => set({ groupByColumnId }),

  reset: () => set({ ...initial }),
}));
