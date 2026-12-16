"use client";

import { useState } from "react";
import { Copy, Trash2, X } from "lucide-react";
import { useSelectionStore } from "@/stores/selectionStore";
import { useBoardStore } from "@/stores/boardStore";
import { DeleteConfirmModal } from "./DeleteConfirmModal";

// Barra de ações em massa exibida quando há itens selecionados (estilo monday).
export function SelectionBar() {
  const selectedIds = useSelectionStore((s) => s.selectedIds);
  const clear = useSelectionStore((s) => s.clear);
  const { deleteItem, duplicateItem } = useBoardStore();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (selectedIds.length === 0) return null;

  const count = selectedIds.length;

  async function handleDuplicate() {
    setBusy(true);
    try {
      for (const id of selectedIds) await duplicateItem(id);
      clear();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      for (const id of selectedIds) await deleteItem(id);
      clear();
      setDeleteOpen(false);
    } finally {
      setBusy(false);
    }
  }

  const actionBtn =
    "flex flex-col items-center gap-1 rounded-md px-3 py-1.5 text-[11px] font-medium text-ink-soft transition-colors hover:bg-surface hover:text-ink disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <>
      <div className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2">
        <div className="flex items-center gap-1 rounded-xl border border-border bg-card px-2 py-2 shadow-2xl">
          <div className="flex items-center gap-2 px-2">
            <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-primary px-1.5 text-[13px] font-semibold tabular-nums text-white">
              {count}
            </span>
            <span className="text-[13px] font-semibold text-ink">
              {count === 1 ? "Elemento selecionado" : "Elementos selecionados"}
            </span>
          </div>

          <div className="mx-1 h-8 w-px bg-border" />

          <button
            onClick={handleDuplicate}
            disabled={busy}
            className={actionBtn}
            title="Duplicar selecionados"
          >
            <Copy size={18} strokeWidth={1.75} />
            Duplicar
          </button>

          <button
            onClick={() => setDeleteOpen(true)}
            disabled={busy}
            className={actionBtn + " hover:text-danger"}
            title="Excluir selecionados"
          >
            <Trash2 size={18} strokeWidth={1.75} />
            Excluir
          </button>

          <div className="mx-1 h-8 w-px bg-border" />

          <button
            onClick={clear}
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface hover:text-ink"
            title="Limpar seleção"
            aria-label="Limpar seleção"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <DeleteConfirmModal
        open={deleteOpen}
        title={`Excluir ${count} ${count === 1 ? "elemento" : "elementos"}`}
        description="Os itens selecionados serão excluídos permanentemente. Esta ação não pode ser desfeita."
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
        isLoading={busy}
      />
    </>
  );
}
