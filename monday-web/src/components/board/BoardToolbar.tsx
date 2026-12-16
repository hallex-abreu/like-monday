"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Search,
  User,
  Filter,
  ArrowUpDown,
  EyeOff,
  Group,
  ChevronDown,
  Download,
  X,
  Check,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { BoardFull, Column } from "@/lib/types";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/Avatar";
import { cellTokens, EMPTY_TOKEN } from "@/lib/cellValue";
import { useBoardViewStore, type SortColumn } from "@/stores/boardViewStore";
import { useMembersStore } from "@/stores/membersStore";
import { useCanEdit } from "@/lib/permissions";
import { ImportCsvModal } from "./ImportCsvModal";
import { BoardSummaryModal } from "./BoardSummaryModal";

// Colunas que fazem sentido filtrar/agrupar/ordenar (exclui arquivo e doc).
function usableColumns(columns: Column[]) {
  return columns.filter((c) => c.type !== "file" && c.type !== "doc");
}

function distinctTokens(items: BoardFull["items"], col: Column) {
  const m = new Map<string, number>();
  for (const it of items) {
    if (it.parent_id !== 0) continue;
    for (const t of cellTokens(it, col)) m.set(t, (m.get(t) ?? 0) + 1);
  }
  return [...m.entries()].map(([token, count]) => ({ token, count }));
}

