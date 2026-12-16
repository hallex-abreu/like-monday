"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  ChevronDown,
  ChevronUp,
  Plus,
  Grid2x2,
  Check,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { workspaceColor } from "@/lib/workspaceColor";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { CreateWorkspaceModal } from "@/components/workspaces/CreateWorkspaceModal";

// Avatar quadrado colorido com a inicial do workspace (estilo monday).
function WsAvatar({
  id,
  name,
  size = 26,
}: {
  id: number;
  name: string;
  size?: number;
}) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-md font-semibold text-white"
      style={{
        backgroundColor: workspaceColor(id),
        width: size,
        height: size,
        fontSize: size * 0.45,
      }}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

// Seletor de workspace: botão com o workspace ativo + dropdown com busca,
// lista de workspaces, "Adicionar área de trabalho" e "Pesquisar todos".
export function WorkspaceSwitcher() {
  const router = useRouter();
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const active =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  // Fecha no clique externo / Esc (só enquanto aberto).
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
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

  function toggle() {
    setQuery("");
    setOpen((v) => !v);
  }

  if (!active) return null;

  const filtered = workspaces.filter((w) =>
    w.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={toggle}
        className={cn(
          "flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors",
          open ? "border-primary bg-surface" : "border-border hover:bg-surface",
        )}
      >
        <WsAvatar id={active.id} name={active.name} />
        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">
          {active.name}
        </span>
        {open ? (
          <ChevronUp size={16} className="shrink-0 text-ink-muted" />
        ) : (
          <ChevronDown size={16} className="shrink-0 text-ink-muted" />
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-[284px] overflow-hidden rounded-xl border border-border bg-card shadow-xl">
          <div className="p-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 focus-within:border-primary">
              <Search size={16} className="shrink-0 text-ink-muted" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Procurar uma área de trabalho"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-muted"
              />
            </div>
          </div>

          <div className="max-h-[280px] overflow-auto px-1.5 pb-1.5">
            <div className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Áreas de trabalho recentes
            </div>
            {filtered.length === 0 ? (
              <div className="px-2 py-4 text-center text-[13px] text-ink-muted">
                Nenhuma área encontrada
              </div>
            ) : (
              filtered.map((w) => {
                const selected = w.id === active.id;
                return (
                  <button
                    key={w.id}
                    onClick={() => {
                      setOpen(false);
                      setActiveWorkspace(w.id);
                      const firstBoard = (w.boards ?? [])
                        .slice()
                        .sort((a, b) => a.id - b.id)[0];
                      if (firstBoard) {
                        router.push(`/boards/${firstBoard.id}`);
                      } else {
                        router.push("/workspaces");
                      }
                    }}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors",
                      selected ? "bg-primary-soft" : "hover:bg-surface",
                    )}
                  >
                    <WsAvatar id={w.id} name={w.name} />
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate text-[13.5px]",
                        selected
                          ? "font-semibold text-primary"
                          : "text-ink",
                      )}
                    >
                      {w.name}
                    </span>
                    {selected && (
                      <Check size={15} className="shrink-0 text-primary" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-border p-1.5">
            <button
              onClick={() => {
                setOpen(false);
                setCreateOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink"
            >
              <Plus size={16} className="shrink-0" /> Adicionar área de trabalho
            </button>
            <button
              onClick={() => {
                setOpen(false);
                router.push("/workspaces");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink"
            >
              <Grid2x2 size={16} className="shrink-0" /> Pesquisar todos
            </button>
          </div>
        </div>
      )}

      <CreateWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}
