import { create } from "zustand";
import { api } from "@/lib/api";
import { useUIStore } from "@/stores/uiStore";
import type {
  BoardFull,
  BoardView,
  BoardViewType,
  Group,
  Column,
  Item,
  ColumnType,
  CellValue,
  Automation,
  AutomationActionType,
  AutomationTriggerType,
  AutomationTriggerConfig,
  AutomationActionConfig,
  FormSettings,
} from "@/lib/types";

interface BoardState {
  board: BoardFull | null;
  loading: boolean;
  loadError: string | null;
  openItemId: number | null; // item aberto no painel lateral
  automations: Automation[];
  // Células com escrita em andamento ("salvando…"), chave `${itemId}:${columnId}`.
  pendingCells: Record<string, boolean>;

  load: (boardId: number) => Promise<void>;
  setBoard: (b: BoardFull) => void;
  reset: () => void;
  openItem: (id: number | null) => void;

  addItem: (groupId: number, name: string, parentId?: number) => Promise<Item | undefined>;
  moveItem: (itemId: number, groupId: number, position: number) => Promise<void>;
  updateItemName: (itemId: number, name: string) => Promise<void>;
  updateItemValue: (
    itemId: number,
    columnId: number,
    value: CellValue,
  ) => Promise<void>;
  deleteItem: (itemId: number) => Promise<void>;

  addGroup: (title: string, color?: string) => Promise<Group | undefined>;
  updateGroup: (groupId: number, title?: string, color?: string) => Promise<void>;
  setGroupCollapsed: (groupId: number, collapsed: boolean) => Promise<void>;
  reorderGroup: (groupId: number, newPosition: number) => Promise<void>;
  deleteGroup: (groupId: number) => Promise<void>;
  addColumn: (
    title: string,
    type: ColumnType,
    settings?: Record<string, unknown>,
  ) => Promise<void>;
  renameColumn: (columnId: number, title: string) => Promise<void>;
  updateColumnSettings: (
    columnId: number,
    settings: Record<string, unknown>,
  ) => Promise<void>;
  pressButton: (columnId: number, itemId: number) => Promise<void>;
  reorderColumn: (columnId: number, newPosition: number) => Promise<void>;
  deleteColumn: (columnId: number) => Promise<void>;
  duplicateItem: (itemId: number) => Promise<void>;

  // Views
  addView: (type: BoardViewType) => Promise<BoardView | undefined>;
  renameView: (viewId: number, name: string) => Promise<void>;
  deleteView: (viewId: number) => Promise<void>;
  updateViewSettings: (
    viewId: number,
    partial: Partial<FormSettings>,
  ) => Promise<void>;
  setFormPassword: (viewId: number, password: string | null) => Promise<void>;

  // Automations
  loadAutomations: () => Promise<void>;
  addAutomation: (data: {
    name?: string;
    trigger_type: AutomationTriggerType;
    trigger_config?: AutomationTriggerConfig;
    action_type: AutomationActionType;
    action_config?: AutomationActionConfig;
  }) => Promise<void>;
  updateAutomation: (
    id: number,
    data: { enabled?: boolean; name?: string },
  ) => Promise<void>;
  deleteAutomation: (id: number) => Promise<void>;
}

// notifica falhas de escrita sem acoplar o store à árvore React.
function toastError(message: string) {
  useUIStore.getState().toast(message, "error");
}

