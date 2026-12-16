import { create } from "zustand";
import { api } from "@/lib/api";

export interface AppNotification {
  id: number;
  user_id: number;
  actor_id: number;
  actor_name: string;
  item_id: number;
  board_id: number;
  // Menção em documento: aponta para /docs/{doc_id} (0 = notificação de board).
  doc_id: number;
  type: string;
  message: string;
  read: boolean;
  created_at: string;
}

// Tamanho de página do GET /notifications (padrão do backend: 30).
const PAGE_SIZE = 30;

interface NotificationsState {
  notifications: AppNotification[];
  unreadCount: number;
  hasMore: boolean;
  loadingMore: boolean;

  fetch: () => Promise<void>;
  loadMore: () => Promise<void>;
  fetchUnread: () => Promise<void>;
  markRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
}

export const useNotificationsStore = create<NotificationsState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  hasMore: false,
  loadingMore: false,

  // Leitura de background: se o backend estiver indisponível, mantém o estado
  // atual sem lançar (evita unhandledRejection nos callers fire-and-forget).
  // Sempre recarrega a primeira página (reseta a paginação).
  fetch: async () => {
    try {
      const list = await api.get<AppNotification[]>(
        `/notifications?limit=${PAGE_SIZE}&offset=0`,
      );
      const items = list ?? [];
      set({
        notifications: items,
        unreadCount: items.filter((n) => !n.read).length,
        // Página cheia → provavelmente existem mais registros no servidor.
        hasMore: items.length === PAGE_SIZE,
      });
    } catch (e) {
      console.warn("Falha ao buscar notificações:", e);
    }
  },

  // Próxima página: usa o total já carregado como offset e faz append.
  loadMore: async () => {
    if (get().loadingMore) return;
    set({ loadingMore: true });
    try {
      const offset = get().notifications.length;
      const list = await api.get<AppNotification[]>(
        `/notifications?limit=${PAGE_SIZE}&offset=${offset}`,
      );
      const items = list ?? [];
      set((s) => {
        // Evita duplicatas caso notificações novas tenham deslocado o offset.
        const known = new Set(s.notifications.map((n) => n.id));
        return {
          notifications: [...s.notifications, ...items.filter((n) => !known.has(n.id))],
          hasMore: items.length === PAGE_SIZE,
        };
      });
    } catch (e) {
      console.warn("Falha ao carregar mais notificações:", e);
    } finally {
      set({ loadingMore: false });
    }
  },

  // Polling a cada 30s: idem, falha silenciosa.
  fetchUnread: async () => {
    try {
      const data = await api.get<{ count: number }>("/notifications/unread-count");
      set({ unreadCount: data?.count ?? 0 });
    } catch (e) {
      console.warn("Falha ao buscar contagem de notificações:", e);
    }
  },

  markRead: async (id) => {
    await api.patch(`/notifications/${id}/read`, {});
    set((s) => ({
      notifications: s.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n,
      ),
      unreadCount: Math.max(0, s.unreadCount - 1),
    }));
  },

  markAllRead: async () => {
    await api.post("/notifications/mark-all-read", {});
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
      unreadCount: 0,
    }));
  },
}));
