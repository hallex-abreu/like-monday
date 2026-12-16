"use client";

import { useEffect, useRef, useState } from "react";
import { Link2, ExternalLink, X, Loader2, ChevronDown, ChevronRight, Search, ArrowLeft, Paperclip, FileText } from "lucide-react";
import { CellPopover } from "./CellPopover";
import { Checkbox } from "@/components/ui/Checkbox";
import { api } from "@/lib/api";
import { useBoardStore } from "@/stores/boardStore";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { useMembersStore } from "@/stores/membersStore";
import { useFilesStore } from "@/stores/filesStore";
import { formatCellValue } from "@/lib/formatCellValue";
import type { BoardFull, Employee, FileUpload } from "@/lib/types";

// Espelho persistido na célula. Adicionado `mirror_columns` (lista de IDs de
// colunas do BOARD ORIGEM a refletir); default [] = nada espelhado. O backend
// armazena Item.Values como JSON livre, então nenhum campo aqui é validado.
interface MirrorLink {
  source_board_id: number;
  source_item_id: number;
  mirror_columns: number[];
}

interface ConnectCellProps {
  value: string | null;
  onChange: (value: string | null) => void;
  currentBoardId?: number;
}

// Estágios do popover de gestão. "linked" = link já salvo, oferece Editar/Remover.
type ManageStage = "board" | "item" | "columns" | "linked";

// Tipos espelháveis. `doc` exige URL de documento e fica fora do escopo;
// `connect_boards` é excluído para evitar recursão. O resto (incluindo file)
// vira só label/value no viewer — file renderiza lista de anexos.
const MIRROR_OK = new Set([
  "text", "status", "person", "date", "number", "dropdown", "priority",
  "confirmation", "phone", "email", "link", "country", "rating", "hour", "timeline",
  "file",
]);

function isMirrorable(type: string): boolean {
  return MIRROR_OK.has(type);
}

