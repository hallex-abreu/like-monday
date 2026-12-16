"use client";

import { useEffect, useState } from "react";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { api } from "@/lib/api";
import { useUIStore } from "@/stores/uiStore";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import type { Board } from "@/lib/types";

export default function TrashPage() {
  const toast = useUIStore((s) => s.toast);
  const refreshWorkspaces = useWorkspaceStore((s) => s.fetch);
  // null = ainda carregando (o fetch popula de forma assíncrona).
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const loading = boards === null;

  useEffect(() => {
    let alive = true;
    api
      .get<Board[]>("/boards-archived")
      .then((list) => {
        if (alive) setBoards(list ?? []);
      })
      .catch(() => {
        if (!alive) return;
        setBoards([]);
        toast("Não foi possível carregar a lixeira.", "error");
      });
    return () => {
      alive = false;
    };
  }, [toast]);

  async function restore(board: Board) {
    setBusyId(board.id);
    try {
      await api.post(`/boards/${board.id}/unarchive`);
      setBoards((prev) => (prev ?? []).filter((b) => b.id !== board.id));
      // Recarrega o switcher para o quadro voltar a aparecer no sidebar.
      await refreshWorkspaces();
      toast(`"${board.name}" foi restaurado.`);
    } catch {
      toast("Não foi possível restaurar o quadro.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function removeForever(board: Board) {
    if (
      !confirm(
        `Excluir "${board.name}" definitivamente? Essa ação não pode ser desfeita.`,
      )
    )
      return;
    setBusyId(board.id);
    try {
      await api.del(`/boards/${board.id}`);
      setBoards((prev) => (prev ?? []).filter((b) => b.id !== board.id));
      toast(`"${board.name}" foi excluído definitivamente.`);
    } catch {
      toast("Não foi possível excluir o quadro.", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-ink">Lixeira</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Quadros arquivados. Restaure para voltar ao workspace ou exclua
          definitivamente.
        </p>
      </div>

      <Card className="p-0">
        {loading ? (
          <div className="p-8 text-center text-sm text-ink-soft">Carregando…</div>
        ) : boards!.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-soft">
            A lixeira está vazia.
          </div>
        ) : (
          boards!.map((board) => (
            <div
              key={board.id}
              className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0"
            >
              <Trash2 size={16} className="shrink-0 text-ink-muted" />
              <span className="min-w-0 flex-1 truncate text-sm text-ink">
                {board.name}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={busyId === board.id}
                onClick={() => restore(board)}
              >
                <ArchiveRestore size={14} className="mr-1.5" />
                Restaurar
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={busyId === board.id}
                onClick={() => removeForever(board)}
              >
                Excluir
              </Button>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
