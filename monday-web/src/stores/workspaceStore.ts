import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api } from "@/lib/api";
import type { Workspace, Board, Doc, Panel } from "@/lib/types";

interface WorkspaceState {
  workspaces: Workspace[];
  loading: boolean;
  activeWorkspaceId: number | null;
  setActiveWorkspace: (id: number) => void;
  fetch: () => Promise<void>;
  createWorkspace: (name: string) => Promise<Workspace>;
  renameWorkspace: (id: number, name: string) => Promise<void>;
  deleteWorkspace: (id: number) => Promise<void>;
  createBoard: (workspaceId: number, name: string) => Promise<Board>;
  renameBoard: (boardId: number, name: string) => Promise<void>;
  deleteBoard: (boardId: number) => Promise<void>;
  moveBoard: (boardId: number, targetWorkspaceId: number) => Promise<void>;
  duplicateBoard: (boardId: number) => Promise<Board>;
  createDoc: (workspaceId: number, title: string) => Promise<Doc>;
  renameDoc: (docId: number, title: string) => Promise<void>;
  deleteDoc: (docId: number) => Promise<void>;
  createPanel: (workspaceId: number, name: string) => Promise<Panel>;
  renamePanel: (panelId: number, name: string) => Promise<void>;
  deletePanel: (panelId: number) => Promise<void>;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
  workspaces: [],
  loading: false,
  activeWorkspaceId: null,

  setActiveWorkspace: (id) => set({ activeWorkspaceId: id }),

  fetch: async () => {
    set({ loading: true });
    try {
      const workspaces = (await api.get<Workspace[]>("/workspaces")) ?? [];
      // Mantém o workspace ativo se ainda existir; senão cai no primeiro.
      const current = get().activeWorkspaceId;
      const stillExists = workspaces.some((w) => w.id === current);
      set({
        workspaces,
        activeWorkspaceId: stillExists ? current : (workspaces[0]?.id ?? null),
      });
    } finally {
      set({ loading: false });
    }
  },

  createWorkspace: async (name) => {
    const ws = await api.post<Workspace>("/workspaces", { name });
    // Faz um fetch completo para popular `boards` (o POST /workspaces
    // não retorna boards aninhados). Sem isso, o switcher não consegue
    // abrir o primeiro board do workspace recém-criado.
    try {
      const list = await api.get<Workspace[]>("/workspaces");
      if (list) {
        set({
          workspaces: list,
          activeWorkspaceId: ws.id,
        });
        return list.find((w) => w.id === ws.id) ?? ws;
      }
    } catch {
      // cai no fallback abaixo
    }
    set({
      workspaces: [...get().workspaces, { ...ws, boards: [] }],
      activeWorkspaceId: ws.id,
    });
    return ws;
  },

  renameWorkspace: async (id, name) => {
    await api.patch(`/workspaces/${id}`, { name });
    set({
      workspaces: get().workspaces.map((w) =>
        w.id === id ? { ...w, name } : w,
      ),
    });
  },

  deleteWorkspace: async (id) => {
    await api.del(`/workspaces/${id}`);
    const remaining = get().workspaces.filter((w) => w.id !== id);
    set({
      workspaces: remaining,
      activeWorkspaceId:
        get().activeWorkspaceId === id
          ? (remaining[0]?.id ?? null)
          : get().activeWorkspaceId,
    });
  },

  createBoard: async (workspaceId, name) => {
    const board = await api.post<Board>("/boards", {
      workspace_id: workspaceId,
      name,
    });
    set({
      workspaces: get().workspaces.map((w) =>
        w.id === workspaceId
          ? { ...w, boards: [...(w.boards ?? []), board] }
          : w,
      ),
    });
    return board;
  },

  renameBoard: async (boardId, name) => {
    await api.patch(`/boards/${boardId}/rename`, { name });
    set({
      workspaces: get().workspaces.map((w) => ({
        ...w,
        boards: w.boards?.map((b) =>
          b.id === boardId ? { ...b, name } : b,
        ),
      })),
    });
  },

  deleteBoard: async (boardId) => {
    await api.del(`/boards/${boardId}`);
    set({
      workspaces: get().workspaces.map((w) => ({
        ...w,
        boards: w.boards?.filter((b) => b.id !== boardId),
      })),
    });
  },

  moveBoard: async (boardId, targetWorkspaceId) => {
    await api.patch(`/boards/${boardId}`, { workspace_id: targetWorkspaceId });
    // Atualização otimista: tira do workspace origem e coloca no destino.
    const all = get().workspaces;
    let moved: Board | undefined;
    const cleaned = all.map((w) => {
      const boards = (w.boards ?? []).filter((b) => {
        if (b.id === boardId) {
          moved = { ...b };
          return false;
        }
        return true;
      });
      return { ...w, boards };
    });
    const next = cleaned.map((w) =>
      w.id === targetWorkspaceId
        ? { ...w, boards: [...(w.boards ?? []), moved!] }
        : w,
    );
    set({ workspaces: next });
  },

  duplicateBoard: async (boardId) => {
    const board = await api.post<Board>(`/boards/${boardId}/duplicate`, {});
    // Adiciona no workspace do board origem (mesma pasta).
    set({
      workspaces: get().workspaces.map((w) =>
        w.id === board.workspace_id
          ? { ...w, boards: [...(w.boards ?? []), board] }
          : w,
      ),
    });
    return board;
  },

  createDoc: async (workspaceId, title) => {
    const doc = await api.post<Doc>("/docs", {
      workspace_id: workspaceId,
      title,
    });
    set({
      workspaces: get().workspaces.map((w) =>
        w.id === workspaceId
          ? { ...w, docs: [...(w.docs ?? []), doc] }
          : w,
      ),
    });
    return doc;
  },

  renameDoc: async (docId, title) => {
    await api.patch(`/docs/${docId}`, { title });
    set({
      workspaces: get().workspaces.map((w) => ({
        ...w,
        docs: w.docs?.map((d) => (d.id === docId ? { ...d, title } : d)),
      })),
    });
  },

  deleteDoc: async (docId) => {
    await api.del(`/docs/${docId}`);
    set({
      workspaces: get().workspaces.map((w) => ({
        ...w,
        docs: w.docs?.filter((d) => d.id !== docId),
      })),
    });
  },

  createPanel: async (workspaceId, name) => {
    const panel = await api.post<Panel>("/panels", {
      workspace_id: workspaceId,
      name,
    });
    set({
      workspaces: get().workspaces.map((w) =>
        w.id === workspaceId
          ? { ...w, panels: [...(w.panels ?? []), panel] }
          : w,
      ),
    });
    return panel;
  },

  renamePanel: async (panelId, name) => {
    await api.patch(`/panels/${panelId}`, { name });
    set({
      workspaces: get().workspaces.map((w) => ({
        ...w,
        panels: w.panels?.map((p) => (p.id === panelId ? { ...p, name } : p)),
      })),
    });
  },

  deletePanel: async (panelId) => {
    await api.del(`/panels/${panelId}`);
    set({
      workspaces: get().workspaces.map((w) => ({
        ...w,
        panels: w.panels?.filter((p) => p.id !== panelId),
      })),
    });
  },
    }),
    {
      name: "monday.workspace",
      partialize: (s) => ({ activeWorkspaceId: s.activeWorkspaceId }),
    },
  ),
);
