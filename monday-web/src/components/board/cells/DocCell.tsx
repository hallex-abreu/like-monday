"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, Plus, ExternalLink } from "lucide-react";
import { useBoardStore } from "@/stores/boardStore";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { CellPopover } from "./CellPopover";

interface DocCellProps {
  value: string | null; // id do documento relacionado
  onChange: (value: string | null) => void;
}

export function DocCell({ value, onChange }: DocCellProps) {
  const workspaceId = useBoardStore((s) => s.board?.workspace_id);
  const { workspaces, fetch } = useWorkspaceStore();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (workspaces.length === 0) fetch();
  }, [workspaces.length, fetch]);

  const docs =
    workspaces.find((w) => w.id === workspaceId)?.docs ?? [];
  const selected = docs.find((d) => String(d.id) === value);

  return (
    <div className="relative flex h-full items-center">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        className="flex h-full w-full items-center gap-1.5 px-2 text-[13px] hover:bg-primary/5"
      >
        {selected ? (
          <>
            <FileText size={14} className="shrink-0 text-ink-muted" />
            <span className="truncate text-primary">{selected.title}</span>
          </>
        ) : (
          <Plus size={16} className="mx-auto text-ink-soft/40" />
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 max-h-64 w-56 overflow-auto rounded-lg border border-border bg-card p-1 shadow-lg"
      >
        {selected && (
          <Link
            href={`/docs/${selected.id}`}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-ink-soft hover:bg-surface hover:text-ink"
          >
            <ExternalLink size={14} /> Abrir documento
          </Link>
        )}

        {docs.length === 0 && (
          <p className="px-2 py-3 text-center text-xs text-ink-muted">
            Nenhum documento nesta área de trabalho.
          </p>
        )}

        {docs.map((d) => {
          const active = String(d.id) === value;
          return (
            <button
              key={d.id}
              onClick={() => {
                onChange(String(d.id));
                setOpen(false);
              }}
              className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-surface ${
                active ? "text-primary" : "text-ink"
              }`}
            >
              <FileText size={14} className="shrink-0 text-ink-muted" />
              <span className="truncate">{d.title}</span>
            </button>
          );
        })}

        {selected && (
          <button
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
            className="mt-1 w-full rounded border-t border-border px-2 py-1.5 text-left text-sm text-danger hover:bg-surface"
          >
            Remover
          </button>
        )}
      </CellPopover>
    </div>
  );
}
