"use client";

// View "Arquivos": lista todos os arquivos do quadro — anexos dos itens
// (GET /boards/:id/files) + arquivos das colunas do tipo "file".

import { useEffect, useMemo, useState } from "react";
import { FileText, Image as ImageIcon, Paperclip, Download } from "lucide-react";
import type { BoardFull, FileUpload } from "@/lib/types";
import { api } from "@/lib/api";
import { useBoardStore } from "@/stores/boardStore";
import { useFilesStore } from "@/stores/filesStore";
import { Card } from "@/components/ui/Card";

function formatSize(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function FilesView({ board }: { board: BoardFull }) {
  const openItem = useBoardStore((s) => s.openItem);
  const filesById = useFilesStore((s) => s.byId);
  const ensureFiles = useFilesStore((s) => s.ensure);
  // null = carregando anexos.
  const [attachments, setAttachments] = useState<FileUpload[] | null>(null);

  // Anexos dos itens do board.
  useEffect(() => {
    let alive = true;
    api
      .get<FileUpload[]>(`/boards/${board.id}/files`)
      .then((list) => {
        if (alive) setAttachments(list ?? []);
      })
      .catch(() => {
        if (alive) setAttachments([]);
      });
    return () => {
      alive = false;
    };
  }, [board.id]);

  // Ids das colunas de arquivo → resolve metadados via cache do filesStore.
  const columnFileIds = useMemo(() => {
    const fileCols = board.columns.filter((c) => c.type === "file");
    const ids: number[] = [];
    for (const item of board.items) {
      for (const col of fileCols) {
        const v = item.values[String(col.id)];
        if (Array.isArray(v)) {
          for (const id of v) {
            const n = Number(id);
            if (!Number.isNaN(n)) ids.push(n);
          }
        }
      }
    }
    return ids;
  }, [board.columns, board.items]);

  useEffect(() => {
    if (columnFileIds.length > 0) ensureFiles(columnFileIds);
  }, [columnFileIds, ensureFiles]);

  const itemNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const i of board.items) map.set(i.id, i.name);
    return map;
  }, [board.items]);

  // Junta anexos + arquivos de coluna, sem duplicar ids.
  const all = useMemo(() => {
    const seen = new Set<number>();
    const list: FileUpload[] = [];
    for (const f of attachments ?? []) {
      if (!seen.has(f.id)) {
        seen.add(f.id);
        list.push(f);
      }
    }
    for (const id of columnFileIds) {
      const f = filesById[id];
      if (f && !seen.has(f.id)) {
        seen.add(f.id);
        list.push(f);
      }
    }
    return list.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }, [attachments, columnFileIds, filesById]);

  if (attachments === null) {
    return (
      <Card className="p-8 text-center text-sm text-ink-soft">Carregando…</Card>
    );
  }

  if (all.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border/80 bg-card py-14 text-center">
        <Paperclip size={22} className="text-ink-muted" />
        <p className="text-[13px] text-ink-muted">
          Nenhum arquivo neste quadro ainda. Anexe arquivos aos elementos ou use
          uma coluna de arquivo.
        </p>
      </div>
    );
  }

  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full min-w-[640px] text-left">
        <thead>
          <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            <th className="px-4 py-2.5">Arquivo</th>
            <th className="px-4 py-2.5">Elemento</th>
            <th className="px-4 py-2.5">Tamanho</th>
            <th className="px-4 py-2.5">Enviado em</th>
            <th className="px-4 py-2.5 text-right" />
          </tr>
        </thead>
        <tbody>
          {all.map((f) => {
            const isImage = f.mime_type?.startsWith("image/");
            const Icon = isImage ? ImageIcon : FileText;
            const itemName = f.item_id > 0 ? itemNameById.get(f.item_id) : null;
            return (
              <tr
                key={f.id}
                className="border-b border-border text-[13px] last:border-b-0"
              >
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-2.5">
                    {isImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={f.url}
                        alt=""
                        className="h-8 w-8 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-surface">
                        <Icon size={15} className="text-ink-muted" />
                      </span>
                    )}
                    <span className="truncate font-medium text-ink">{f.name}</span>
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  {itemName ? (
                    <button
                      onClick={() => openItem(f.item_id)}
                      className="truncate text-primary hover:underline"
                    >
                      {itemName}
                    </button>
                  ) : (
                    <span className="text-ink-muted">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-ink-soft">
                  {formatSize(f.size)}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-ink-soft">
                  {formatDate(f.created_at)}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline"
                  >
                    <Download size={13} /> Abrir
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
