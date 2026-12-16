import { create } from "zustand";
import { api } from "@/lib/api";
import type { KeyResult, Objective, OkrFolder, OkrOverview } from "@/lib/types";

// Recalcula o progresso agregado do objetivo (média dos KRs) no cliente,
// espelhando a regra do backend, para a UI responder sem novo fetch.
function withProgress(obj: Objective): Objective {
  const krs = obj.key_results ?? [];
  const progress =
    krs.length === 0
      ? 0
      : Math.floor(krs.reduce((sum, k) => sum + k.progress, 0) / krs.length);
  return { ...obj, progress };
}

interface OkrsState {
  folders: OkrFolder[];
  objectives: Objective[];
  loaded: boolean;
  fetch: () => Promise<void>;

  createFolder: (name: string) => Promise<void>;
  renameFolder: (id: number, name: string) => Promise<void>;
  removeFolder: (id: number) => Promise<void>;

  createObjective: (data: {
    folder_id: number;
    name: string;
    description?: string;
    owner_id?: number;
    quarter?: string;
  }) => Promise<Objective | null>;
  updateObjective: (
    id: number,
    data: Partial<Pick<Objective, "folder_id" | "name" | "description" | "owner_id" | "quarter">>,
  ) => Promise<void>;
  removeObjective: (id: number) => Promise<void>;

  addKeyResult: (objectiveId: number, title: string) => Promise<void>;
  updateKeyResult: (
    objectiveId: number,
    krId: number,
    data: { title?: string; progress?: number },
  ) => Promise<void>;
  removeKeyResult: (objectiveId: number, krId: number) => Promise<void>;
}

export const useOkrsStore = create<OkrsState>((set, get) => ({
  folders: [],
  objectives: [],
  loaded: false,

  fetch: async () => {
    const data = await api.get<OkrOverview>("/okrs");
    set({
      folders: data?.folders ?? [],
      objectives: (data?.objectives ?? []).map((o) => ({
        ...o,
        key_results: o.key_results ?? [],
      })),
      loaded: true,
    });
  },

  createFolder: async (name) => {
    const folder = await api.post<OkrFolder>("/okrs/folders", { name });
    set({ folders: [...get().folders, folder] });
  },

  renameFolder: async (id, name) => {
    await api.patch(`/okrs/folders/${id}`, { name });
    set({
      folders: get().folders.map((f) => (f.id === id ? { ...f, name } : f)),
    });
  },

  removeFolder: async (id) => {
    await api.del(`/okrs/folders/${id}`);
    set({
      folders: get().folders.filter((f) => f.id !== id),
      // Objetivos da pasta vão para "sem pasta" (regra do backend).
      objectives: get().objectives.map((o) =>
        o.folder_id === id ? { ...o, folder_id: 0 } : o,
      ),
    });
  },

  createObjective: async (data) => {
    const obj = await api.post<Objective>("/okrs/objectives", data);
    if (!obj) return null;
    const normalized = withProgress({ ...obj, key_results: obj.key_results ?? [] });
    set({ objectives: [...get().objectives, normalized] });
    return normalized;
  },

  updateObjective: async (id, data) => {
    const updated = await api.patch<Objective>(`/okrs/objectives/${id}`, data);
    set({
      objectives: get().objectives.map((o) =>
        o.id === id
          ? withProgress({
              ...o,
              ...(updated ?? data),
              key_results: updated?.key_results ?? o.key_results,
            })
          : o,
      ),
    });
  },

  removeObjective: async (id) => {
    await api.del(`/okrs/objectives/${id}`);
    set({ objectives: get().objectives.filter((o) => o.id !== id) });
  },

  addKeyResult: async (objectiveId, title) => {
    const kr = await api.post<KeyResult>(
      `/okrs/objectives/${objectiveId}/key-results`,
      { title },
    );
    set({
      objectives: get().objectives.map((o) =>
        o.id === objectiveId
          ? withProgress({ ...o, key_results: [...o.key_results, kr] })
          : o,
      ),
    });
  },

  updateKeyResult: async (objectiveId, krId, data) => {
    await api.patch(`/okrs/objectives/${objectiveId}/key-results/${krId}`, data);
    set({
      objectives: get().objectives.map((o) =>
        o.id === objectiveId
          ? withProgress({
              ...o,
              key_results: o.key_results.map((k) =>
                k.id === krId ? { ...k, ...data } : k,
              ),
            })
          : o,
      ),
    });
  },

  removeKeyResult: async (objectiveId, krId) => {
    await api.del(`/okrs/objectives/${objectiveId}/key-results/${krId}`);
    set({
      objectives: get().objectives.map((o) =>
        o.id === objectiveId
          ? withProgress({
              ...o,
              key_results: o.key_results.filter((k) => k.id !== krId),
            })
          : o,
      ),
    });
  },
}));
