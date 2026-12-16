"use client";

import { useRef, useState } from "react";
import { CellPopover } from "./CellPopover";
import { NotesEditor } from "./notesShared";
import type { NotesValue } from "@/lib/types";

interface NotesCellProps {
  value: NotesValue[] | null;
  onChange: (value: NotesValue[]) => void;
}

/**
 * Coluna Meeting notes: célula mostra contador + prévia do texto da nota mais
 * recente. Clique abre popover com lista rolável + textarea para nova nota.
 */
export function NotesCell({ value, onChange }: NotesCellProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const list = value ?? [];
  const latest = list[0];
  const preview = latest?.text ?? "";

  return (
    <div className="relative h-full">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        className="flex h-full w-full flex-col items-start justify-center gap-0.5 px-3 text-left text-xs hover:bg-primary/5"
      >
        {list.length === 0 ? (
          <span className="text-ink-muted">—</span>
        ) : (
          <>
            <span className="text-[10px] font-medium text-ink-muted">
              {list.length === 1 ? "1 nota" : `${list.length} notas`}
            </span>
            <span className="line-clamp-1 text-ink-soft">{preview}</span>
          </>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="rounded-lg border border-border bg-card shadow-lg"
      >
        <NotesEditor
          value={value}
          onChange={onChange}
          title="Meeting notes"
          placeholder="Adicione uma nota de reunião..."
          emptyHint="Nenhuma nota ainda. Escreva um resumo, decisão ou takeaway acima."
        />
      </CellPopover>
    </div>
  );
}
