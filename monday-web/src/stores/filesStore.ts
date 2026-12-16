import { create } from "zustand";
import { api } from "@/lib/api";
import type { FileUpload } from "@/lib/types";

// Cache de metadados de arquivos por id. Usado pela coluna de arquivo para
// resolver os ids guardados no valor da célula em nome/URL exibíveis.
interface FilesState {
  byId: Record<number, FileUpload>;
  ensure: (ids: number[]) => Promise<void>;
  put: (file: FileUpload) => void;
  remove: (id: number) => void;
}

export const useFilesStore = create<FilesState>((set, get) => ({
  byId: {},

  ensure: async (ids) => {
    const missing = ids.filter((id) => !get().byId[id]);
    if (missing.length === 0) return;
    const files = await api.get<FileUpload[]>(`/files?ids=${missing.join(",")}`);
    if (!files?.length) return;
    set((s) => {
      const byId = { ...s.byId };
      for (const f of files) byId[f.id] = f;
      return { byId };
    });
  },

  put: (file) => set((s) => ({ byId: { ...s.byId, [file.id]: file } })),

  remove: (id) =>
    set((s) => {
      const byId = { ...s.byId };
      delete byId[id];
      return { byId };
    }),
}));
