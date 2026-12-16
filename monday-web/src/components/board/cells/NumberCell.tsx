"use client";

import { useRef, useState } from "react";

interface NumberCellProps {
  value: number | string | null;
  onChange: (value: number | null) => void;
}

export function NumberCell({ value, onChange }: NumberCellProps) {
  const [draft, setDraft] = useState(value != null ? String(value) : "");
  // Esc cancela a edição: o blur disparado em seguida não pode commitar.
  const cancelRef = useRef(false);
  // Ressincroniza o rascunho quando o valor muda por fora (padrão "derivar
  // estado de props" — evita setState síncrono dentro de useEffect).
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setDraft(value != null ? String(value) : "");
  }

  function commit() {
    if (cancelRef.current) {
      cancelRef.current = false;
      return;
    }
    const parsed = draft.trim() === "" ? null : Number(draft);
    if (parsed !== null && Number.isNaN(parsed)) return;
    onChange(parsed);
  }

  return (
    <input
      type="number"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          cancelRef.current = true;
          setDraft(value != null ? String(value) : "");
          e.currentTarget.blur();
        }
      }}
      placeholder="—"
      className="h-full w-full bg-transparent px-3 text-center text-sm text-ink outline-none placeholder:text-ink-soft/40 focus:bg-primary/5"
    />
  );
}
