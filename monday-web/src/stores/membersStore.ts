import { create } from "zustand";
import { api } from "@/lib/api";
import type { Employee, Role } from "@/lib/types";

interface MembersState {
  members: Employee[];
  loading: boolean;
  fetch: () => Promise<void>;
  add: (data: { name: string; email: string; role: Role }) => Promise<void>;
  remove: (id: number) => Promise<void>;
  updateRole: (id: number, role: Role) => Promise<void>;
}

export const useMembersStore = create<MembersState>((set, get) => ({
  members: [],
  loading: false,

  fetch: async () => {
    set({ loading: true });
    try {
      const members = await api.get<Employee[]>("/employees");
      set({ members: members ?? [] });
    } finally {
      set({ loading: false });
    }
  },

  add: async (data) => {
    const created = await api.post<Employee>("/employees", data);
    set({ members: [...get().members, created] });
  },

  remove: async (id) => {
    await api.del(`/employees/${id}`);
    set({ members: get().members.filter((m) => m.id !== id) });
  },

  // Altera o papel de um membro (PATCH /employees/:id/role). O backend devolve
  // o membro atualizado; se vier vazio, aplicamos a mudança localmente.
  updateRole: async (id, role) => {
    const updated = await api.patch<Employee>(`/employees/${id}/role`, { role });
    set({
      members: get().members.map((m) =>
        m.id === id ? (updated ?? { ...m, role }) : m,
      ),
    });
  },
}));
