"use client";

// Botão "Membros" do header do quadro (estilo monday): mostra os avatares de
// quem tem acesso e abre um popover com a lista completa. Como a permissão é
// por conta (não por quadro), lista os usuários ativos da conta.

import { useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { useMembersStore } from "@/stores/membersStore";

const roleLabels: Record<string, string> = {
  owner: "Dono",
  admin: "Admin",
  member: "Membro",
  viewer: "Visualizador",
  guest: "Convidado",
};

export function BoardMembersButton() {
  const members = useMembersStore((s) => s.members);
  const fetchMembers = useMembersStore((s) => s.fetch);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (members.length === 0) fetchMembers();
  }, [members.length, fetchMembers]);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const active = members.filter((m) => m.status === "active");
  const shown = active.slice(0, 3);
  const extra = active.length - shown.length;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
        title="Membros do quadro"
      >
        <Users size={15} />
        Membros
        {shown.length > 0 && (
          <span className="ml-0.5 flex -space-x-1.5">
            {shown.map((m) => (
              <Avatar
                key={m.id}
                name={m.name}
                src={m.photo_url}
                size="sm"
                className="ring-2 ring-card"
              />
            ))}
          </span>
        )}
        {extra > 0 && (
          <span className="text-[11px] text-ink-muted">+{extra}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-72 rounded-lg border border-border bg-card py-1 shadow-xl">
          <p className="border-b border-border px-4 py-2.5 text-[13px] font-semibold text-ink">
            Membros com acesso
          </p>
          <div className="max-h-72 overflow-y-auto py-1">
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-2.5 px-4 py-2">
                <Avatar name={m.name} src={m.photo_url} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-ink">{m.name}</p>
                  <p className="truncate text-[11px] text-ink-muted">{m.email}</p>
                </div>
                <Badge>{roleLabels[m.role] ?? m.role}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
