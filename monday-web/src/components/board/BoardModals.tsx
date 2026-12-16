"use client";

import { ReactNode, useEffect, useState } from "react";

// Modais de board reutilizáveis. Usados pelo BoardActionsMenu (no BoardPage) e
// pelo SidebarBoardActions (na lista da sidebar).

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={onClose}
    >
      <div
        className="w-full max-w-sm rounded-md border border-border bg-card p-5 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 className="mb-3 text-sm font-semibold text-ink">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function RenameBoardModal({
  initial,
  onClose,
  onSave,
}: {
  initial: string;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function submit() {
    const t = name.trim();
    if (!t || t === initial) { onClose(); return; }
    setBusy(true);
    try { await onSave(t); } finally { setBusy(false); }
  }
  return (
    <ModalShell title="Renomear quadro" onClose={onClose}>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
        className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
      />
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="rounded border border-border bg-card px-3 py-1.5 text-xs text-ink-soft hover:bg-surface">Cancelar</button>
        <button
          onClick={submit}
          disabled={busy || !name.trim()}
          className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40"
        >
          {busy ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </ModalShell>
  );
}

export function MoveBoardModal({
  currentWorkspaceId,
  workspaces,
  onClose,
  onMove,
}: {
  boardId: number;
  currentWorkspaceId: number;
  workspaces: { id: number; name: string }[];
  onClose: () => void;
  onMove: (targetWorkspaceId: number) => Promise<void>;
}) {
  const others = workspaces.filter((w) => w.id !== currentWorkspaceId);
  const [target, setTarget] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!target) return;
    setBusy(true);
    try { await onMove(Number(target)); } finally { setBusy(false); }
  }
  return (
    <ModalShell title="Mover para outra área de trabalho" onClose={onClose}>
      <p className="mb-3 text-[12px] text-ink-soft">
        Escolha a área de trabalho de destino. O board continua com o mesmo
        conteúdo (grupos, colunas, itens).
      </p>
      <select
        value={target}
        onChange={(e) => setTarget(Number(e.target.value) || "")}
        className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
      >
        <option value="">Selecione…</option>
        {others.map((w) => (
          <option key={w.id} value={w.id}>{w.name}</option>
        ))}
      </select>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="rounded border border-border bg-card px-3 py-1.5 text-xs text-ink-soft hover:bg-surface">Cancelar</button>
        <button
          onClick={submit}
          disabled={busy || !target}
          className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40"
        >
          {busy ? "Movendo…" : "Mover"}
        </button>
      </div>
    </ModalShell>
  );
}

export function DeleteBoardModal({
  boardName,
  onClose,
  onConfirm,
}: {
  boardName: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try { await onConfirm(); } finally { setBusy(false); }
  }
  return (
    <ModalShell title={`Excluir "${boardName}"?`} onClose={onClose}>
      <p className="mb-4 text-[12px] text-ink-soft">
        Os grupos, colunas, itens, atualizações e arquivos serão removidos
        permanentemente. Esta ação não pode ser desfeita.
      </p>
      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="rounded border border-border bg-card px-3 py-1.5 text-xs text-ink-soft hover:bg-surface">Cancelar</button>
        <button
          onClick={submit}
          disabled={busy}
          className="rounded bg-danger px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40"
        >
          {busy ? "Excluindo…" : "Excluir quadro"}
        </button>
      </div>
    </ModalShell>
  );
}
