"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check } from "lucide-react";
import { Toggle } from "@/components/ui/Toggle";
import {
  useNotificationsStore,
  type AppNotification,
} from "@/stores/notificationsStore";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { cn } from "@/lib/cn";

export function NotificationBell() {
  const {
    notifications,
    unreadCount,
    hasMore,
    loadingMore,
    fetch,
    loadMore,
    markRead,
    markAllRead,
    fetchUnread,
  } = useNotificationsStore();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setNotifyEmail = useAuthStore((s) => s.setNotifyEmail);
  const toast = useUIStore((s) => s.toast);
  const [open, setOpen] = useState(false);
  const [savingPref, setSavingPref] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Backend cria usuários com notify_email=true; sessões antigas podem não ter o campo.
  const notifyEmail = user?.notify_email ?? true;

  useEffect(() => {
    fetchUnread();
    const interval = setInterval(fetchUnread, 30_000);
    return () => clearInterval(interval);
  }, [fetchUnread]);

  useEffect(() => {
    if (open) fetch();
  }, [open, fetch]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Marca como lida e, quando a notificação aponta para um item ou doc, navega até ele.
  function onNotificationClick(n: AppNotification) {
    if (!n.read) markRead(n.id);
    if (n.doc_id > 0) {
      setOpen(false);
      router.push(`/docs/${n.doc_id}`);
      return;
    }
    if (n.board_id > 0) {
      setOpen(false);
      const href =
        n.item_id > 0
          ? `/boards/${n.board_id}?item=${n.item_id}`
          : `/boards/${n.board_id}`;
      router.push(href);
    }
  }

  async function onToggleEmail(value: boolean) {
    setSavingPref(true);
    try {
      await setNotifyEmail(value);
      toast(
        value
          ? "Notificações por e-mail ativadas."
          : "Notificações por e-mail desativadas.",
      );
    } catch {
      toast("Não foi possível salvar a preferência.", "error");
    } finally {
      setSavingPref(false);
    }
  }

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface hover:text-ink"
        aria-label="Notificações"
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-0.5 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-80 rounded-xl border border-border bg-card shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="text-[13px] font-semibold text-ink">Notificações</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 text-[11px] text-primary hover:underline"
              >
                <Check size={11} /> Marcar tudo como lido
              </button>
            )}
          </div>

          <div className="max-h-[360px] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="flex items-center justify-center py-10 text-[13px] text-ink-muted">
                Nenhuma notificação
              </div>
            ) : (
              <>
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onNotificationClick(n)}
                    className={cn(
                      "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface",
                      !n.read && "bg-primary/5",
                    )}
                  >
                    {!n.read && (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                    )}
                    {n.read && <span className="mt-1.5 h-2 w-2 shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-[13px] text-ink">{n.message}</p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {new Date(n.created_at).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </button>
                ))}
                {/* Última página veio cheia → provavelmente há mais no servidor. */}
                {hasMore && (
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="w-full border-t border-border py-2.5 text-center text-[12px] text-primary transition-colors hover:bg-surface disabled:opacity-60"
                  >
                    {loadingMore ? "Carregando…" : "Carregar mais"}
                  </button>
                )}
              </>
            )}
          </div>

          {/* Preferência: receber as notificações também por e-mail. */}
          <div className="flex items-center justify-between border-t border-border px-4 py-3">
            <span className="text-[12px] text-ink-soft">Receber por e-mail</span>
            <Toggle
              checked={notifyEmail}
              onChange={onToggleEmail}
              disabled={savingPref}
              aria-label="Receber notificações por e-mail"
            />
          </div>
        </div>
      )}
    </div>
  );
}
