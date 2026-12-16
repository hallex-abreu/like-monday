"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, GripVertical, Pencil, Trash2, EyeOff, Eye, Check, X } from "lucide-react";
import type { Column } from "@/lib/types";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useBoardStore } from "@/stores/boardStore";

const COLOR_PALETTE = [
  "#fdab3d", "#00c875", "#e2445c", "#579bfc",
  "#ff642e", "#a25ddc", "#037f4c", "#9aadbd",
  "#66ccff", "#6161ff", "#c5c7d0", "#323338",
];

interface StatusEditorProps {
  column: Column;
  onClose: () => void;
}

export function StatusEditor({ column, onClose }: StatusEditorProps) {
  const board = useBoardStore((s) => s.board);
  const { options, fetch, create, update, remove, getOptions } = useStatusOptionsStore();
  const [newLabel, setNewLabel] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [pickingColorFor, setPickingColorFor] = useState<number | "new" | null>(null);
  const [newColor, setNewColor] = useState("#c5c7d0");
  const overlayRef = useRef<HTMLDivElement>(null);

  const boardId = board?.id;
  const colOptions = getOptions(column.id);
  const colAlreadyLoaded = useStatusOptionsStore.getState().options[column.id] !== undefined;

  useEffect(() => {
    // Só faz fetch na primeira abertura (quando ainda não temos cache).
    // Reabrir o editor após criar uma opção NÃO refaz o fetch, evitando
    // race condition que sobrescrevia opções locais com [] (vazio do server).
    if (boardId && !colAlreadyLoaded) fetch(boardId, column.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId, column.id]);

  async function handleCreate() {
    if (!boardId || !newLabel.trim()) return;
    await create(boardId, column.id, newLabel.trim(), newColor);
    setNewLabel("");
    setNewColor("#c5c7d0");
    setPickingColorFor(null);
  }

  async function handleUpdateLabel(id: number) {
    if (!boardId || !editLabel.trim()) return;
    await update(boardId, column.id, id, { label: editLabel.trim() });
    setEditingId(null);
  }

  async function handleUpdateColor(id: number, color: string) {
    if (!boardId) return;
    await update(boardId, column.id, id, { color });
    setPickingColorFor(null);
  }

  async function handleToggleDisabled(id: number, current: boolean) {
    if (!boardId) return;
    await update(boardId, column.id, id, { disabled: !current });
  }

  async function handleDelete(id: number) {
    if (!boardId) return;
    await remove(boardId, column.id, id);
  }

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-24"
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
    >
      <div className="w-full max-w-sm rounded-xl border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-[13px] font-semibold text-ink">
            Opções — {column.title}
          </h3>
          <button onClick={onClose} className="rounded p-1 text-ink-muted hover:bg-surface">
            <X size={14} />
          </button>
        </div>

        <div className="max-h-[400px] overflow-y-auto p-3">
          {colOptions.map((opt) => (
            <div
              key={opt.id}
              className={`mb-1 flex items-center gap-2 rounded-md p-1.5 ${opt.disabled ? "opacity-50" : ""}`}
            >
              <span className="shrink-0 cursor-grab text-ink-muted/40">
                <GripVertical size={14} />
              </span>

              <button
                type="button"
                onClick={() => setPickingColorFor(pickingColorFor === opt.id ? null : opt.id)}
                className="h-5 w-5 shrink-0 rounded-full border-2 border-white shadow-sm transition-transform hover:scale-110"
                style={{ backgroundColor: opt.color }}
                aria-label="Alterar cor"
              />

              {pickingColorFor === opt.id && (
                <div className="absolute z-10 mt-1 flex flex-wrap gap-1.5 rounded-lg border border-border bg-card p-2 shadow-lg" style={{ width: 176 }}>
                  {COLOR_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleUpdateColor(opt.id, c)}
                      className="h-6 w-6 rounded-full transition-transform hover:scale-110"
                      style={{ backgroundColor: c, outline: opt.color === c ? `2px solid ${c}` : undefined, outlineOffset: "2px" }}
                    />
                  ))}
                </div>
              )}

              {editingId === opt.id ? (
                <input
                  autoFocus
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  onBlur={() => handleUpdateLabel(opt.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleUpdateLabel(opt.id);
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  className="flex-1 rounded border border-primary px-1.5 py-0.5 text-[13px] outline-none"
                />
              ) : (
                <span
                  className="flex-1 cursor-pointer truncate text-[13px] font-medium"
                  style={{ color: opt.color }}
                  onClick={() => { setEditingId(opt.id); setEditLabel(opt.label); }}
                >
                  {opt.label}
                </span>
              )}

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => { setEditingId(opt.id); setEditLabel(opt.label); }}
                  className="rounded p-0.5 text-ink-muted/40 hover:bg-surface hover:text-ink-muted"
                  title="Renomear"
                >
                  <Pencil size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleDisabled(opt.id, opt.disabled)}
                  className="rounded p-0.5 text-ink-muted/40 hover:bg-surface hover:text-ink-muted"
                  title={opt.disabled ? "Ativar" : "Desativar"}
                >
                  {opt.disabled ? <Eye size={12} /> : <EyeOff size={12} />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(opt.id)}
                  className="rounded p-0.5 text-ink-muted/40 hover:bg-surface hover:text-danger"
                  title="Excluir"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            Novo status
          </p>
          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPickingColorFor(pickingColorFor === "new" ? null : "new")}
              className="h-5 w-5 shrink-0 rounded-full border-2 border-white shadow-sm transition-transform hover:scale-110"
              style={{ backgroundColor: newColor }}
            />
            {pickingColorFor === "new" && (
              <div className="absolute left-0 top-7 z-10 flex flex-wrap gap-1.5 rounded-lg border border-border bg-card p-2 shadow-lg" style={{ width: 176 }}>
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setNewColor(c); setPickingColorFor(null); }}
                    className="h-6 w-6 rounded-full transition-transform hover:scale-110"
                    style={{ backgroundColor: c, outline: newColor === c ? `2px solid ${c}` : undefined, outlineOffset: "2px" }}
                  />
                ))}
              </div>
            )}
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              placeholder="Nome do status"
              className="flex-1 rounded border border-border px-2 py-1.5 text-[13px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <button
              type="button"
              onClick={handleCreate}
              disabled={!newLabel.trim()}
              className="flex h-8 w-8 items-center justify-center rounded bg-primary text-white disabled:opacity-40"
              aria-label="Adicionar status"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
