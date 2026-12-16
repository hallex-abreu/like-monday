"use client";

import { useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { MentionTextarea } from "../MentionTextarea";
import { useAuthStore } from "@/stores/authStore";
import type { NotesValue } from "@/lib/types";

export interface NotesEditorProps {
  value: NotesValue[] | null;
  onChange: (value: NotesValue[]) => void;
  // Título do popover (ex.: "Meeting notes", "Creative brief") e placeholder
  // da textarea de nova nota.
  title: string;
  placeholder?: string;
  emptyHint?: string;
}

/**
 * Hook que centraliza as operações de adicionar / editar / excluir uma nota.
 * Usado por `NotesCell` e `CreativeBriefCell` (que compartilham o mesmo shape).
 */
export function useNotesState(
  value: NotesValue[] | null,
  onChange: (next: NotesValue[]) => void,
) {
  const list: NotesValue[] = value ?? [];

  function add(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const user = useAuthStore.getState().user;
    const note: NotesValue = {
      id:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `n-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      text: trimmed,
      author_id: user?.id,
      author_name: user?.name,
      created_at: new Date().toISOString(),
    };
    onChange([note, ...list]);
  }

  function update(id: string, text: string) {
    onChange(list.map((n) => (n.id === id ? { ...n, text } : n)));
  }

  function remove(id: string) {
    onChange(list.filter((n) => n.id !== id));
  }

  return { list, add, update, remove };
}

/**
 * Lista rolável de notas + textarea no topo para nova nota. Renderizada dentro
 * do CellPopover pelo NotesCell / CreativeBriefCell.
 */
export function NotesEditor({
  value,
  onChange,
  title,
  placeholder,
  emptyHint,
}: NotesEditorProps) {
  const { list, add, update, remove } = useNotesState(value, onChange);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  function handleAdd() {
    if (!draft.trim()) return;
    add(draft);
    setDraft("");
  }

  function handleStartEdit(n: NotesValue) {
    setEditingId(n.id);
    setEditDraft(n.text);
  }

  function handleSaveEdit() {
    if (!editingId) return;
    update(editingId, editDraft.trim());
    setEditingId(null);
    setEditDraft("");
  }

  return (
    <div className="flex w-96 flex-col gap-3 p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <span className="text-xs text-ink-muted">
          {list.length === 0
            ? "Nenhuma nota"
            : list.length === 1
              ? "1 nota"
              : `${list.length} notas`}
        </span>
      </div>

      <div className="space-y-2">
        <MentionTextarea
          value={draft}
          onChange={setDraft}
          placeholder={placeholder ?? "Escreva uma nova nota..."}
          rows={3}
          className="w-full resize-none rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleAdd}
            disabled={!draft.trim()}
            className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-white disabled:opacity-40"
          >
            Adicionar nota
          </button>
        </div>
      </div>

      {list.length === 0 && emptyHint && (
        <p className="rounded-md bg-surface px-3 py-2 text-xs text-ink-muted">
          {emptyHint}
        </p>
      )}

      <ul className="space-y-2 overflow-y-auto">
        {list.map((n) => {
          const isEditing = editingId === n.id;
          return (
            <li
              key={n.id}
              className="rounded-lg border border-border bg-surface/40 p-3 text-sm"
            >
              <div className="mb-1 flex items-center gap-2 text-xs text-ink-muted">
                <Avatar
                  name={n.author_name ?? "?"}
                  src={undefined}
                  size="sm"
                  className="h-5 w-5 text-[10px]"
                />
                <span className="font-medium text-ink-soft">
                  {n.author_name ?? "Anônimo"}
                </span>
                <span>•</span>
                <time
                  dateTime={n.created_at}
                  title={new Date(n.created_at).toLocaleString("pt-BR")}
                >
                  {new Date(n.created_at).toLocaleDateString("pt-BR")}
                </time>
                <span className="ml-auto flex gap-1">
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => handleStartEdit(n)}
                      className="rounded px-1.5 py-0.5 text-xs text-primary hover:bg-primary/10"
                    >
                      Editar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(n.id)}
                    className="rounded px-1.5 py-0.5 text-xs text-danger hover:bg-danger/10"
                  >
                    Excluir
                  </button>
                </span>
              </div>

              {isEditing ? (
                <div className="space-y-2">
                  <textarea
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    rows={3}
                    className="w-full resize-none rounded border border-border bg-card px-2 py-1 text-sm outline-none focus:border-primary"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditDraft("");
                      }}
                      className="rounded px-2 py-1 text-xs text-ink-soft hover:bg-surface"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      disabled={!editDraft.trim()}
                      className="rounded bg-primary px-2 py-1 text-xs font-medium text-white disabled:opacity-40"
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              ) : (
                <p className="whitespace-pre-wrap text-ink">{n.text}</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
