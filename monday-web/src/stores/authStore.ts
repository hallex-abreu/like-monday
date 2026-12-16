import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api, setToken } from "@/lib/api";
import type { AuthUser, LoginResponse } from "@/lib/types";

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  hydrated: boolean;
  // Permissões efetivas do usuário (matriz da conta aplicada pelo backend).
  // null = ainda não carregadas (gates usam o default por papel).
  permissions: Record<string, boolean> | null;
  fetchPermissions: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    account_name: string;
  }) => Promise<void>;
  logout: () => void;
  isAdmin: () => boolean;
  uploadPhoto: (file: File) => Promise<void>;
  updateProfile: (name: string) => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  setNotifyEmail: (value: boolean) => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      hydrated: false,
      permissions: null,

      fetchPermissions: async () => {
        try {
          const perms = await api.get<Record<string, boolean>>("/me/permissions");
          if (perms) set({ permissions: perms });
        } catch {
          // Sem matriz (ex.: backend antigo): gates caem no default por papel.
        }
      },

      login: async (email, password) => {
        const data = await api.post<LoginResponse>("/auth/login", {
          email,
          password,
        });
        setToken(data.token);
        set({ token: data.token, user: data.user });
      },

      loginWithGoogle: async (credential) => {
        const data = await api.post<LoginResponse>("/auth/google", {
          credential,
        });
        setToken(data.token);
        set({ token: data.token, user: data.user });
      },

      register: async (payload) => {
        const data = await api.post<LoginResponse>("/auth/register", payload);
        setToken(data.token);
        set({ token: data.token, user: data.user });
      },

      logout: () => {
        setToken(null);
        set({ token: null, user: null, permissions: null });
      },

      isAdmin: () => {
        const role = get().user?.role;
        return role === "owner" || role === "admin";
      },

      uploadPhoto: async (file) => {
        const user = await api.upload<AuthUser>("/me/photo", file);
        set({ user });
      },

      updateProfile: async (name) => {
        const updated = await api.patch<AuthUser>("/me", { name });
        const current = get().user;
        // O PATCH devolve o AuthUserResponse (sem notify_email); preserva o resto.
        if (updated) set({ user: current ? { ...current, ...updated } : updated });
      },

      changePassword: async (newPassword) => {
        const user = await api.post<AuthUser>("/me/password", {
          new_password: newPassword,
        });
        if (user) set({ user });
      },

      // Preferência "receber notificações por e-mail". O PATCH não devolve o
      // usuário, então atualizamos a cópia local após o sucesso.
      setNotifyEmail: async (value) => {
        await api.patch("/me/preferences", { notify_email: value });
        const user = get().user;
        if (user) set({ user: { ...user, notify_email: value } });
      },
    }),
    {
      name: "monday.auth",
      partialize: (s) => ({ user: s.user, token: s.token }),
      onRehydrateStorage: () => (state) => {
        // Mantém o cliente HTTP sincronizado com o token persistido.
        if (state?.token) setToken(state.token);
        state && (state.hydrated = true);
      },
    },
  ),
);