export const useBoardStore = create<BoardState>((set, get) => ({
  board: null,
  loading: false,
  loadError: null,
  openItemId: null,
  automations: [],
  pendingCells: {},

  load: async (boardId) => {
    set({ loading: true, loadError: null });
    try {
      const board = await api.get<BoardFull>(`/boards/${boardId}`);
      set({ board });
    } catch (err) {
      // Board não existe mais (excluído, etc.) ou erro de carregamento — limpa
      // o store. O BoardPage exibe "Não tem boards" no fallback; não redireciona.
      set({
        board: null,
        openItemId: null,
        automations: [],
        loadError: err instanceof Error ? err.message : "Erro ao carregar board",
      });
    } finally {
      set({ loading: false });
    }
  },

  setBoard: (b) => set({ board: b, loadError: null }),

  reset: () =>
    set({ board: null, openItemId: null, automations: [], loadError: null }),

  openItem: (id) => set({ openItemId: id }),

  addItem: async (groupId, name, parentId = 0) => {
    const board = get().board;
    if (!board) return;
    const item = await api.post<Item>(`/boards/${board.id}/items`, {
      group_id: groupId,
      name,
      parent_id: parentId,
    });
    set({ board: { ...board, items: [...board.items, item] } });
    return item;
  },

  moveItem: async (itemId, groupId, position) => {
    const board = get().board;
    if (!board) return;
    const prevItems = board.items;
    // otimista com rollback
    set({
      board: {
        ...board,
        items: board.items.map((i) =>
          i.id === itemId ? { ...i, group_id: groupId, position } : i,
        ),
      },
    });
    try {
      await api.patch<Item>(`/boards/${board.id}/items/${itemId}/move`, {
        group_id: groupId,
        position,
      });
    } catch (err) {
      const current = get().board;
      if (current) set({ board: { ...current, items: prevItems } });
      toastError("Não foi possível mover o item.");
      throw err;
    }
  },

  updateItemName: async (itemId, name) => {
    const board = get().board;
    if (!board) return;
    const prevItems = board.items;
    // otimista com rollback
    set({
      board: {
        ...board,
        items: board.items.map((i) => (i.id === itemId ? { ...i, name } : i)),
      },
    });
    try {
      await api.patch<Item>(`/boards/${board.id}/items/${itemId}`, { name });
    } catch (err) {
      const current = get().board;
      if (current) set({ board: { ...current, items: prevItems } });
      toastError("Não foi possível renomear o item.");
      throw err;
    }
  },

  updateItemValue: async (itemId, columnId, value) => {
    const board = get().board;
    if (!board) return;
    const key = String(columnId);
    const cellKey = `${itemId}:${columnId}`;
    const prevItems = board.items;
    // otimista com rollback + microstatus "salvando…" por célula
    set({
      board: {
        ...board,
        items: board.items.map((i) =>
          i.id === itemId ? { ...i, values: { ...i.values, [key]: value } } : i,
        ),
      },
      pendingCells: { ...get().pendingCells, [cellKey]: true },
    });
    try {
      // O backend pode aplicar automações e mudar o item (ex.: mover de grupo).
      const updated = await api.patch<Item>(
        `/boards/${board.id}/items/${itemId}`,
        { values: { [key]: value } },
      );
      const current = get().board;
      if (current && updated) {
        set({
          board: {
            ...current,
            items: current.items.map((i) => (i.id === itemId ? updated : i)),
          },
        });
      }
    } catch (err) {
      const current = get().board;
      if (current) set({ board: { ...current, items: prevItems } });
      toastError("Não foi possível salvar o valor.");
      throw err;
    } finally {
      const rest = { ...get().pendingCells };
      delete rest[cellKey];
      set({ pendingCells: rest });
    }
  },

  deleteItem: async (itemId) => {
    const board = get().board;
    if (!board) return;
    const prevItems = board.items;
    set({
      board: { ...board, items: board.items.filter((i) => i.id !== itemId) },
    });
    try {
      await api.del(`/boards/${board.id}/items/${itemId}`);
    } catch (err) {
      const current = get().board;
      if (current) set({ board: { ...current, items: prevItems } });
      toastError("Não foi possível excluir o item.");
      throw err;
    }
  },

  addGroup: async (title, color) => {
    const board = get().board;
    if (!board) return;
    const group = await api.post<Group>(`/boards/${board.id}/groups`, { title, color });
    set({ board: { ...board, groups: [...board.groups, group] } });
    return group;
  },

  updateGroup: async (groupId, title, color) => {
    const board = get().board;
    if (!board) return;
    const body: Record<string, string> = {};
    if (title !== undefined) body.title = title;
    if (color !== undefined) body.color = color;
    const updatedGroup = await api.patch<Group>(
      `/boards/${board.id}/groups/${groupId}`,
      body
    );
    set({
      board: {
        ...board,
        groups: board.groups.map((g) => (g.id === groupId ? updatedGroup : g)),
      },
    });
  },

  setGroupCollapsed: async (groupId, collapsed) => {
    const board = get().board;
    if (!board) return;
    const prevGroups = board.groups;
    // otimista com rollback
    set({
      board: {
        ...board,
        groups: board.groups.map((g) =>
          g.id === groupId ? { ...g, collapsed } : g,
        ),
      },
    });
    try {
      await api.patch(`/boards/${board.id}/groups/${groupId}`, { collapsed });
    } catch (err) {
      const current = get().board;
      if (current) set({ board: { ...current, groups: prevGroups } });
      toastError("Não foi possível salvar o estado do grupo.");
      throw err;
    }
  },

  reorderGroup: async (groupId, newPosition) => {
    const board = get().board;
    if (!board) return;
    const prevGroups = board.groups;
    const groups = [...board.groups];
    const idx = groups.findIndex((g) => g.id === groupId);
    if (idx === -1) return;
    const [group] = groups.splice(idx, 1);
    groups.splice(newPosition, 0, group);
    const reordered = groups.map((g, i) => ({ ...g, position: i }));
    set({ board: { ...board, groups: reordered } });
    try {
      await api.patch(`/boards/${board.id}/groups/${groupId}`, {
        position: newPosition,
      });
    } catch (err) {
      const current = get().board;
      if (current) set({ board: { ...current, groups: prevGroups } });
      toastError("Não foi possível reordenar o grupo.");
      throw err;
    }
  },

  deleteGroup: async (groupId) => {
    const board = get().board;
    if (!board) return;
    set({
      board: {
        ...board,
        groups: board.groups.filter((g) => g.id !== groupId),
        items: board.items.filter((i) => i.group_id !== groupId),
      },
    });
    await api.del(`/boards/${board.id}/groups/${groupId}`);
  },

  addColumn: async (title, type, settings) => {
    const board = get().board;
    if (!board) return;
    const column = await api.post<Column>(`/boards/${board.id}/columns`, {
      title,
      type,
      ...(settings ? { settings } : {}),
    });
    set({ board: { ...board, columns: [...board.columns, column] } });
  },

  renameColumn: async (columnId, title) => {
    const board = get().board;
    if (!board) return;
    set({
      board: {
        ...board,
        columns: board.columns.map((c) =>
          c.id === columnId ? { ...c, title } : c,
        ),
      },
    });
    await api.patch(`/boards/${board.id}/columns/${columnId}`, { title });
  },

  updateColumnSettings: async (columnId, settings) => {
    const board = get().board;
    if (!board) return;
    set({
      board: {
        ...board,
        columns: board.columns.map((c) =>
          c.id === columnId ? { ...c, settings } : c,
        ),
      },
    });
    await api.patch(`/boards/${board.id}/columns/${columnId}`, { settings });
  },

  // Dispara a ação configurada numa coluna button e aplica o item retornado.
  pressButton: async (columnId, itemId) => {
    const board = get().board;
    if (!board) return;
    const updated = await api.post<Item>(
      `/boards/${board.id}/columns/${columnId}/press`,
      { item_id: itemId },
    );
    const current = get().board;
    if (!current || !updated) return;
    set({
      board: {
        ...current,
        items: current.items.map((i) => (i.id === updated.id ? updated : i)),
      },
    });
  },

  reorderColumn: async (columnId, newPosition) => {
    const board = get().board;
    if (!board) return;
    const prevColumns = board.columns;
    const cols = [...board.columns];
    const idx = cols.findIndex((c) => c.id === columnId);
    if (idx === -1) return;
    const [col] = cols.splice(idx, 1);
    cols.splice(newPosition, 0, col);
    const reordered = cols.map((c, i) => ({ ...c, position: i }));
    set({ board: { ...board, columns: reordered } });
    try {
      await api.patch(`/boards/${board.id}/columns/${columnId}`, { position: newPosition });
    } catch (err) {
      const current = get().board;
      if (current) set({ board: { ...current, columns: prevColumns } });
      toastError("Não foi possível reordenar a coluna.");
      throw err;
    }
  },

  deleteColumn: async (columnId) => {
    const board = get().board;
    if (!board) return;
    const prevColumns = board.columns;
    set({ board: { ...board, columns: board.columns.filter((c) => c.id !== columnId) } });
    try {
      await api.del(`/boards/${board.id}/columns/${columnId}`);
    } catch (err) {
      const current = get().board;
      if (current) set({ board: { ...current, columns: prevColumns } });
      toastError("Não foi possível excluir a coluna.");
      throw err;
    }
  },

  duplicateItem: async (itemId) => {
    const board = get().board;
    if (!board) return;
    const item = await api.post<Item>(`/boards/${board.id}/items/${itemId}/duplicate`, {});
    if (item) set({ board: { ...board, items: [...board.items, item] } });
  },

  addView: async (type) => {
    const board = get().board;
    if (!board) return;
    const view = await api.post<BoardView>(`/boards/${board.id}/views`, { type });
    set({ board: { ...board, views: [...board.views, view] } });
    return view;
  },

  renameView: async (viewId, name) => {
    const board = get().board;
    if (!board) return;
    set({
      board: {
        ...board,
        views: board.views.map((v) => (v.id === viewId ? { ...v, name } : v)),
      },
    });
    await api.patch(`/boards/${board.id}/views/${viewId}`, { name });
  },

  deleteView: async (viewId) => {
    const board = get().board;
    if (!board) return;
    set({ board: { ...board, views: board.views.filter((v) => v.id !== viewId) } });
    await api.del(`/boards/${board.id}/views/${viewId}`);
  },

  updateViewSettings: async (viewId, partial) => {
    const board = get().board;
    if (!board) return;
    const view = board.views.find((v) => v.id === viewId);
    if (!view) return;
    const settings = { ...(view.settings as FormSettings), ...partial };
    const updated = await api.patch<BoardView>(
      `/boards/${board.id}/views/${viewId}`,
      { settings },
    );
    const current = get().board;
    if (current && updated) {
      set({
        board: {
          ...current,
          views: current.views.map((v) => (v.id === viewId ? updated : v)),
        },
      });
    }
  },

  setFormPassword: async (viewId, password) => {
    const board = get().board;
    if (!board) return;
    // Backend faz o hash; texto puro só trafega neste PATCH autenticado. "" remove a senha.
    const updated = await api.patch<BoardView>(
      `/boards/${board.id}/views/${viewId}`,
      { password: password ?? "" },
    );
    const current = get().board;
    if (current && updated) {
      set({
        board: {
          ...current,
          views: current.views.map((v) => (v.id === viewId ? updated : v)),
        },
      });
    }
  },

  loadAutomations: async () => {
    const board = get().board;
    if (!board) return;
    const automations = await api.get<Automation[]>(
      `/boards/${board.id}/automations`,
    );
    set({ automations: automations ?? [] });
  },

  addAutomation: async (data) => {
    const board = get().board;
    if (!board) return;
    const created = await api.post<Automation>(
      `/boards/${board.id}/automations`,
      data,
    );
    set({ automations: [...get().automations, created] });
  },

  updateAutomation: async (id, data) => {
    const board = get().board;
    if (!board) return;
    const prev = get().automations;
    // Otimista com rollback: reverte a lista se a API falhar.
    set({
      automations: prev.map((a) => (a.id === id ? { ...a, ...data } : a)),
    });
    try {
      const updated = await api.patch<Automation>(
        `/boards/${board.id}/automations/${id}`,
        data,
      );
      set({
        automations: get().automations.map((a) => (a.id === id ? updated : a)),
      });
    } catch (err) {
      set({ automations: prev });
      throw err;
    }
  },

  deleteAutomation: async (id) => {
    const board = get().board;
    if (!board) return;
    const prev = get().automations;
    set({ automations: prev.filter((a) => a.id !== id) });
    try {
      await api.del(`/boards/${board.id}/automations/${id}`);
    } catch (err) {
      set({ automations: prev });
      throw err;
    }
  },
}));
