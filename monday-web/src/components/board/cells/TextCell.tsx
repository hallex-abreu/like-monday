"use client";

import { useRef, useState } from "react";

interface TextCellProps {
  value: string | null;
  onChange: (value: string) => void;
}

export function TextCell({ value, onChange }: TextCellProps) {
  const [draft, setDraft] = useState(value ?? "");
  // Esc cancela a edição: o blur disparado em seguida não pode commitar.
  const cancelRef = useRef(false);
  // Ressincroniza o rascunho quando o valor muda por fora (padrão "derivar
  // estado de props" — evita setState síncrono dentro de useEffect).
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setDraft(value ?? "");
  }

  function commit() {
    if (cancelRef.current) {
      cancelRef.current = false;
      return;
    }
    if (draft !== (value ?? "")) onChange(draft);
  }

  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          cancelRef.current = true;
          setDraft(value ?? "");
          e.currentTarget.blur();
        }
      }}
      placeholder="—"
      className="h-full w-full bg-transparent px-3 text-center text-sm text-ink outline-none placeholder:text-ink-soft/40 focus:bg-primary/5"
    />
  );
}
