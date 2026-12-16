"use client";

import { useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  MoreHorizontal,
  ExternalLink,
  Pencil,
  FolderInput,
  Copy,
  ClipboardList,
  Trash2,
} from "lucide-react";
import { CellPopover } from "@/components/board/cells/CellPopover";
import {
  RenameBoardModal,
  MoveBoardModal,
  DeleteBoardModal,
} from "../board/BoardModals";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { useUIStore } from "@/stores/uiStore";
import { api } from "@/lib/api";
import type { BoardFull } from "@/lib/types";
import { useCanManage } from "@/lib/permissions";
import { cn } from "@/lib/cn";

/**
 * Kebab de ações de board usado na lista da sidebar.
 * Aparece no hover do item. Mostra:
 *  - Abrir em uma nova aba
 *  - Renomear
 *  - Mover para outra área
 *  - Duplicar
 *  - Formulário (abre a view de formulário do board, criando-a se preciso)
 *  - Excluir
 */
export function SidebarBoardActions({ boardId, boardName }: { boardId: number; boardName: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const canEdit = useCanManage();
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const [renameOpen, setRenameOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const { workspaces, renameBoard, moveBoard, duplicateBoard, deleteBoard } =
    useWorkspaceStore();
  const toast = useUIStore((s) => s.toast);

  // Fecha o menu se este kebab passar a representar outro board.
  const [prevBoardId, setPrevBoardId] = useState(boardId);
  if (prevBoardId !== boardId) {
    setPrevBoardId(boardId);
    setOpen(false);
  }

  if (!canEdit) return null;

  const itemClass =
    "flex w-full items-center gap-2.5 px-3 py-2 text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink";
  const dangerItemClass = cn(itemClass, "hover:text-danger");

  return (
    <>
      <button
        ref={menuBtnRef}
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink-muted transition-all hover:bg-surface hover:text-ink",
          open ? "bg-surface text-ink" : "opacity-70",
        )}
        title="Mais ações deste board"
        aria-label="Mais ações deste board"
      >
        <MoreHorizontal size={13} />
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={menuBtnRef}
        className="z-50 w-56 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-lg"
      >
        <button
          className={itemClass}
          onClick={() => {
            setOpen(false);
            window.open(`/boards/${boardId}`, "_blank", "noopener");
          }}
        >
          <ExternalLink size={14} /> Abrir em uma nova aba
        </button>
        <div className="my-1 border-t border-border" />
        <button
          className={itemClass}
          onClick={() => { setOpen(false); setRenameOpen(true); }}
        >
          <Pencil size={14} /> Renomear
        </button>
        <button
          className={itemClass}
          onClick={() => { setOpen(false); setMoveOpen(true); }}
        >
          <FolderInput size={14} /> Mover para outra área
        </button>
        <button
          className={itemClass}
          onClick={async () => {
            setOpen(false);
            try {
              const novo = await duplicateBoard(boardId);
              toast(`Board "${novo.name}" duplicado.`);
              router.push(`/boards/${novo.id}`);
            } catch (e) {
              toast(e instanceof Error ? e.message : "Falha ao duplicar.", "error");
            }
          }}
        >
          <Copy size={14} /> Duplicar
        </button>
        <button
          className={itemClass}
          onClick={async () => {
            setOpen(false);
            try {
              // Reusa o formulário se o board já tiver um; senão cria a view.
              const full = await api.get<BoardFull>(`/boards/${boardId}`);
              if (!full.views.some((v) => v.type === "form")) {
                await api.post(`/boards/${boardId}/views`, { type: "form" });
                toast("Formulário adicionado ao board.");
              }
              router.push(`/boards/${boardId}?view=form`);
            } catch (e) {
              toast(
                e instanceof Error ? e.message : "Falha ao abrir o formulário.",
                "error",
              );
            }
          }}
        >
          <ClipboardList size={14} /> Formulário
        </button>
        <div className="my-1 border-t border-border" />
        <button
          className={dangerItemClass}
          onClick={() => { setOpen(false); setDeleteOpen(true); }}
        >
          <Trash2 size={14} /> Excluir
        </button>
      </CellPopover>

      {renameOpen && (
        <RenameBoardModal
          initial={boardName}
          onClose={() => setRenameOpen(false)}
          onSave={async (name) => {
            try {
              await renameBoard(boardId, name);
              toast("Board renomeado.");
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
          currentWorkspaceId={workspaces.find((w) => (w.boards ?? []).some((b) => b.id === boardId))?.id ?? 0}
          workspaces={workspaces}
          onClose={() => setMoveOpen(false)}
          onMove={async (targetId) => {
            try {
              await moveBoard(boardId, targetId);
              toast("Board movido.");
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
              toast(`Board "${boardName}" excluído.`);
              // Se estávamos no board excluído, sai para /workspaces.
              if (pathname === `/boards/${boardId}`) {
                router.push("/workspaces");
              }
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
