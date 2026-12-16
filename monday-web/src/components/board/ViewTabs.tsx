"use client";

import { useEffect, useRef, useState } from "react";
import {
  Table2,
  Columns3,
  Calendar,
  TrendingUp,
  ClipboardList,
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  LayoutGrid,
  Paperclip,
  BarChart3,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { BoardView, BoardViewType } from "@/lib/types";
import { useBoardStore } from "@/stores/boardStore";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { DeleteConfirmModal } from "@/components/board/DeleteConfirmModal";

export const VIEW_META: Record<BoardViewType, { label: string; icon: LucideIcon }> = {
  table: { label: "Tabela", icon: Table2 },
  kanban: { label: "Kanban", icon: Columns3 },
  cards: { label: "Cards", icon: LayoutGrid },
  calendar: { label: "Calendário", icon: Calendar },
  timeline: { label: "Timeline", icon: TrendingUp },
  files: { label: "Arquivos", icon: Paperclip },
  chart: { label: "Gráfico", icon: BarChart3 },
  workload: { label: "Workload", icon: Users },
  form: { label: "Formulário", icon: ClipboardList },
};

// Ordem do menu "Visualizações de Quadro" (estilo monday).
const ADDABLE_TYPES: BoardViewType[] = [
  "table",
  "kanban",
  "cards",
  "calendar",
  "timeline",
  "files",
  "chart",
  "workload",
  "form",
];

interface ViewTabsProps {
  views: BoardView[];
  activeId: number | null;
  onSelect: (id: number) => void;
}

export function ViewTabs({ views, activeId, onSelect }: ViewTabsProps) {
  const addView = useBoardStore((s) => s.addView);
  const renameView = useBoardStore((s) => s.renameView);
  const deleteView = useBoardStore((s) => s.deleteView);

  const [menuViewId, setMenuViewId] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<BoardView | null>(null);
  const [deleting, setDeleting] = useState<BoardView | null>(null);
  const [busy, setBusy] = useState(false);

  const sorted = [...views].sort((a, b) => a.position - b.position);
  const canDelete = views.length > 1;

  async function handleAdd(type: BoardViewType) {
    const view = await addView(type);
    if (view) onSelect(view.id);
  }

  async function handleDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteView(deleting.id);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-6 flex items-center gap-1 border-b border-border">
      {sorted.map((v) => {
        const Icon = VIEW_META[v.type]?.icon ?? Table2;
        const isActive = v.id === activeId;
        return (
          <div key={v.id} className="relative">
            <button
              onClick={() => onSelect(v.id)}
              className={cn(
                "flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors duration-200",
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-ink-soft hover:text-ink",
              )}
            >
              <Icon size={16} />
              {v.name}
              {isActive && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuViewId((id) => (id === v.id ? null : v.id));
                  }}
                  className="-mr-1 ml-0.5 rounded p-0.5 text-ink-muted hover:bg-surface hover:text-ink"
                >
                  <MoreHorizontal size={15} />
                </span>
              )}
            </button>

            {menuViewId === v.id && (
              <ViewKebabMenu
                onClose={() => setMenuViewId(null)}
                onRename={() => {
                  setRenaming(v);
                  setMenuViewId(null);
                }}
                onDelete={canDelete ? () => { setDeleting(v); setMenuViewId(null); } : undefined}
              />
            )}
          </div>
        );
      })}

      <AddViewMenu onAdd={handleAdd} />

      {renaming && (
        <RenameViewModal
          view={renaming}
          onCancel={() => setRenaming(null)}
          onConfirm={async (name) => {
            await renameView(renaming.id, name);
            setRenaming(null);
          }}
        />
      )}

      <DeleteConfirmModal
        open={!!deleting}
        title="Remover visualização"
        description={`Tem certeza que deseja remover a visualização "${deleting?.name ?? ""}"?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
        isLoading={busy}
      />
    </div>
  );
}

function ViewKebabMenu({
  onClose,
  onRename,
  onDelete,
}: {
  onClose: () => void;
  onRename: () => void;
  onDelete?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="absolute left-0 top-full z-50 mt-1 w-40 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-xl"
    >
      <button
        onClick={onRename}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink"
      >
        <Pencil size={14} /> Renomear
      </button>
      {onDelete && (
        <button
          onClick={onDelete}
          className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-danger transition-colors hover:bg-surface"
        >
          <Trash2 size={14} /> Remover
        </button>
      )}
    </div>
  );
}

function AddViewMenu({ onAdd }: { onAdd: (type: BoardViewType) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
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

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Adicionar visualização"
        className={cn(
          "flex items-center rounded-md px-2 py-1.5 text-ink-soft transition-colors hover:bg-surface hover:text-ink",
          open && "bg-surface text-ink",
        )}
      >
        <Plus size={16} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-56 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-xl">
          <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            Visualizações de Quadro
          </p>
          {ADDABLE_TYPES.map((type) => {
            const Icon = VIEW_META[type].icon;
            return (
              <button
                key={type}
                onClick={() => {
                  onAdd(type);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink"
              >
                <Icon size={16} strokeWidth={1.75} />
                {VIEW_META[type].label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RenameViewModal({
  view,
  onConfirm,
  onCancel,
}: {
  view: BoardView;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(view.name);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await onConfirm(trimmed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-sm rounded-lg bg-card p-6 shadow-lg">
        <h2 className="mb-4 text-lg font-semibold text-ink">Renomear visualização</h2>
        <input
          autoFocus
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
            if (e.key === "Escape") onCancel();
          }}
          className="mb-6 w-full rounded-md border border-border bg-card px-3 py-2 text-[13px] text-ink placeholder-ink-muted outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
        <div className="flex justify-end gap-3">
          <Button size="sm" variant="secondary" onClick={onCancel} disabled={busy}>
            Cancelar
          </Button>
          <Button size="sm" onClick={submit} disabled={!name.trim() || busy}>
            Salvar
          </Button>
        </div>
      </div>
    </div>
  );
}
