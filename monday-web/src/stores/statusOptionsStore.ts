import { create } from "zustand";
import { api } from "@/lib/api";
import type { StatusOption } from "@/lib/types";

interface StatusOptionsState {
  // Mapa de columnId → opções
  options: Record<number, StatusOption[]>;

  fetch: (boardId: number, columnId: number) => Promise<void>;
  create: (boardId: number, columnId: number, label: string, color?: string) => Promise<void>;
  update: (boardId: number, columnId: number, optionId: number, data: Partial<Pick<StatusOption, "label" | "color" | "position" | "disabled">>) => Promise<void>;
  remove: (boardId: number, columnId: number, optionId: number) => Promise<void>;
  // Retorna opções ativas para uma coluna (ou presets se ainda não carregado)
  getOptions: (columnId: number) => StatusOption[];
}

export const useStatusOptionsStore = create<StatusOptionsState>((set, get) => ({
  options: {},

  fetch: async (boardId, columnId) => {
    try {
      const list = await api.get<StatusOption[]>(
        `/boards/${boardId}/columns/${columnId}/status-options`,
      );
      // Só atualiza se a chamada retornou algo válido. Se a chamada
      // falhou (rede/auth/erro do servidor) e NÃO retornamos uma lista
      // — manter o estado local em vez de sobrescrever com [].
      if (list !== null && list !== undefined) {
        set((s) => ({ options: { ...s.options, [columnId]: list } }));
      }
    } catch {
      // Falha de rede/5xx: mantém o cache local intacto.
    }
  },

  create: async (boardId, columnId, label, color) => {
    const opt = await api.post<StatusOption>(
      `/boards/${boardId}/columns/${columnId}/status-options`,
      { label, color },
    );
    if (opt) {
      set((s) => ({
        options: {
          ...s.options,
          [columnId]: [...(s.options[columnId] ?? []), opt],
        },
      }));
    }
  },

  update: async (boardId, columnId, optionId, data) => {
    const updated = await api.patch<StatusOption>(
      `/boards/${boardId}/columns/${columnId}/status-options/${optionId}`,
      data,
    );
    if (updated) {
      set((s) => ({
        options: {
          ...s.options,
          [columnId]: (s.options[columnId] ?? []).map((o) =>
            o.id === optionId ? updated : o,
          ),
        },
      }));
    }
  },

  remove: async (boardId, columnId, optionId) => {
    await api.del(`/boards/${boardId}/columns/${columnId}/status-options/${optionId}`);
    set((s) => ({
      options: {
        ...s.options,
        [columnId]: (s.options[columnId] ?? []).filter((o) => o.id !== optionId),
      },
    }));
  },

  getOptions: (columnId) => {
    return get().options[columnId] ?? [];
  },
}));
