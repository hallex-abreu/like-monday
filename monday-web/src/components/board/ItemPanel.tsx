"use client";

import { useEffect, useRef, useState } from "react";
import { X, CornerDownRight, Paperclip, FileText, Trash2, Plus } from "lucide-react";
import { useBoardStore } from "@/stores/boardStore";
import { useMembersStore } from "@/stores/membersStore";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { api } from "@/lib/api";
import { formatCellValue } from "@/lib/formatCellValue";
import { formatRelative } from "@/lib/time";
import { useCanEdit } from "@/lib/permissions";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { CellRenderer } from "./cells/CellRenderer";
import { UpdateEditor } from "./UpdateEditor";
import { UpdateContent } from "./UpdateContent";
import type {
  BoardFull,
  FileUpload,
  Item,
  ItemUpdate,
  ItemActivity,
} from "@/lib/types";

type PanelTab = "updates" | "activity" | "files" | "subitems";

// Seção "Campos": todas as colunas do board, editáveis com as MESMAS células
// da grid (CellRenderer). Rótulo à esquerda, célula à direita.
function ItemFields({ item }: { item: Item }) {
  const board = useBoardStore((s) => s.board);
  const updateItemValue = useBoardStore((s) => s.updateItemValue);

  if (!board || board.columns.length === 0) return null;

  const columns = [...board.columns].sort((a, b) => a.position - b.position);

  return (
    <div className="shrink-0 border-b border-border bg-surface/40">
      <div className="max-h-[40vh] overflow-y-auto px-5 py-3">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
          Campos
        </p>
        <div className="flex flex-col gap-1.5">
          {columns.map((col) => (
            <div
              key={col.id}
              className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-2"
            >
              <span
                className="truncate text-[12px] font-medium text-ink-soft"
                title={col.title}
              >
                {col.title}
              </span>
              <div className="h-9 min-w-0 overflow-hidden rounded-md border border-border bg-card transition-colors focus-within:border-primary hover:border-ink-muted/50">
                <CellRenderer
                  column={col}
                  values={item.values}
                  itemId={item.id}
                  onChange={(value) => updateItemValue(item.id, col.id, value)}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ItemPanel() {
  const board = useBoardStore((s) => s.board);
  const openItemId = useBoardStore((s) => s.openItemId);

  const item = board?.items.find((i) => i.id === openItemId) ?? null;
  if (!board || !openItemId || !item) return null;

  // `key` remonta o conteúdo ao trocar de item: aba, rascunhos e listas sempre
  // começam limpos, sem precisar de resets síncronos dentro de useEffect.
  return <ItemPanelContent key={openItemId} board={board} item={item} />;
}

function ItemPanelContent({ board, item }: { board: BoardFull; item: Item }) {
  const openItem = useBoardStore((s) => s.openItem);
  const addItem = useBoardStore((s) => s.addItem);
  const updateItemName = useBoardStore((s) => s.updateItemName);
  const fetchMembers = useMembersStore((s) => s.fetch);
  const members = useMembersStore((s) => s.members);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const canEdit = useCanEdit();

  const [updates, setUpdates] = useState<ItemUpdate[]>([]);
  const [activities, setActivities] = useState<ItemActivity[]>([]);
  const [files, setFiles] = useState<FileUpload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<File | null>(null);
  const [posting, setPosting] = useState(false);
  const [subName, setSubName] = useState("");
  const [tab, setTab] = useState<PanelTab>("updates");
  // Rascunho do título: null = exibindo; string = editando inline.
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const updateFileRef = useRef<HTMLInputElement>(null);

  const subitems = board.items.filter((i) => i.parent_id === item.id);

  useEffect(() => {
    if (members.length === 0) fetchMembers();
  }, [members.length, fetchMembers]);

  useEffect(() => {
    api
      .get<ItemUpdate[]>(`/boards/${board.id}/items/${item.id}/updates`)
      .then((u) => setUpdates(u ?? []))
      .catch(() => setUpdates([]));
    api
      .get<ItemActivity[]>(`/boards/${board.id}/items/${item.id}/activities`)
      .then((a) => setActivities(a ?? []))
      .catch(() => setActivities([]));
    api
      .get<FileUpload[]>(`/boards/${board.id}/items/${item.id}/files`)
      .then((f) => setFiles(f ?? []))
      .catch(() => setFiles([]));
  }, [board.id, item.id]);

  // Salva o título editado (Enter/blur). Esc apenas descarta o rascunho.
  function commitTitle() {
    if (titleDraft === null) return;
    const name = titleDraft.trim();
    if (name && name !== item.name) updateItemName(item.id, name);
    setTitleDraft(null);
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const created = await api.upload<FileUpload>(
        `/boards/${board.id}/items/${item.id}/files`,
        file,
      );
      setFiles((prev) => [...prev, created]);
    } finally {
      setUploading(false);
    }
  }

  async function deleteFile(fileId: number) {
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    await api.del(`/boards/${board.id}/items/${item.id}/files/${fileId}`);
  }

  async function submitUpdate(bodyJson: string) {
    if (!bodyJson && !pending) return;
    const file = pending;
    setPosting(true);
    try {
      // Sobe o anexo no mesmo endpoint de arquivos do item — assim ele aparece
      // na aba "Arquivos" automaticamente — e vincula o id ao update.
      let fileId: number | undefined;
      if (file) {
        const f = await api.upload<FileUpload>(
          `/boards/${board.id}/items/${item.id}/files`,
          file,
        );
        setFiles((prev) => [...prev, f]);
        fileId = f.id;
      }
      const created = await api.post<ItemUpdate>(
        `/boards/${board.id}/items/${item.id}/updates`,
        { body: bodyJson, file_id: fileId },
      );
      setUpdates((u) => [created, ...u]);
      setPending(null);
    } finally {
      setPosting(false);
    }
  }

  async function addSubitem() {
    const name = subName.trim();
    if (!name) return;
    setSubName("");
    await addItem(item.group_id, name, item.id);
  }

  function resolveValue(columnType: string, raw: string): string {
    if (!raw) return "—";
    const ws = workspaces.find((w) => w.id === board.workspace_id);
    return formatCellValue(raw, columnType, {
      members,
      docs: ws?.docs ?? [],
    });
  }

  // Compõe a frase legível do evento (estilo monday Activity Log).
  function describe(a: ItemActivity): string {
    switch (a.action) {
      case "created":
        return a.new_value.startsWith("duplicado de")
          ? `duplicou o item (${a.new_value})`
          : "criou o item";
      case "name_changed":
        return `renomeou de "${a.old_value}" para "${a.new_value}"`;
      case "moved":
        return `moveu para ${a.new_value || "outro grupo"}`;
      case "value_changed": {
        if (!a.old_value)
          return `definiu ${a.field} como ${resolveValue(a.column_type, a.new_value)}`;
        if (!a.new_value) return `limpou ${a.field}`;
        return `alterou ${a.field} de ${resolveValue(a.column_type, a.old_value)} para ${resolveValue(a.column_type, a.new_value)}`;
      }
      default:
        return "atualizou o item";
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30" onClick={() => openItem(null)} />
      <aside className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col bg-card shadow-2xl">

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 flex-1">
            {item.parent_id !== 0 && (
              <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-ink-muted">
                <CornerDownRight size={11} /> Subitem
              </span>
            )}
            {titleDraft === null ? (
              <h2
                onClick={() => canEdit && setTitleDraft(item.name)}
                title={canEdit ? "Clique para editar" : undefined}
                className={`-mx-1 truncate rounded-md px-1 text-lg font-semibold text-ink ${
                  canEdit ? "cursor-text transition-colors hover:bg-surface" : ""
                }`}
              >
                {item.name}
              </h2>
            ) : (
              <input
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitTitle();
                  else if (e.key === "Escape") setTitleDraft(null);
                }}
                onBlur={commitTitle}
                aria-label="Nome do item"
                className="-mx-1 w-full rounded-md border border-primary bg-transparent px-1 text-lg font-semibold text-ink outline-none ring-1 ring-primary/30"
              />
            )}
          </div>
          <button
            onClick={() => openItem(null)}
            className="mt-0.5 shrink-0 rounded-md p-1 text-ink-soft transition-colors hover:bg-surface hover:text-ink"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Campos editáveis (mesmas células da grid) */}
        <ItemFields item={item} />

        {/* Tabs */}
        <div className="flex gap-1 border-b border-border px-3">
          {(["updates", "activity", "files", ...(item.parent_id === 0 ? ["subitems"] : [])] as PanelTab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                tab === t
                  ? "border-primary text-primary"
                  : "border-transparent text-ink-soft hover:text-ink"
              }`}
            >
              {t === "updates"
                ? "Atualizações"
                : t === "activity"
                  ? "Atividade"
                  : t === "files"
                    ? `Arquivos (${files.length})`
                    : `Subitens (${subitems.length})`}
            </button>
          ))}
        </div>

        {tab === "updates" ? (
          <div key="updates" className="flex flex-1 flex-col overflow-hidden">
            <div className="border-b border-border p-4">
              <input
                ref={updateFileRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  e.target.value = "";
                  setPending(f);
                }}
              />
              <UpdateEditor
                members={members}
                posting={posting}
                pendingFileName={pending?.name ?? null}
                onPickFile={() => updateFileRef.current?.click()}
                onRemovePending={() => setPending(null)}
                onSubmit={submitUpdate}
              />
            </div>
            <div className="flex-1 overflow-auto p-4">
              {updates.length === 0 ? (
                <p className="text-center text-sm text-ink-soft">
                  Nenhuma atualização ainda.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {updates.map((u) => (
                    <li key={u.id} className="rounded-lg border border-border p-3">
                      <div className="mb-1 flex items-center gap-2">
                        <Avatar name={u.author_name || "?"} size="sm" />
                        <span className="text-sm font-medium text-ink">{u.author_name}</span>
                        <span className="text-xs text-ink-soft">
                          {new Date(u.created_at).toLocaleString("pt-BR")}
                        </span>
                      </div>
                      {u.body && <UpdateContent body={u.body} />}
                      {u.file_id && u.file_url ? (
                        <a
                          href={u.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-ink hover:border-primary hover:text-primary"
                          title={u.file_name}
                        >
                          <FileText size={15} className="shrink-0 text-ink-muted" />
                          <span className="min-w-0 flex-1 truncate hover:underline">
                            {u.file_name || "Arquivo"}
                          </span>
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : tab === "activity" ? (
          <div key="activity" className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-auto p-4">
              {activities.length === 0 ? (
                <p className="text-center text-sm text-ink-soft">
                  Nenhuma atividade registrada ainda.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {activities.map((a) => (
                    <li key={a.id} className="flex items-start gap-2.5">
                      <Avatar name={a.author_name || "?"} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] leading-snug text-ink">
                          <span className="font-medium">{a.author_name || "Alguém"}</span>{" "}
                          {describe(a)}
                        </p>
                        <span className="text-[11px] text-ink-soft">
                          {formatRelative(a.created_at)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : tab === "files" ? (
          <div key="files" className="flex flex-1 flex-col overflow-hidden">
            <div className="border-b border-border p-4">
              <input ref={fileRef} type="file" className="hidden" onChange={onPickFile} />
              <Button
                size="sm"
                fullWidth
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <Plus size={14} /> {uploading ? "Enviando…" : "Adicionar arquivo"}
              </Button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              {files.length === 0 ? (
                <p className="flex flex-col items-center gap-2 py-6 text-center text-sm text-ink-soft">
                  <Paperclip size={20} className="text-ink-soft/40" />
                  Nenhum arquivo anexado.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {files.map((f) => (
                    <li
                      key={f.id}
                      className="group flex items-center gap-2 rounded-lg border border-border px-3 py-2"
                    >
                      <FileText size={15} className="shrink-0 text-ink-muted" />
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
                        onClick={() => deleteFile(f.id)}
                        className="shrink-0 text-ink-muted/50 hover:text-danger"
                        title="Remover"
                        aria-label="Remover arquivo"
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div key="subitems" className="flex flex-1 flex-col overflow-hidden">
            <div className="flex gap-2 border-b border-border p-4">
              <input
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addSubitem()}
                placeholder="Novo subitem"
                className="h-9 flex-1 rounded-lg border border-border px-3 text-sm outline-none focus:border-primary"
              />
              <Button size="sm" onClick={addSubitem}>Adicionar</Button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              {subitems.length === 0 ? (
                <p className="text-center text-sm text-ink-soft">Nenhum subitem.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {subitems.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-ink"
                    >
                      <CornerDownRight size={14} className="text-ink-soft" />
                      {s.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
