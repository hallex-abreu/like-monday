"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LogOut,
  ChevronDown,
  Camera,
  Sun,
  Moon,
  Users,
  UserPlus,
  Shield,
  Search,
  UserCircle,
  Trash2,
  Lock,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { AiAssistant } from "@/components/ai/AiAssistant";
import { NotificationBell } from "./NotificationBell";

const roleLabels: Record<string, string> = {
  owner: "Dono",
  admin: "Admin",
  member: "Membro",
  viewer: "Visualizador",
  guest: "Convidado",
};

export function Topbar() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const logout = useAuthStore((s) => s.logout);
  const uploadPhoto = useAuthStore((s) => s.uploadPhoto);
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const setSearchOpen = useUIStore((s) => s.setSearchOpen);
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Detecta mac apenas para o rótulo do atalho (layout só renderiza no cliente).
  const [isMac] = useState(
    () => typeof navigator !== "undefined" && /Mac|iP(hone|ad|od)/.test(navigator.userAgent),
  );
  const fileRef = useRef<HTMLInputElement>(null);

  if (!user) return null;

  async function onPickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      await uploadPhoto(file);
    } finally {
      setUploading(false);
    }
  }

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-end gap-2 border-b border-border bg-card px-5">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onPickPhoto}
      />
      <button
        onClick={() => setSearchOpen(true)}
        className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[12px] text-ink-muted transition-colors hover:border-ink-muted/60 hover:text-ink"
        title="Busca global"
        aria-label="Abrir busca global"
      >
        <Search size={14} />
        <span className="hidden sm:inline">Buscar</span>
        <kbd className="hidden rounded border border-border bg-card px-1 py-px text-[10px] sm:inline">
          {isMac ? "⌘K" : "Ctrl+K"}
        </kbd>
      </button>
      <button
        onClick={toggleTheme}
        className="rounded-md p-2 text-ink-soft transition-colors hover:bg-surface hover:text-ink"
        title={theme === "dark" ? "Tema claro" : "Tema escuro"}
        aria-label="Alternar tema"
      >
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <AiAssistant />
      <NotificationBell />
      <div className="relative">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-surface"
        >
          <Avatar name={user.name} src={user.photo_url} size="sm" />
          <div className="hidden text-left sm:block">
            <p className="text-[13px] font-medium leading-tight text-ink">
              {user.name.split(" ")[0]}
            </p>
            <p className="text-[11px] leading-tight text-ink-muted">
              {roleLabels[user.role] ?? user.role}
            </p>
          </div>
          <ChevronDown size={14} className="text-ink-muted" />
        </button>
        {open && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
            <div className="absolute right-0 z-40 mt-1 w-56 rounded-md border border-border bg-card py-1 shadow-lg">
              <div className="flex items-center gap-3 border-b border-border px-4 py-3">
                <Avatar name={user.name} src={user.photo_url} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{user.name}</p>
                  <p className="truncate text-xs text-ink-muted">{user.email}</p>
                </div>
              </div>
              <Link
                href="/profile"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] text-ink transition-colors hover:bg-surface"
              >
                <UserCircle size={15} />
                Meu perfil
              </Link>
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-ink transition-colors hover:bg-surface disabled:opacity-60"
              >
                <Camera size={15} />
                {uploading ? "Enviando…" : "Alterar foto"}
              </button>

              <div className="my-1 border-t border-border" />
              <Link
                href="/team"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] text-ink transition-colors hover:bg-surface"
              >
                <Users size={15} />
                Equipes
              </Link>
              {isAdmin && (
                <Link
                  href="/team?invite=1"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] text-ink transition-colors hover:bg-surface"
                >
                  <UserPlus size={15} />
                  Convidar membros
                </Link>
              )}
              <Link
                href="/trash"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] text-ink transition-colors hover:bg-surface"
              >
                <Trash2 size={15} />
                Lixeira
              </Link>
              {isAdmin && (
                <Link
                  href="/permissions"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] text-ink transition-colors hover:bg-surface"
                >
                  <Lock size={15} />
                  Permissões
                </Link>
              )}
              {user.role === "owner" && (
                <Link
                  href="/account"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-[13px] text-ink transition-colors hover:bg-surface"
                >
                  <Shield size={15} />
                  Administração
                </Link>
              )}

              <div className="my-1 border-t border-border" />
              <button
                onClick={toggleTheme}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-ink transition-colors hover:bg-surface"
              >
                {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
                {theme === "dark" ? "Tema claro" : "Tema escuro"}
              </button>

              <div className="my-1 border-t border-border" />
              <button
                onClick={() => {
                  logout();
                  router.push("/login");
                }}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-danger transition-colors hover:bg-surface"
              >
                <LogOut size={15} />
                Sair
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
