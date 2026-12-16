"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { GlobalSearch } from "@/components/layout/GlobalSearch";
import { ForcePasswordChange } from "@/components/auth/ForcePasswordChange";
import { useAuthStore } from "@/stores/authStore";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const hydrated = useAuthStore((s) => s.hydrated);
  const fetchPermissions = useAuthStore((s) => s.fetchPermissions);

  useEffect(() => {
    if (!hydrated) return;
    if (!token) router.replace("/login");
  }, [hydrated, token, router]);

  // Carrega as permissões efetivas (matriz da conta) uma vez por sessão.
  useEffect(() => {
    if (hydrated && token) fetchPermissions();
  }, [hydrated, token, fetchPermissions]);

  if (!hydrated) return null;
  if (!token) return null;

  // Primeiro acesso: conta com senha temporária precisa definir nova senha.
  if (user?.status === "pending") return <ForcePasswordChange />;

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar />
        <main className="flex-1 overflow-auto bg-surface p-5">{children}</main>
      </div>
      {/* Busca global (⌘K): registra o atalho e renderiza o palette. */}
      <GlobalSearch />
    </div>
  );
}
