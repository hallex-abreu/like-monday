"use client";

import { useEffect, useRef, useState } from "react";
import { Paperclip, Plus, Trash2, FileText } from "lucide-react";
import { api } from "@/lib/api";
import { useFilesStore } from "@/stores/filesStore";
import type { FileUpload } from "@/lib/types";
import { CellPopover } from "./CellPopover";

interface FileCellProps {
  value: number[] | null;
  onChange: (value: number[] | null) => void;
}

export function FileCell({ value, onChange }: FileCellProps) {
  const ids = Array.isArray(value) ? value : [];
  const idsKey = ids.join(",");
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { byId, ensure, put, remove } = useFilesStore();

  useEffect(() => {
    if (idsKey) ensure(idsKey.split(",").map(Number));
  }, [idsKey, ensure]);

  const files = ids.map((id) => byId[id]).filter(Boolean) as FileUpload[];

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const created = await api.upload<FileUpload>("/uploads", file);
      put(created);
      onChange([...ids, created.id]);
    } finally {
      setUploading(false);
    }
  }

  async function onDelete(id: number) {
    const next = ids.filter((x) => x !== id);
    onChange(next.length ? next : null);
    remove(id);
    try {
      await api.del(`/files/${id}`);
    } catch {
      /* já removido da célula; ignora falha de limpeza */
    }
  }

  return (
    <div className="relative flex h-full items-center justify-center">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        className="flex h-full w-full items-center justify-center gap-1 text-ink-soft hover:bg-primary/5"
      >
        {ids.length ? (
          <span className="flex items-center gap-1 text-xs font-medium text-ink">
            <Paperclip size={13} /> {ids.length}
          </span>
        ) : (
          <Plus size={16} className="text-ink-soft/40" />
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 max-h-72 w-64 overflow-auto rounded-lg border border-border bg-card p-1 shadow-lg"
      >
        {files.map((f) => (
          <div
            key={f.id}
            className="group flex items-center gap-2 rounded px-2 py-1.5 hover:bg-surface"
          >
            <FileText size={14} className="shrink-0 text-ink-muted" />
            <a
              href={f.url}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 flex-1 truncate text-sm text-ink hover:text-primary hover:underline"
              title={f.name}
            >
              {f.name}
            </a>
            <button
              onClick={() => onDelete(f.id)}
              className="shrink-0 text-ink-muted/50 hover:text-danger"
              title="Remover"
              aria-label="Remover arquivo"
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}

        <input ref={fileRef} type="file" className="hidden" onChange={onPick} />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="mt-1 flex w-full items-center justify-center gap-1.5 rounded border border-dashed border-border px-2 py-2 text-xs font-medium text-ink-soft hover:border-primary hover:text-primary disabled:opacity-60"
        >
          <Plus size={13} /> {uploading ? "Enviando…" : "Adicionar arquivo"}
        </button>
      </CellPopover>
    </div>
  );
}