export function ConnectCell({ value, onChange, currentBoardId }: ConnectCellProps) {
  const [open, setOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const chevronRef = useRef<HTMLButtonElement>(null);

  const activeBoardId = useBoardStore((s) => s.board?.id ?? null);
  const boardId = currentBoardId ?? activeBoardId ?? 0;

  // Decode do vínculo atual — normaliza JSON legado (sem mirror_columns) para [].
  const link: MirrorLink | null = (() => {
    if (!value) return null;
    try {
      const parsed = JSON.parse(value) as Partial<MirrorLink>;
      return {
        source_board_id: Number(parsed.source_board_id) || 0,
        source_item_id: Number(parsed.source_item_id) || 0,
        mirror_columns: Array.isArray(parsed.mirror_columns)
          ? parsed.mirror_columns.filter((n) => Number.isFinite(n))
          : [],
      };
    } catch {
      return null;
    }
  })();

  // Controle de sub-tela do popover de gestão.
  const [stage, setStage] = useState<ManageStage>(link ? "linked" : "board");
  const [pickedItemId, setPickedItemId] = useState<number | null>(
    link?.source_item_id ?? null,
  );
  const [pickedColumns, setPickedColumns] = useState<Set<number>>(
    () => new Set(link?.mirror_columns ?? []),
  );

  // Listagem de boards disponíveis para origem.
  const [boards, setBoards] = useState<{ id: number; name: string }[]>([]);
  const [selectedBoard, setSelectedBoard] = useState<number | null>(
    link?.source_board_id ?? null,
  );

  // Itens do board selecionado / selecionado para mirror.
  const [items, setItems] = useState<{ id: number; name: string }[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [search, setSearch] = useState("");

  // Cache do board origem completo (com columns e items[*].values). Usado tanto
  // para preencher o checkbox de colunas quanto para o viewer read-only.
  const [sourceBoard, setSourceBoard] = useState<BoardFull | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);
  const [loadingColumns, setLoadingColumns] = useState(false);

  const members = useMembersStore((s) => s.members);
  const fetchMembers = useMembersStore((s) => s.fetch);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const filesById = useFilesStore((s) => s.byId);
  const ensureFiles = useFilesStore((s) => s.ensure);

  useEffect(() => {
    if (members.length === 0) fetchMembers();
  }, [members.length, fetchMembers]);

  // Carrega lista de boards via /workspaces; exclui o board atual.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await api.get<{ boards?: { id: number; name: string }[] }[]>(
          "/workspaces",
        );
        if (cancelled) return;
        const flat: { id: number; name: string }[] = [];
        for (const ws of list ?? []) {
          for (const b of ws.boards ?? []) flat.push(b);
        }
        setBoards(flat.filter((b) => b.id !== boardId));
      } catch {
        setBoards([]);
      }
    })();
    return () => { cancelled = true; };
  }, [open, boardId]);

  // Carrega itens do board selecionado (estágio "item").
  useEffect(() => {
    if (!open || stage !== "item" || !selectedBoard) { setItems([]); return; }
    let cancelled = false;
    setLoadingItems(true);
    (async () => {
      try {
        const board = await api.get<{ items: { id: number; name: string }[] }>(
          `/boards/${selectedBoard}`,
        );
        if (cancelled) return;
        setItems(board?.items ?? []);
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoadingItems(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, stage, selectedBoard]);

  // Carrega board origem completo (com columns + values) para popular checkbox
  // e o viewer read-only. Disparado quando há link salvo OU quando entramos no
  // estágio "columns" após escolher um item em fluxo novo.
  useEffect(() => {
    const targetBoard = selectedBoard ?? link?.source_board_id ?? null;
    if (!targetBoard) { setSourceBoard(null); return; }
    let cancelled = false;
    setLoadingSource(true);
    setLoadingColumns(true);
    (async () => {
      try {
        const board = await api.get<BoardFull>(`/boards/${targetBoard}`);
        if (cancelled) return;
        setSourceBoard(board ?? null);
      } catch {
        if (!cancelled) setSourceBoard(null);
      } finally {
        if (!cancelled) {
          setLoadingSource(false);
          setLoadingColumns(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [selectedBoard, link?.source_board_id]);

  // Resolve o item origem (do cache do board) e o nome para o header.
  const sourceItem = sourceBoard?.items.find(
    (i) => i.id === (link?.source_item_id ?? pickedItemId ?? -1),
  ) ?? null;
  const originName = link ? (sourceItem?.name ?? "(item removido)") : null;
  const mirrorableColumns = (sourceBoard?.columns ?? []).filter((c) =>
    isMirrorable(c.type),
  );

  // Para colunas `file` espelhadas, hidrata os metadados dos arquivos
  // referenciados (id → {name,url}) sob demanda. O store é global, então o
  // custo é só na primeira vez que cada id aparece em qualquer parte do app.
  useEffect(() => {
    if (!sourceItem || !link) return;
    const fileIds: number[] = [];
    for (const c of mirrorableColumns) {
      if (!link.mirror_columns.includes(c.id)) continue;
      if (c.type !== "file") continue;
      const raw = sourceItem.values?.[String(c.id)];
      const arr = Array.isArray(raw) ? raw : [];
      for (const id of arr) {
        const n = Number(id);
        if (Number.isFinite(n) && !filesById[n]) fileIds.push(n);
      }
    }
    if (fileIds.length) ensureFiles(fileIds);
    // filesById/ensureFiles vêm do store; intencionalmente omitidos do deps
    // para reusar leitura cacheada sem loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceItem, link?.mirror_columns?.join(","), JSON.stringify(mirrorableColumns.map((c) => c.id))]);

  function apply(itemId: number, columns: number[]) {
    if (!selectedBoard && !link?.source_board_id) return;
    const board = selectedBoard ?? link?.source_board_id ?? 0;
    if (!board) return;
    const payload: MirrorLink = {
      source_board_id: board,
      source_item_id: itemId,
      mirror_columns: columns,
    };
    onChange(JSON.stringify(payload));
    setOpen(false);
    setDisplayOpen(false);
    setStage("linked");
    setPickedItemId(itemId);
    setPickedColumns(new Set(columns));
  }

  function setColumnsOnly(ids: number[]) {
    if (!link) return;
    const payload: MirrorLink = {
      ...link,
      mirror_columns: ids,
    };
    onChange(JSON.stringify(payload));
    setPickedColumns(new Set(ids));
  }

  function remove() {
    onChange(null);
    setOpen(false);
    setDisplayOpen(false);
    setStage("board");
    setSelectedBoard(null);
    setPickedItemId(null);
    setPickedColumns(new Set());
    setSourceBoard(null);
  }

  function togglePickedColumn(id: number) {
    setPickedColumns((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearPickedColumns() {
    setPickedColumns(new Set());
  }

  function openManageAtColumns() {
    if (!link) return;
    setSelectedBoard(link.source_board_id);
    setPickedItemId(link.source_item_id);
    setPickedColumns(new Set(link.mirror_columns));
    setStage("columns");
    setOpen(true);
  }

  function resetStage() {
    setStage(link ? "linked" : "board");
    setSelectedBoard(link?.source_board_id ?? null);
    setPickedItemId(link?.source_item_id ?? null);
    setPickedColumns(new Set(link?.mirror_columns ?? []));
  }

  function closeManage() {
    setOpen(false);
    // Restaura o estado coerente com o link atual.
    resetStage();
  }

  const filteredItems = items.filter((i) =>
    !search.trim() || i.name.toLowerCase().includes(search.toLowerCase()),
  );

  // Lookup helpers para o viewer read-only.
  const ctx = {
    members: members as unknown as Employee[],
    docs: workspaces.find((w) => w.id === sourceBoard?.workspace_id)?.docs ?? [],
  };

  const mirrored = mirrorableColumns.filter((c) =>
    link?.mirror_columns.includes(c.id),
  );

  return (
    <div className="relative flex h-full w-full items-center">
      <button
        ref={anchorRef}
        onClick={() => {
          setDisplayOpen(false);
          setOpen((v) => !v);
        }}
        className="flex h-full min-w-0 flex-1 items-center justify-center gap-1 px-2 text-xs text-ink-soft hover:bg-primary/5"
        title="Vincular item de outro board"
      >
        {link ? (
          <span className="flex items-center gap-1 truncate text-primary">
            <Link2 size={12} className="shrink-0" />
            <span className="truncate">{originName ?? "(carregando…)"}</span>
          </span>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </button>

      {link && (
        <button
          ref={chevronRef}
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
            setDisplayOpen((v) => !v);
          }}
          className="flex h-full shrink-0 items-center justify-center px-1.5 text-ink-muted hover:bg-primary/5 hover:text-primary"
          title={displayOpen ? "Ocultar detalhes" : "Mostrar detalhes"}
          aria-label="Mostrar detalhes do vínculo"
        >
          {displayOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
      )}

      {/* Popover de gestão */}
      <CellPopover
        open={open}
        onClose={closeManage}
        anchorRef={anchorRef}
        className="z-50 w-80 rounded-lg border border-border bg-card p-3 shadow-lg"
      >
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            {stage === "linked" ? "Vínculo" : "Vincular item"}
          </p>
          {(stage === "item" || stage === "columns") && (
            <button
              onClick={() => {
                if (stage === "columns") {
                  // Volta para o estágio "item" mantendo o board selecionado.
                  setStage("item");
                } else {
                  // Estava criando novo link: volta para board select.
                  setStage("board");
                  setSelectedBoard(null);
                }
              }}
              className="flex items-center gap-1 text-[11px] text-ink-soft hover:text-ink"
            >
              <ArrowLeft size={11} /> Voltar
            </button>
          )}
        </div>

        {stage === "linked" && link ? (
          <div className="space-y-2">
            <p className="text-[13px] text-ink">
              <span className="font-semibold">{originName ?? "(carregando…)"}</span>
              <span className="ml-1 text-[11px] text-ink-muted">
                {link.mirror_columns.length === 0
                  ? "nenhuma coluna espelhada"
                  : `${link.mirror_columns.length} coluna${link.mirror_columns.length === 1 ? "" : "s"} espelhada${link.mirror_columns.length === 1 ? "" : "s"}`}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={openManageAtColumns}
                className="flex flex-1 items-center justify-center gap-1 rounded border border-border bg-card px-2 py-1.5 text-[12px] text-ink hover:bg-surface"
              >
                Editar colunas espelhadas
              </button>
              <a
                href={`/boards/${link.source_board_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1 rounded border border-border bg-card px-2 py-1.5 text-[12px] text-primary hover:bg-surface"
                title="Abrir board origem"
              >
                <ExternalLink size={12} />
              </a>
              <button
                onClick={remove}
                className="flex items-center gap-1 rounded px-2 py-1.5 text-[12px] text-danger hover:bg-surface"
                title="Remover vínculo"
              >
                <X size={12} />
              </button>
            </div>
            <p className="text-[11px] text-ink-muted">
              O vínculo é unidirecional e read-only no destino.
            </p>
          </div>
        ) : stage === "board" ? (
          <div className="space-y-2">
            <select
              value={selectedBoard ?? ""}
              onChange={(e) => {
                const v = Number(e.target.value) || null;
                setSelectedBoard(v);
                if (v) {
                  setStage("item");
                  setSearch("");
                }
              }}
              className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
            >
              <option value="">Selecione o board de origem…</option>
              {boards.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <p className="text-[11px] text-ink-muted">
              Escolha o board que contém o item que esta célula deve espelhar.
            </p>
          </div>
        ) : stage === "item" ? (
          <div className="space-y-2">
            <div className="relative">
              <Search
                size={12}
                className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="text"
                placeholder="Buscar item…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded border border-border bg-surface pl-7 pr-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
                autoFocus
              />
            </div>
            <div className="max-h-40 overflow-auto rounded border border-border">
              {loadingItems ? (
                <div className="flex items-center justify-center gap-1 px-2 py-3 text-[12px] text-ink-muted">
                  <Loader2 size={12} className="animate-spin" /> Carregando itens…
                </div>
              ) : filteredItems.length === 0 ? (
                <p className="px-2 py-2 text-[12px] text-ink-muted">
                  Nenhum item encontrado.
                </p>
              ) : (
                filteredItems.map((i) => (
                  <button
                    key={i.id}
                    onClick={() => {
                      setPickedItemId(i.id);
                      setPickedColumns(new Set());
                      setStage("columns");
                    }}
                    className="block w-full truncate px-2 py-1.5 text-left text-[12px] text-ink hover:bg-surface"
                  >
                    {i.name}
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          // stage === "columns"
          <div className="space-y-2">
            <p className="text-[12px] text-ink-soft">
              Quais colunas do item <strong>{sourceItem?.name ?? "—"}</strong> espelhar?
            </p>
            <div className="max-h-44 overflow-auto rounded border border-border bg-surface">
              {loadingSource || loadingColumns ? (
                <div className="flex items-center justify-center gap-1 px-2 py-3 text-[12px] text-ink-muted">
                  <Loader2 size={12} className="animate-spin" /> Carregando colunas…
                </div>
              ) : mirrorableColumns.length === 0 ? (
                <p className="px-2 py-2 text-[12px] text-ink-muted">
                  Este board não tem colunas espelháveis.
                </p>
              ) : (
                mirrorableColumns.map((c) => {
                  const checked = pickedColumns.has(c.id);
                  return (
                    <label
                      key={c.id}
                      className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-[12px] text-ink hover:bg-card"
                    >
                      <Checkbox
                        checked={checked}
                        onChange={() => togglePickedColumn(c.id)}
                        aria-label={`Espelhar coluna ${c.title}`}
                      />
                      <span className="flex-1 truncate">{c.title}</span>
                      <span className="shrink-0 text-[10px] uppercase text-ink-muted">
                        {c.type}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={clearPickedColumns}
                disabled={pickedColumns.size === 0}
                className="text-[12px] text-ink-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                Limpar seleção
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={closeManage}
                  className="rounded border border-border px-3 py-1.5 text-[12px] text-ink hover:bg-surface"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (link) {
                      // Editando colunas de vínculo existente: atualiza só colunas.
                      setColumnsOnly(Array.from(pickedColumns));
                      setOpen(false);
                    } else if (pickedItemId) {
                      // Criando novo vínculo: usa apply() com pickedItemId.
                      apply(pickedItemId, Array.from(pickedColumns));
                    }
                  }}
                  disabled={!link && !pickedItemId}
                  className="rounded bg-primary px-3 py-1.5 text-[12px] font-medium text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Salvar
                </button>
              </div>
            </div>
          </div>
        )}
      </CellPopover>

      {/* Popover read-only: visualização dos valores das colunas espelhadas */}
      {link && (
        <CellPopover
          open={displayOpen}
          onClose={() => setDisplayOpen(false)}
          anchorRef={chevronRef}
          className="z-50 w-72 rounded-lg border border-border bg-card p-3 shadow-lg"
        >
          <p className="mb-2 truncate text-[12px] font-semibold text-ink">
            {originName ?? "(item removido)"}
          </p>
          {mirrored.length === 0 ? (
            <div className="space-y-2">
              <p className="text-[12px] text-ink-muted">
                Nenhuma coluna espelhada. Clique em "Configurar" para escolher quais colunas exibir.
              </p>
              <button
                onClick={() => {
                  setDisplayOpen(false);
                  openManageAtColumns();
                }}
                className="rounded bg-primary px-2 py-1 text-[12px] font-medium text-white hover:bg-primary/90"
              >
                Configurar colunas
              </button>
            </div>
          ) : (
            <dl className="space-y-1.5">
              {mirrored.map((c) => {
                const raw = sourceItem?.values?.[String(c.id)];
                return (
                  <div key={c.id} className="flex items-baseline justify-between gap-2 border-b border-border/40 pb-1 last:border-b-0">
                    <dt className="text-[11px] uppercase tracking-wide text-ink-muted">
                      {c.title}
                    </dt>
                    <dd className="max-w-[60%] text-right text-[12px] text-ink">
                      {c.type === "file" ? (
                        <MirroredFiles raw={raw} filesById={filesById} />
                      ) : (
                        <span className="truncate" title={String(raw ?? "")}>
                          {formatCellValue(raw, c.type, ctx) || <span className="text-ink-muted">—</span>}
                        </span>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
          <div className="mt-3 flex justify-end">
            <a
              href={`/boards/${link.source_board_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-[11px] text-primary hover:underline"
            >
              <ExternalLink size={11} /> Abrir board origem
            </a>
          </div>
        </CellPopover>
      )}
    </div>
  );
}

// Renderiza os arquivos anexados de uma coluna `file` espelhada. Lista
// compacta: cada anexo vira um link de download (target _blank) com ícone.
// Quando o metadata ainda não chegou do store, mostra "Carregando…" sem
// quebrar o layout.
function MirroredFiles({
  raw,
  filesById,
}: {
  raw: unknown;
  filesById: Record<number, FileUpload>;
}) {
  const ids = Array.isArray(raw) ? raw.filter((x) => Number.isFinite(x)) : [];
  if (ids.length === 0) {
    return <span className="text-ink-muted">—</span>;
  }
  return (
    <ul className="flex flex-col items-end gap-0.5">
      {ids.map((id) => {
        const f = filesById[Number(id)];
        return (
          <li key={id} className="flex max-w-full items-center gap-1">
            <FileText size={11} className="shrink-0 text-ink-muted" />
            {f ? (
              <a
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-primary hover:underline"
                title={f.name}
              >
                {f.name}
              </a>
            ) : (
              <span className="text-ink-muted">Carregando…</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