// Item da barra: botão + painel suspenso (fecha em clique externo / Esc).
function ToolbarItem({
  icon: Icon,
  label,
  active,
  panelClass,
  children,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  panelClass?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
          active || open
            ? "bg-primary-soft text-primary"
            : "text-ink-soft hover:bg-surface hover:text-ink",
        )}
      >
        <Icon size={16} strokeWidth={1.75} />
        {label}
      </button>
      {open && (
        <div
          className={cn(
            "absolute left-0 top-full z-50 mt-1.5 rounded-lg border border-border bg-card p-3 shadow-xl",
            panelClass,
          )}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

const checkRow =
  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink";

function MiniCheck({ checked }: { checked: boolean }) {
  return (
    <span
      className={cn(
        "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
        checked ? "border-primary bg-primary text-white" : "border-ink-muted/50",
      )}
    >
      {checked && <Check size={12} strokeWidth={3} />}
    </span>
  );
}

export function BoardToolbar({
  board,
  onCreateItem,
  onCreateGroup,
  tableControls = true,
}: {
  board: BoardFull;
  onCreateItem?: () => void;
  onCreateGroup?: () => void;
  // false = versão para Kanban/Calendário/Timeline: só busca, pessoa e filtro
  // (ordenar/ocultar/agrupar/criar são específicos da Tabela).
  tableControls?: boolean;
}) {
  const canEdit = useCanEdit();
  const members = useMembersStore((s) => s.members);
  const fetchMembers = useMembersStore((s) => s.fetch);
  useEffect(() => {
    if (members.length === 0) fetchMembers();
  }, [members.length, fetchMembers]);

  // Rótulo de exibição de um token (resolve id de pessoa para o nome).
  function displayToken(col: Column, token: string): string {
    if (token === EMPTY_TOKEN)
      return col.type === "person" ? "Não atribuído" : "Vazio";
    if (col.type === "person")
      return members.find((m) => String(m.id) === token)?.name ?? token;
    return token;
  }
  const {
    search,
    setSearch,
    sortColumn,
    sortDir,
    setSort,
    hiddenColumnIds,
    toggleHidden,
    filters,
    toggleFilter,
    clearFilters,
    groupByColumnId,
    setGroupBy,
  } = useBoardViewStore();

  const cols = usableColumns(board.columns);
  const personCols = board.columns.filter((c) => c.type === "person");
  const filterCount = Object.keys(filters).length;

  const sortLabel =
    sortColumn === "name"
      ? "Nome"
      : board.columns.find((c) => c.id === sortColumn)?.title;

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const createRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!createOpen) return;
    function onDown(e: MouseEvent) {
      if (!createRef.current?.contains(e.target as Node)) setCreateOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [createOpen]);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-1">
      {/* Criar elemento (botão dividido) */}
      {canEdit && tableControls && (
        <div ref={createRef} className="relative mr-1 flex">
          <button
            onClick={onCreateItem}
            className="rounded-l-md bg-primary px-3 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            Criar elemento
          </button>
          <button
            onClick={() => setCreateOpen((v) => !v)}
            className="flex items-center rounded-r-md border-l border-white/20 bg-primary px-1.5 text-white transition-colors hover:bg-primary-hover"
            aria-label="Mais opções de criação"
          >
            <ChevronDown size={16} />
          </button>
          {createOpen && (
            <div className="absolute left-0 top-full z-50 mt-1.5 w-60 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-xl">
              <button
                className={checkRow}
                onClick={() => {
                  setCreateOpen(false);
                  onCreateGroup?.();
                }}
              >
                <Group size={16} /> Criar grupo de elementos
              </button>
              <button
                className={checkRow}
                onClick={() => {
                  setCreateOpen(false);
                  setImportOpen(true);
                }}
              >
                <Download size={16} /> Importar elementos
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pesquisar */}
      <ToolbarItem icon={Search} label="Pesquisar" active={!!search} panelClass="w-72">
        {() => (
          <div className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 focus-within:border-primary">
            <Search size={15} className="shrink-0 text-ink-muted" />
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar neste quadro"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-muted"
            />
            {search && (
              <button onClick={() => setSearch("")} className="text-ink-muted hover:text-ink">
                <X size={14} />
              </button>
            )}
          </div>
        )}
      </ToolbarItem>

      {/* Pessoa */}
      <ToolbarItem
        icon={User}
        label="Pessoa"
        active={personCols.some((c) => filters[c.id]?.length)}
        panelClass="w-72"
      >
        {() => {
          if (personCols.length === 0)
            return (
              <p className="px-1 py-2 text-[13px] text-ink-muted">
                Nenhuma coluna de pessoa neste quadro.
              </p>
            );
          const col = personCols[0];
          const tokens = distinctTokens(board.items, col);
          const people = tokens.filter((t) => t.token !== EMPTY_TOKEN);
          const unassigned = tokens.find((t) => t.token === EMPTY_TOKEN);
          const sel = filters[col.id] ?? [];
          return (
            <div>
              <p className="mb-3 text-[13px] font-semibold text-ink">
                Filtrar este quadro por responsável
              </p>
              {people.length === 0 ? (
                <p className="px-1 py-2 text-center text-[13px] text-ink-muted">
                  Ninguém foi atribuído para este quadro ainda
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {people.map(({ token, count }) => {
                    const m = members.find((x) => String(x.id) === token);
                    const active = sel.includes(token);
                    return (
                      <button
                        key={token}
                        onClick={() => toggleFilter(col.id, token)}
                        title={`${displayToken(col, token)} (${count})`}
                        className={cn(
                          "relative rounded-full transition-transform hover:scale-105",
                          active && "outline outline-2 outline-primary outline-offset-2 outline-offset-card",
                        )}
                      >
                        <Avatar
                          name={m?.name ?? token}
                          src={m?.photo_url}
                          size="md"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
              {unassigned && (
                <button
                  className={cn(checkRow, "mt-2")}
                  onClick={() => toggleFilter(col.id, EMPTY_TOKEN)}
                >
                  <MiniCheck checked={sel.includes(EMPTY_TOKEN)} />
                  <span className="flex-1 truncate">Não atribuído</span>
                  <span className="text-[11px] tabular-nums text-ink-muted">
                    {unassigned.count}
                  </span>
                </button>
              )}
            </div>
          );
        }}
      </ToolbarItem>

      {/* Filtro */}
      <ToolbarItem
        icon={Filter}
        label="Filtro"
        active={filterCount > 0}
        panelClass="w-[min(680px,calc(100vw-2rem))]"
      >
        {() => (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink">Filtros rápidos</span>
              {filterCount > 0 && (
                <button
                  onClick={clearFilters}
                  className="text-[12px] font-medium text-primary hover:underline"
                >
                  Limpar todos
                </button>
              )}
            </div>
            <div className="flex max-h-80 gap-4 overflow-auto">
              {cols.map((col) => {
                const tokens = distinctTokens(board.items, col);
                const sel = filters[col.id] ?? [];
                return (
                  <div key={col.id} className="min-w-40 shrink-0">
                    <p className="mb-1 truncate text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      {col.title}
                    </p>
                    <div className="flex flex-col gap-0.5">
                      {tokens.map(({ token, count }) => (
                        <button
                          key={token}
                          className={checkRow}
                          onClick={() => toggleFilter(col.id, token)}
                        >
                          <MiniCheck checked={sel.includes(token)} />
                          <span className="flex-1 truncate">
                            {displayToken(col, token)}
                          </span>
                          <span className="text-[11px] tabular-nums text-ink-muted">
                            {count}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </ToolbarItem>

      {/* Ordenar */}
      {tableControls && (
      <ToolbarItem
        icon={ArrowUpDown}
        label={sortColumn ? `Ordenar: ${sortLabel}` : "Ordenar"}
        active={!!sortColumn}
        panelClass="w-72"
      >
        {() => (
          <div>
            <p className="mb-2 text-[13px] font-semibold text-ink">Classificar por</p>
            <div className="flex items-center gap-2">
              <select
                value={sortColumn ?? ""}
                onChange={(e) =>
                  setSort(
                    e.target.value === ""
                      ? null
                      : (e.target.value === "name"
                          ? "name"
                          : Number(e.target.value)) as SortColumn,
                  )
                }
                className="min-w-0 flex-1 rounded-md border border-border bg-surface px-2 py-1.5 text-[13px] text-ink outline-none focus:border-primary"
              >
                <option value="">Escolher coluna</option>
                <option value="name">Nome</option>
                {cols.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <div className="flex shrink-0 overflow-hidden rounded-md border border-border">
                <button
                  onClick={() => setSort(sortColumn, "asc")}
                  className={cn(
                    "px-2 py-1.5 text-[12px]",
                    sortDir === "asc"
                      ? "bg-primary-soft text-primary"
                      : "text-ink-soft hover:bg-surface",
                  )}
                >
                  A→Z
                </button>
                <button
                  onClick={() => setSort(sortColumn, "desc")}
                  className={cn(
                    "border-l border-border px-2 py-1.5 text-[12px]",
                    sortDir === "desc"
                      ? "bg-primary-soft text-primary"
                      : "text-ink-soft hover:bg-surface",
                  )}
                >
                  Z→A
                </button>
              </div>
            </div>
            {sortColumn && (
              <button
                onClick={() => setSort(null)}
                className="mt-2 text-[12px] font-medium text-primary hover:underline"
              >
                Limpar ordenação
              </button>
            )}
          </div>
        )}
      </ToolbarItem>
      )}

      {/* Ocultar */}
      {tableControls && (
      <ToolbarItem
        icon={EyeOff}
        label="Ocultar"
        active={hiddenColumnIds.length > 0}
        panelClass="w-64"
      >
        {() => (
          <div>
            <p className="mb-2 text-[13px] font-semibold text-ink">Exibir colunas</p>
            <div className="flex max-h-72 flex-col gap-0.5 overflow-auto">
              {board.columns.map((col) => {
                const visible = !hiddenColumnIds.includes(col.id);
                return (
                  <button
                    key={col.id}
                    className={checkRow}
                    onClick={() => toggleHidden(col.id)}
                  >
                    <MiniCheck checked={visible} />
                    <span className="flex-1 truncate">{col.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </ToolbarItem>
      )}

      {/* Agrupar por */}
      {tableControls && (
      <ToolbarItem
        icon={Group}
        label="Agrupar por"
        active={groupByColumnId != null}
        panelClass="w-64"
      >
        {(close) => (
          <div>
            <p className="mb-2 text-[13px] font-semibold text-ink">Agrupar por</p>
            <div className="flex flex-col gap-0.5">
              <button
                className={checkRow}
                onClick={() => {
                  setGroupBy(null);
                  close();
                }}
              >
                <MiniCheck checked={groupByColumnId == null} />
                <span className="flex-1 truncate">Grupos do quadro</span>
              </button>
              {cols.map((col) => (
                <button
                  key={col.id}
                  className={checkRow}
                  onClick={() => {
                    setGroupBy(col.id);
                    close();
                  }}
                >
                  <MiniCheck checked={groupByColumnId === col.id} />
                  <span className="flex-1 truncate">{col.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </ToolbarItem>
      )}

      {/* Resumo do board gerado por IA */}
      <button
        onClick={() => setSummaryOpen(true)}
        className={cn(
          "flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
          summaryOpen
            ? "bg-primary-soft text-primary"
            : "text-ink-soft hover:bg-surface hover:text-ink",
        )}
      >
        <Sparkles size={16} strokeWidth={1.75} />
        Resumo IA
      </button>

      {/* atalho para limpar filtros (quando ativos) */}
      {filterCount > 0 && (
        <button
          onClick={clearFilters}
          className="ml-1 flex items-center gap-1 rounded-md px-2 py-1.5 text-[12px] font-medium text-ink-muted transition-colors hover:bg-surface hover:text-danger"
        >
          <X size={14} /> Limpar filtros
        </button>
      )}

      {/* Importação de elementos via CSV */}
      <ImportCsvModal open={importOpen} onClose={() => setImportOpen(false)} />

      {/* Resumo IA: monta só quando aberto — o modal gera o resumo no mount */}
      {summaryOpen && (
        <BoardSummaryModal
          boardId={board.id}
          onClose={() => setSummaryOpen(false)}
        />
      )}

    </div>
  );
}
