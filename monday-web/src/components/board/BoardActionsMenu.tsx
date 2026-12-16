"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  MoreHorizontal,
  Pencil,
  FolderInput,
  Copy,
  Trash2,
  Archive,
} from "lucide-react";
import { CellPopover } from "@/components/board/cells/CellPopover";
import {
  RenameBoardModal,
  MoveBoardModal,
  DeleteBoardModal,
} from "./BoardModals";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { useBoardStore } from "@/stores/boardStore";
import { useUIStore } from "@/stores/uiStore";
import { useCanManage } from "@/lib/permissions";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";

/**
 * Kebab menu de ações do board (visível no BoardPage).
 *
 * Opções (todas gated por canEdit):
 *  - Renomear (input inline)
 *  - Mover para outra área de trabalho (select de workspace)
 *  - Duplicar (cria cópia no mesmo workspace)
 *  - Excluir (confirmação dupla)
 */
export function BoardActionsMenu({ boardId, boardName }: { boardId: number; boardName: string }) {
  const router = useRouter();
  const canEdit = useCanManage();
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const [renameOpen, setRenameOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const { workspaces, renameBoard, moveBoard, duplicateBoard, deleteBoard } = useWorkspaceStore();
  const refreshWorkspaces = useWorkspaceStore((s) => s.fetch);
  const setBoard = useBoardStore((s) => s.setBoard);
  const board = useBoardStore((s) => s.board);
  const toast = useUIStore((s) => s.toast);

  // Fecha menu principal ao trocar de rota.
  useEffect(() => {
    setOpen(false);
  }, [boardId]);

  if (!canEdit) return null;

  const itemClass =
    "flex w-full items-center gap-2.5 px-3 py-2 text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink";
  const dangerItemClass = cn(itemClass, "hover:text-danger");

  return (
    <>
      <button
        ref={menuBtnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-7 w-7 items-center justify-center rounded text-ink-soft transition-colors hover:bg-surface hover:text-ink"
        title="Mais ações deste board"
        aria-label="Mais ações deste board"
      >
        <MoreHorizontal size={16} />
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={menuBtnRef}
        className="z-50 w-56 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-lg"
      >
        <button
          className={itemClass}
          onClick={() => { setOpen(false); setRenameOpen(true); }}
        >
          <Pencil size={15} /> Renomear quadro
        </button>
        <button
          className={itemClass}
          onClick={() => { setOpen(false); setMoveOpen(true); }}
        >
          <FolderInput size={15} /> Mover para outra área
        </button>
        <button
          className={itemClass}
          onClick={async () => {
            setOpen(false);
            try {
              const novo = await duplicateBoard(boardId);
              toast(`Quadro "${novo.name}" duplicado.`);
              router.push(`/boards/${novo.id}`);
            } catch (e) {
              toast(e instanceof Error ? e.message : "Falha ao duplicar.", "error");
            }
          }}
        >
          <Copy size={15} /> Duplicar quadro
        </button>
        <div className="my-1 border-t border-border" />
        <button
          className={itemClass}
          onClick={async () => {
            setOpen(false);
            try {
              await api.post(`/boards/${boardId}/archive`);
              // Some do switcher da sidebar e vai para a Lixeira restaurável.
              await refreshWorkspaces();
              toast(`Quadro "${boardName}" arquivado. Restaure pela Lixeira.`);
              router.push("/workspaces");
            } catch (e) {
              toast(e instanceof Error ? e.message : "Falha ao arquivar.", "error");
            }
          }}
        >
          <Archive size={15} /> Arquivar quadro
        </button>
        <button
          className={dangerItemClass}
          onClick={() => { setOpen(false); setDeleteOpen(true); }}
        >
          <Trash2 size={15} /> Excluir quadro
        </button>
      </CellPopover>

      {renameOpen && (
        <RenameBoardModal
          initial={boardName}
          onClose={() => setRenameOpen(false)}
          onSave={async (name) => {
            try {
              await renameBoard(boardId, name);
              if (board && board.id === boardId) setBoard({ ...board, name });
              toast("Quadro renomeado.");
            } catch (e) {
              toast(e instanceof Error ? e.message : "Falha ao renomear.", "error");
            } finally {
              setRenameOpen(false);
            }
          }}
        />
      )}

      {moveOpen && (
        <MoveBoardModal
          boardId={boardId}
          currentWorkspaceId={board?.workspace_id ?? 0}
          workspaces={workspaces}
          onClose={() => setMoveOpen(false)}
          onMove={async (targetId) => {
            try {
              await moveBoard(boardId, targetId);
              toast("Quadro movido.");
            } catch (e) {
              toast(e instanceof Error ? e.message : "Falha ao mover.", "error");
            } finally {
              setMoveOpen(false);
            }
          }}
        />
      )}

      {deleteOpen && (
        <DeleteBoardModal
          boardName={boardName}
          onClose={() => setDeleteOpen(false)}
          onConfirm={async () => {
            try {
              await deleteBoard(boardId);
              toast(`Quadro "${boardName}" excluído.`);
              router.push("/workspaces");
            } catch (e) {
              toast(e instanceof Error ? e.message : "Falha ao excluir.", "error");
            } finally {
              setDeleteOpen(false);
            }
          }}
        />
      )}
    </>
  );
}

