"use client";

import { useRef, useState } from "react";
import { Link as LinkIcon } from "lucide-react";
import { CellPopover } from "./CellPopover";
import { sanitizeHref } from "@/lib/sanitize";

interface LinkCellProps {
  value: string | null;
  onChange: (value: string | null) => void;
}

export function LinkCell({ value, onChange }: LinkCellProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const anchorRef = useRef<HTMLDivElement>(null);
  // Esc cancela a edição: um blur disparado na sequência não pode commitar.
  const cancelRef = useRef(false);

  function commit() {
    if (cancelRef.current) return;
    const safe = sanitizeHref(draft);
    onChange(safe || null);
    setOpen(false);
  }

  function cancelEdit() {
    cancelRef.current = true;
    setDraft(value ?? "");
    setOpen(false);
  }

  return (
    <div className="relative flex h-full items-center">
      <div
        ref={anchorRef}
        onClick={() => { cancelRef.current = false; setDraft(value ?? ""); setOpen((v) => !v); }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            cancelRef.current = false;
            setDraft(value ?? "");
            setOpen((v) => !v);
          }
        }}
        className="flex h-full w-full cursor-pointer items-center gap-1 px-2 text-xs text-ink-soft hover:bg-primary/5"
      >
        {value ? (
          <a
            href={value}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex flex-1 items-center gap-1 truncate text-primary hover:underline"
            title="Abrir link"
          >
            <LinkIcon size={12} />
            {value}
          </a>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </div>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 w-64 rounded-lg border border-border bg-card p-2 shadow-lg"
      >
        <label className="mb-1 block text-[11px] font-semibold uppercase text-ink-muted">
          URL
        </label>
        <input
          autoFocus
          type="url"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") cancelEdit();
          }}
          onBlur={commit}
          placeholder="https://exemplo.com"
          className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
        />
      </CellPopover>
    </div>
  );
}
