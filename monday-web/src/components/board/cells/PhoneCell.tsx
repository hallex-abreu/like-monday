"use client";

import { useRef, useState } from "react";
import { Phone } from "lucide-react";
import { CellPopover } from "./CellPopover";

interface PhoneCellProps {
  value: string | null;
  onChange: (value: string | null) => void;
}

export function PhoneCell({ value, onChange }: PhoneCellProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const anchorRef = useRef<HTMLButtonElement>(null);
  // Esc cancela a edição: um blur disparado na sequência não pode commitar.
  const cancelRef = useRef(false);

  function commit() {
    if (cancelRef.current) return;
    const trimmed = draft.trim();
    onChange(trimmed || null);
    setOpen(false);
  }

  function cancelEdit() {
    cancelRef.current = true;
    setDraft(value ?? "");
    setOpen(false);
  }

  return (
    <div className="relative flex h-full items-center">
      <button
        ref={anchorRef}
        onClick={() => { cancelRef.current = false; setDraft(value ?? ""); setOpen((v) => !v); }}
        className="flex h-full w-full items-center gap-1 px-2 text-xs text-ink-soft hover:bg-primary/5"
      >
        {value ? (
          <a
            href={value ? `tel:${value.replace(/[^\d+]/g, "")}` : undefined}
            onClick={(e) => e.stopPropagation()}
            className="flex flex-1 items-center gap-1 truncate text-primary hover:underline"
            title="Discar"
          >
            <Phone size={12} />
            {value}
          </a>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 w-56 rounded-lg border border-border bg-card p-2 shadow-lg"
      >
        <label className="mb-1 block text-[11px] font-semibold uppercase text-ink-muted">
          Telefone
        </label>
        <input
          autoFocus
          type="tel"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") cancelEdit();
          }}
          onBlur={commit}
          placeholder="+55 11 99999-9999"
          className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
        />
      </CellPopover>
    </div>
  );
}
