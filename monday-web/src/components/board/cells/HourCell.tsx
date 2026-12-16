"use client";

import { useRef, useState } from "react";
import { Clock } from "lucide-react";
import { CellPopover } from "./CellPopover";

interface HourCellProps {
  value: number | null; // horas como número (ex: 1.5 = 1h30, 2 = 2h)
  onChange: (value: number | null) => void;
}

export function HourCell({ value, onChange }: HourCellProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState(value != null ? String(value) : "");
  const [unit, setUnit] = useState<"h" | "min">(value != null && value < 1 ? "min" : "h");

  function commit() {
    const n = Number(draft.replace(",", "."));
    if (!draft.trim() || Number.isNaN(n) || n < 0) {
      onChange(null);
    } else {
      onChange(unit === "h" ? n : n / 60);
    }
    setOpen(false);
  }

  // Esc descarta o rascunho e fecha o editor sem commit.
  function cancelEdit() {
    setDraft(value != null ? String(value) : "");
    setOpen(false);
  }

  const display =
    value == null
      ? "—"
      : value < 1
        ? `${Math.round(value * 60)} min`
        : value < 10 && !Number.isInteger(value)
          ? `${value.toFixed(2).replace(/\.?0+$/, "")}h`
          : `${value}h`;

  return (
    <div className="relative flex h-full items-center">
      <button
        ref={anchorRef}
        onClick={() => { setDraft(value != null ? String(value) : ""); setOpen((v) => !v); }}
        className="flex h-full w-full items-center justify-center gap-1 px-2 text-xs text-ink-soft hover:bg-primary/5"
      >
        {value != null ? (
          <>
            <Clock size={12} />
            {display}
          </>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 w-44 rounded-lg border border-border bg-card p-2 shadow-lg"
      >
        <label className="mb-1 block text-[11px] font-semibold uppercase text-ink-muted">
          Duração
        </label>
        <div className="flex items-center gap-1">
          <input
            autoFocus
            type="number"
            step="0.25"
            min="0"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") cancelEdit();
            }}
            placeholder={unit === "h" ? "1.5" : "30"}
            className="w-20 rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as "h" | "min")}
            className="rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
          >
            <option value="h">h</option>
            <option value="min">min</option>
          </select>
        </div>
        <div className="mt-2 flex justify-end">
          <button
            onClick={commit}
            className="rounded bg-primary px-3 py-1 text-[12px] font-medium text-white hover:opacity-90"
          >
            Aplicar
          </button>
        </div>
      </CellPopover>
    </div>
  );
}
