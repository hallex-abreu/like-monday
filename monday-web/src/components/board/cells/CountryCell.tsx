"use client";

import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { CellPopover } from "./CellPopover";

// Lista enxuta de países mais comuns. Para S3.1 mantemos curto; pode
// crescer para uma biblioteca de 200+ futuramente sem mudar a interface.
const COUNTRIES: { code: string; name: string; flag: string }[] = [
  { code: "BR", name: "Brasil", flag: "🇧🇷" },
  { code: "US", name: "Estados Unidos", flag: "🇺🇸" },
  { code: "PT", name: "Portugal", flag: "🇵🇹" },
  { code: "AR", name: "Argentina", flag: "🇦🇷" },
  { code: "MX", name: "México", flag: "🇲🇽" },
  { code: "ES", name: "Espanha", flag: "🇪🇸" },
  { code: "FR", name: "França", flag: "🇫🇷" },
  { code: "DE", name: "Alemanha", flag: "🇩🇪" },
  { code: "GB", name: "Reino Unido", flag: "🇬🇧" },
  { code: "IT", name: "Itália", flag: "🇮🇹" },
  { code: "JP", name: "Japão", flag: "🇯🇵" },
  { code: "CN", name: "China", flag: "🇨🇳" },
];

interface CountryCellProps {
  value: string | null; // código do país (ISO-3166-1 alpha-2)
  onChange: (value: string | null) => void;
}

export function CountryCell({ value, onChange }: CountryCellProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const selected = COUNTRIES.find((c) => c.code === value);

  return (
    <div className="relative flex h-full items-center">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        className="flex h-full w-full items-center justify-center gap-1 px-2 text-xs text-ink-soft hover:bg-primary/5"
      >
        {selected ? (
          <>
            <span>{selected.flag}</span>
            <span>{selected.code}</span>
          </>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 max-h-60 w-48 overflow-auto rounded-lg border border-border bg-card p-1 shadow-lg"
      >
        {COUNTRIES.map((c) => (
          <button
            key={c.code}
            onClick={() => { onChange(c.code); setOpen(false); }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-ink hover:bg-surface"
          >
            <span className="text-base">{c.flag}</span>
            <span className="flex-1 truncate">{c.name}</span>
          </button>
        ))}
      </CellPopover>
    </div>
  );
}
