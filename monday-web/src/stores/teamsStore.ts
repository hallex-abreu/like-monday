import { create } from "zustand";
import { api } from "@/lib/api";
import type { Team } from "@/lib/types";

interface TeamsState {
  teams: Team[];
  loading: boolean;
  fetch: () => Promise<void>;
  create: (name: string) => Promise<void>;
  rename: (id: number, name: string) => Promise<void>;
  remove: (id: number) => Promise<void>;
  addMember: (teamId: number, userId: number) => Promise<void>;
  removeMember: (teamId: number, userId: number) => Promise<void>;
}

export const useTeamsStore = create<TeamsState>((set, get) => ({
  teams: [],
  loading: false,

  fetch: async () => {
    set({ loading: true });
    try {
      const teams = await api.get<Team[]>("/teams");
      set({ teams: teams ?? [] });
    } finally {
      set({ loading: false });
    }
  },

  create: async (name) => {
    const created = await api.post<Team>("/teams", { name });
    set({ teams: [...get().teams, { ...created, member_ids: created.member_ids ?? [] }] });
  },

  rename: async (id, name) => {
    await api.patch(`/teams/${id}`, { name });
    set({
      teams: get().teams.map((t) => (t.id === id ? { ...t, name } : t)),
    });
  },

  remove: async (id) => {
    await api.del(`/teams/${id}`);
    set({ teams: get().teams.filter((t) => t.id !== id) });
  },

  addMember: async (teamId, userId) => {
    await api.post(`/teams/${teamId}/members`, { user_id: userId });
    set({
      teams: get().teams.map((t) =>
        t.id === teamId && !t.member_ids.includes(userId)
          ? { ...t, member_ids: [...t.member_ids, userId] }
          : t,
      ),
    });
  },

  removeMember: async (teamId, userId) => {
    await api.del(`/teams/${teamId}/members/${userId}`);
    set({
      teams: get().teams.map((t) =>
        t.id === teamId
          ? { ...t, member_ids: t.member_ids.filter((id) => id !== userId) }
          : t,
      ),
    });
  },
}));
