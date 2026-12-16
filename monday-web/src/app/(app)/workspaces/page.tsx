"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  LayoutGrid,
  Plus,
  ClipboardList,
  Pencil,
  Trash2,
  Check,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { CreateWorkspaceModal } from "@/components/workspaces/CreateWorkspaceModal";
import { AddBoardTile } from "@/components/workspaces/AddBoardTile";
import { DeleteConfirmModal } from "@/components/board/DeleteConfirmModal";
import { SidebarBoardActions } from "@/components/layout/SidebarBoardActions";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { useUIStore } from "@/stores/uiStore";
import { useCanManage } from "@/lib/permissions";
import { workspaceColor } from "@/lib/workspaceColor";

function InlineEdit({
  value,
  onSave,
  onCancel,
}: {
  value: string;
  onSave: (v: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);

  function commit() {
    const trimmed = text.trim();
    if (trimmed && trimmed !== value) onSave(trimmed);
    else onCancel();
  }

  return (
    <div className="flex items-center gap-1">
      <input
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") onCancel();
        }}
        className="rounded border border-primary px-2 py-0.5 text-[14px] font-semibold text-ink outline-none ring-2 ring-primary/20"
      />
      <button onClick={commit} className="rounded p-0.5 text-ink-muted hover:text-primary">
        <Check size={14} />
      </button>
      <button onClick={onCancel} className="rounded p-0.5 text-ink-muted hover:text-danger">
        <X size={14} />
      </button>
    </div>
  );
}

export default function WorkspacesPage() {
  const { workspaces, loading, fetch, createBoard, renameWorkspace, deleteWorkspace } =
    useWorkspaceStore();
  const toast = useUIStore((s) => s.toast);
  const canEdit = useCanManage();
  const [wsModal, setWsModal] = useState(false);
  const [editingWs, setEditingWs] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    fetch();
  }, [fetch]);

  async function handleCreateBoard(workspaceId: number, name: string) {
    await createBoard(workspaceId, name);
    toast("Board criado!");
  }

  async function handleRenameWs(id: number, name: string) {
    await renameWorkspace(id, name);
    setEditingWs(null);
    toast("Área de trabalho renomeada!");
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteWorkspace(deleteTarget.id);
      toast("Área de trabalho excluída!");
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-ink">Áreas de trabalho</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Organize seus boards por área, equipe ou projeto.
          </p>
        </div>
        {canEdit && workspaces.length > 0 && (
          <Button onClick={() => setWsModal(true)}>
            <Plus size={15} /> Nova área de trabalho
          </Button>
        )}
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-ink-soft">Carregando…</Card>
      ) : workspaces.length === 0 ? (
        <Card className="flex flex-col items-center px-6 py-14 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-md bg-primary-soft">
            <LayoutGrid size={24} className="text-primary" strokeWidth={1.75} />
          </div>
          <h2 className="text-base font-semibold text-ink">Nenhuma área de trabalho ainda</h2>
          <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-ink-soft">
            Crie uma área de trabalho para agrupar boards relacionados — como Marketing,
            Produto ou Suporte.
          </p>
          {canEdit && (
            <Button className="mt-5" onClick={() => setWsModal(true)}>
              <Plus size={15} /> Criar primeira área de trabalho
            </Button>
          )}
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {workspaces.map((ws) => {
            const boards = ws.boards ?? [];
            const color = workspaceColor(ws.id);

            return (
              <Card key={ws.id} className="overflow-hidden">
                <div className="group/ws flex items-center gap-3 border-b border-border px-4 py-3">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sm font-semibold text-white"
                    style={{ backgroundColor: color }}
                  >
                    {ws.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    {editingWs === ws.id ? (
                      <InlineEdit
                        value={ws.name}
                        onSave={(name) => handleRenameWs(ws.id, name)}
                        onCancel={() => setEditingWs(null)}
                      />
                    ) : (
                      <h2 className="truncate text-[15px] font-semibold text-ink">
                        {ws.name}
                      </h2>
                    )}
                    <p className="text-[12px] text-ink-muted">
                      {boards.length === 0
                        ? "Nenhum board ainda"
                        : `${boards.length} board${boards.length === 1 ? "" : "s"}`}
                    </p>
                  </div>
                  <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded bg-surface px-1.5 text-[11px] font-medium tabular-nums text-ink-muted ring-1 ring-border">
                    {boards.length}
                  </span>
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setEditingWs(ws.id)}
                        className="rounded p-1 text-ink-muted/60 transition-colors hover:bg-surface hover:text-ink-muted"
                        title="Renomear área de trabalho"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => setDeleteTarget({ id: ws.id, name: ws.name })}
                        className="rounded p-1 text-ink-muted/60 transition-colors hover:bg-surface hover:text-danger"
                        title="Excluir área de trabalho"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
                  {boards.length === 0 && canEdit ? (
                    <div className="col-span-full flex flex-col items-center rounded-md border border-dashed border-border bg-card px-6 py-8 text-center">
                      <ClipboardList
                        size={22}
                        className="mb-2 text-ink-muted/60"
                        strokeWidth={1.75}
                      />
                      <p className="text-[13px] font-medium text-ink">
                        Crie seu primeiro board
                      </p>
                      <p className="mt-0.5 max-w-xs text-[12px] text-ink-soft">
                        Um board é onde você organiza itens em colunas
                        (Status, Responsável, Prazo).
                      </p>
                      <div className="mt-3 w-full max-w-sm">
                        <AddBoardTile
                          onCreate={(name) => handleCreateBoard(ws.id, name)}
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      {boards.map((b) => (
                        <div key={b.id} className="group/board">
                          <div className="flex min-h-[72px] items-center gap-3 rounded-md border border-border bg-card p-3 transition-colors duration-150 hover:border-primary/40 hover:bg-primary-soft/20">
                            <Link href={`/boards/${b.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary-soft">
                                <ClipboardList size={16} className="text-primary" strokeWidth={1.75} />
                              </div>
                              <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                                {b.name}
                              </span>
                            </Link>
                            <SidebarBoardActions boardId={b.id} boardName={b.name} />
                          </div>
                        </div>
                      ))}
                      {canEdit && (
                        <AddBoardTile
                          onCreate={(name) => handleCreateBoard(ws.id, name)}
                        />
                      )}
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <CreateWorkspaceModal open={wsModal} onClose={() => setWsModal(false)} />

      <DeleteConfirmModal
        open={!!deleteTarget}
        title={`Excluir área de trabalho "${deleteTarget?.name}"`}
        description="Todos os boards dentro desta área de trabalho serão excluídos permanentemente. Esta ação não pode ser desfeita."
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        isLoading={isDeleting}
      />
    </div>
  );
}
