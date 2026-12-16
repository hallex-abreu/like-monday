"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import type { TimelineValue } from "@/lib/types";
import { daysLeftLabel } from "@/lib/time";
import { CellPopover } from "./CellPopover";

interface TimelineCellProps {
  value: TimelineValue | null;
  onChange: (value: TimelineValue | null) => void;
}

function fmt(d: string | null): string {
  if (!d) return "";
  const [y, m, day] = d.split("-");
  if (!y || !m || !day) return d;
  return `${day}/${m}`;
}

// Coluna "cronograma": intervalo de datas com barra visual.
export function TimelineCell({ value, onChange }: TimelineCellProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);

  const start = value?.start ?? null;
  const end = value?.end ?? null;
  const hasRange = Boolean(start || end);
  const tip = daysLeftLabel(end ?? start);

  function setRange(next: TimelineValue) {
    if (!next.start && !next.end) onChange(null);
    else onChange(next);
  }

  return (
    <div className="relative h-full">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        title={hasRange && tip ? tip : undefined}
        className="flex h-full w-full items-center justify-center px-2 text-xs"
      >
        {hasRange ? (
          <span className="flex w-full items-center justify-center rounded-full bg-info px-2 py-0.5 font-medium text-white">
            {fmt(start)} – {fmt(end)}
          </span>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 w-56 rounded-lg border border-border bg-card p-3 shadow-lg"
      >
        <label className="mb-2 block text-xs font-medium text-ink-soft">
          Início
          <input
            type="date"
            value={start ?? ""}
            onChange={(e) => setRange({ start: e.target.value || null, end })}
            className="mt-1 w-full rounded border border-border bg-card px-2 py-1 text-sm text-ink outline-none focus:border-primary"
          />
        </label>
        <label className="block text-xs font-medium text-ink-soft">
          Fim
          <input
            type="date"
            value={end ?? ""}
            min={start ?? undefined}
            onChange={(e) => setRange({ start, end: e.target.value || null })}
            className="mt-1 w-full rounded border border-border bg-card px-2 py-1 text-sm text-ink outline-none focus:border-primary"
          />
        </label>
        {hasRange && (
          <button
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
            className="mt-2 flex w-full items-center justify-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-ink-soft hover:bg-surface"
          >
            <X size={12} /> Limpar
          </button>
        )}
      </CellPopover>
    </div>
  );
}
