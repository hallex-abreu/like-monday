"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GripVertical,
  Palette,
  Settings2,
  Trash2,
  Pencil,
  Check,
  X,
  Plus,
  MoreHorizontal,
} from "lucide-react";
import type { Column, Group, Item } from "@/lib/types";
import { ItemRow } from "./ItemRow";
import { SummaryFooterRow } from "./SummaryFooterRow";
import { DeleteConfirmModal } from "./DeleteConfirmModal";
import { StatusEditor } from "./StatusEditor";
import { CellPopover } from "./cells/CellPopover";
import { Checkbox } from "@/components/ui/Checkbox";
import { useBoardStore } from "@/stores/boardStore";
import { useSelectionStore } from "@/stores/selectionStore";
import { useCanEdit } from "@/lib/permissions";
import { cn } from "@/lib/cn";
import { GROUP_COLORS } from "@/lib/groupColors";

// Tipos de coluna que possuem opções configuráveis (engrenagem).
const OPTION_COLUMN_TYPES = ["status", "priority", "dropdown"];

// Acima deste número de linhas visíveis o grupo passa a virtualizar as linhas.
// Grupos pequenos continuam renderizando tudo — preserva o comportamento atual.
const VIRTUALIZATION_THRESHOLD = 60;
// Altura estimada de uma linha fechada: h-9 (36px) + 1px de borda inferior.
const ROW_ESTIMATE = 37;

function toSentenceCase(str: string) {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

interface GroupSectionProps {
  group: Group;
  columns: Column[];
  items: Item[];
  onAddColumn?: () => void;
  autoEdit?: boolean;
  readOnly?: boolean; // grupos sintéticos (Agrupar por): sem editar grupo/itens
  index?: number; // posição do grupo na lista (para reordenar)
  onReorder?: (srcGroupId: number, targetIndex: number) => void;
  // Retorna o elemento que rola verticalmente (o <main> do app). Necessário
  // para a virtualização de linhas; sem ele, grupos grandes renderizam tudo.
  getScrollElement?: () => HTMLElement | null;
}

export function GroupSection({ group, columns, items, onAddColumn, autoEdit = false, readOnly = false, index, onReorder, getScrollElement }: GroupSectionProps) {
  const { addItem, deleteGroup, moveItem, updateGroup, setGroupCollapsed, reorderColumn, deleteColumn, renameColumn } = useBoardStore();
  const canEdit = useCanEdit();
  const editable = canEdit && !readOnly;
  const [newItem, setNewItem] = useState("");
  const [editingColId, setEditingColId] = useState<number | null>(null);
  const [editingColTitle, setEditingColTitle] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [groupDragOver, setGroupDragOver] = useState(false);
  const reorderable = editable && index !== undefined && !!onReorder;
  // Grupo recém-criado já monta em modo de edição de nome.
  const [isEditingName, setIsEditingName] = useState(autoEdit);
  const [editingName, setEditingName] = useState(group.title);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  // Grupos sintéticos ("Agrupar por", id negativo) não persistem o colapso —
  // usam só estado local e sempre montam expandidos.
  const isSynthetic = readOnly || group.id < 0;
  const [collapsed, setCollapsed] = useState(() => !isSynthetic && group.collapsed);
  // Ressincroniza quando o store muda por fora (ex.: rollback do PATCH) —
  // padrão "derivar estado de props", sem setState dentro de useEffect.
  const [prevCollapsed, setPrevCollapsed] = useState(group.collapsed);
  if (!isSynthetic && group.collapsed !== prevCollapsed) {
    setPrevCollapsed(group.collapsed);
    setCollapsed(group.collapsed);
  }
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [statusEditorCol, setStatusEditorCol] = useState<Column | null>(null);
  const [dragColId, setDragColId] = useState<number | null>(null);
  const [dragOverColId, setDragOverColId] = useState<number | null>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const colorSwatchRef = useRef<HTMLSpanElement>(null);

  // Escuta o evento disparado pela engrenagem do OptionsPopover (célula).
  // Sem este listener, o clique na engrenagem não abre o StatusEditor.
  useEffect(() => {
    function onOpen(e: Event) {
      const detail = (e as CustomEvent<{ columnId: number }>).detail;
      const colId = detail?.columnId;
      const col = columns.find((c) => c.id === colId);
      if (col) setStatusEditorCol(col);
    }
    window.addEventListener("monday:open-options-editor", onOpen);
    return () => window.removeEventListener("monday:open-options-editor", onOpen);
  }, [columns]);

  const gridTemplate = useMemo(() => {
    // Colunas com opções (status/dropdown/priority) ganham largura maior
    // para acomodar múltiplas pílulas sem cobrir o texto da coluna vizinha
    // quando o popover abre.
    const cells = columns
      .map((c) =>
        OPTION_COLUMN_TYPES.includes(c.type) ? "260px" : "150px",
      )
      .join(" ");
    return `300px ${cells} 48px`;
  }, [columns]);

  const topLevel = useMemo(
    () => items.filter((i) => i.parent_id === 0),
    [items],
  );

  // Índice parent_id -> subitens: evita varrer a lista inteira por linha
  // (com milhares de itens o filter por linha ficava O(n²)).
  const childrenByParent = useMemo(() => {
    const map = new Map<number, Item[]>();
    for (const it of items) {
      if (it.parent_id === 0) continue;
      const list = map.get(it.parent_id);
      if (list) list.push(it);
      else map.set(it.parent_id, [it]);
    }
    return map;
  }, [items]);

  // Seleção em massa: checkbox do cabeçalho marca/desmarca todos os itens do grupo.
  const selectedIds = useSelectionStore((s) => s.selectedIds);
  const addSelection = useSelectionStore((s) => s.add);
  const removeSelection = useSelectionStore((s) => s.remove);
  const topLevelIds = topLevel.map((i) => i.id);
  const allSelected =
    topLevelIds.length > 0 && topLevelIds.every((id) => selectedIds.includes(id));
  const someSelected =
    !allSelected && topLevelIds.some((id) => selectedIds.includes(id));

  function toggleSelectAll() {
    if (allSelected) removeSelection(topLevelIds);
    else addSelection(topLevelIds);
  }

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    // Persiste só em grupos reais e com permissão de edição; o store faz a
    // atualização otimista + rollback (o resync acima restaura o local).
    if (!isSynthetic && canEdit) {
      setGroupCollapsed(group.id, next).catch(() => {
        /* erro já notificado via toast pelo store */
      });
    }
  }

  async function handleAdd() {
    const name = newItem.trim();
    if (!name) return;
    setNewItem("");
    await addItem(group.id, name);
  }

  async function handleSaveName() {
    const trimmed = editingName.trim();
    if (!trimmed || trimmed === group.title) {
      setIsEditingName(false);
      setEditingName(group.title);
      return;
    }
    await updateGroup(group.id, trimmed);
    setIsEditingName(false);
  }

  async function handleSaveColName(colId: number, original: string) {
    const trimmed = editingColTitle.trim();
    setEditingColId(null);
    if (trimmed && trimmed !== original) await renameColumn(colId, trimmed);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSaveName();
    }
    if (e.key === "Escape") {
      setIsEditingName(false);
      setEditingName(group.title);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.getData("text/column-id")) return; // ignora drag de coluna
    if (e.dataTransfer.getData("text/group-id")) return; // ignora drag de grupo
    const id = Number(e.dataTransfer.getData("text/item-id"));
    if (id) moveItem(id, group.id, topLevel.length);
  }

  function onGroupDragStart(e: React.DragEvent) {
    e.dataTransfer.setData("text/group-id", String(group.id));
    e.dataTransfer.effectAllowed = "move";
  }

  function onGroupDragOver(e: React.DragEvent) {
    if (!reorderable) return;
    const srcId = e.dataTransfer.types.includes("text/group-id");
    if (!srcId) return; // só destaca quando arrastando outro grupo
    e.preventDefault();
    e.stopPropagation();
    setGroupDragOver(true);
  }

  function onGroupDrop(e: React.DragEvent) {
    if (!reorderable) return;
    const srcId = Number(e.dataTransfer.getData("text/group-id"));
    setGroupDragOver(false);
    if (!srcId || srcId === group.id) return;
    e.preventDefault();
    e.stopPropagation();
    onReorder!(srcId, index!);
  }

  async function handleDeleteGroup() {
    setIsDeleting(true);
    try {
      await deleteGroup(group.id);
      setDeleteModalOpen(false);
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleColorChange(color: string) {
    setShowColorPicker(false);
    await updateGroup(group.id, undefined, color);
  }

  const menuItem =
    "flex w-full items-center gap-2.5 px-3 py-2 text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink";

  return (
    <section className="mb-6">
      <div
        className={cn(
          "group/header relative mb-2 flex items-center gap-1.5 rounded px-1 transition-colors",
          groupDragOver && "before:absolute before:-top-1.5 before:left-0 before:right-0 before:h-0.5 before:rounded-full before:bg-primary",
        )}
        onDragOver={onGroupDragOver}
        onDragLeave={() => setGroupDragOver(false)}
        onDrop={onGroupDrop}
      >
        {reorderable && (
          <button
            type="button"
            draggable
            onDragStart={onGroupDragStart}
            className="flex h-6 w-4 shrink-0 cursor-grab items-center justify-center text-ink-muted transition-all hover:text-ink active:cursor-grabbing"
            title="Arrastar para reordenar grupo"
            aria-label="Reordenar grupo"
          >
            <GripVertical size={14} />
          </button>
        )}
        {editable && (
          <button
            ref={menuBtnRef}
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-muted transition-all hover:bg-surface hover:text-ink",
              menuOpen && "bg-surface",
            )}
            title="Opções do grupo"
            aria-label="Opções do grupo"
          >
            <MoreHorizontal size={16} />
          </button>
        )}

        <button
          type="button"
          onClick={toggleCollapsed}
          className="shrink-0 text-ink-muted/60 hover:text-ink-muted transition-colors"
          aria-label={collapsed ? "Expandir grupo" : "Colapsar grupo"}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
        </button>

        {isEditingName ? (
          <div className="flex flex-1 items-center gap-2 rounded-md border border-primary px-2 py-1 ring-2 ring-primary/20">
            <span
              ref={colorSwatchRef}
              className="h-3.5 w-3.5 shrink-0 cursor-pointer rounded-sm transition-opacity hover:opacity-80"
              style={{ backgroundColor: group.color }}
              onClick={() => setShowColorPicker((v) => !v)}
              title="Alterar cor"
            />
            <input
              autoFocus
              type="text"
              value={editingName}
              onChange={(e) => setEditingName(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={(e) => e.target.select()}
              className="min-w-0 flex-1 bg-transparent text-[18px] font-bold text-ink outline-none"
            />
            <button
              onClick={handleSaveName}
              className="shrink-0 rounded p-0.5 text-ink-muted transition-colors hover:text-primary"
              title="Salvar"
            >
              <Check size={16} />
            </button>
            <button
              onClick={() => { setIsEditingName(false); setEditingName(group.title); }}
              className="shrink-0 rounded p-0.5 text-ink-muted transition-colors hover:text-danger"
              title="Cancelar"
            >
              <X size={16} />
            </button>
          </div>
        ) : (
          <>
            <span
              ref={colorSwatchRef}
              className={cn(
                "h-2.5 w-2.5 shrink-0 rounded-sm transition-opacity",
                editable && "cursor-pointer hover:opacity-80",
              )}
              style={{ backgroundColor: group.color }}
              onClick={() => editable && setShowColorPicker((v) => !v)}
              title="Alterar cor"
            />
            <span
              onClick={() => {
                if (!editable) return;
                setIsEditingName(true);
                setEditingName(group.title);
              }}
              className={cn(
                "truncate rounded px-1 py-0.5 text-[18px] font-bold",
                editable && "cursor-pointer hover:bg-surface",
              )}
              style={{ color: group.color }}
              title={editable ? "Clique para renomear" : undefined}
            >
              {toSentenceCase(group.title)}
            </span>
          </>
        )}

        <span className="flex h-5 min-w-5 items-center justify-center rounded bg-card px-1.5 text-[11px] font-medium tabular-nums text-ink-muted shadow-sm ring-1 ring-border">
          {topLevel.length}
        </span>

        {/* Menu de opções do grupo (kebab) */}
        <CellPopover
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          anchorRef={menuBtnRef}
          popoverId={`group-menu-${group.id}`}
          className="z-50 w-56 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-lg"
        >
          <button
            className={menuItem}
            onClick={() => { setMenuOpen(false); toggleCollapsed(); }}
          >
            {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
            {collapsed ? "Expandir este grupo" : "Comprimir este grupo"}
          </button>
          <button
            className={menuItem}
            onClick={() => { setMenuOpen(false); setIsEditingName(true); setEditingName(group.title); }}
          >
            <Pencil size={15} /> Renomear grupo
          </button>
          <button
            className={menuItem}
            onClick={() => { setMenuOpen(false); setShowColorPicker(true); }}
          >
            <Palette size={15} /> Alterar cor do grupo
          </button>
          <div className="my-1 border-t border-border" />
          <button
            className={cn(menuItem, "hover:text-danger")}
            onClick={() => { setMenuOpen(false); setDeleteModalOpen(true); }}
          >
            <Trash2 size={15} /> Excluir grupo
          </button>
        </CellPopover>

        {/* Seletor de cor do grupo */}
        <CellPopover
          open={showColorPicker}
          onClose={() => setShowColorPicker(false)}
          anchorRef={colorSwatchRef}
          popoverId={`group-color-${group.id}`}
          className="z-50 rounded-lg border border-border bg-card p-3 shadow-lg"
        >
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            Cor do grupo
          </p>
          <div className="flex w-[148px] flex-wrap gap-2">
            {GROUP_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => handleColorChange(c)}
                className="h-6 w-6 rounded-full transition-transform hover:scale-110"
                style={{
                  backgroundColor: c,
                  outline: group.color === c ? `2px solid ${c}` : undefined,
                  outlineOffset: group.color === c ? "2px" : undefined,
                }}
                aria-label={c}
              />
            ))}
          </div>
        </CellPopover>
      </div>

      {!collapsed && (
        <div
          className={cn(
            "overflow-x-auto rounded-md border bg-card transition-colors duration-150",
            dragOver
              ? "border-primary ring-2 ring-primary/20"
              : "border-border",
          )}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <div className="inline-block min-w-full">
            <div
              className="grid border-b border-border bg-surface text-[13px] font-semibold tracking-wide text-ink-muted"
              style={{ gridTemplateColumns: gridTemplate }}
            >
              <div className="sticky left-0 z-20 flex items-center gap-2 bg-surface px-3 py-2 shadow-[1px_0_0_0_var(--border)]">
                {canEdit && topLevel.length > 0 && (
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onChange={toggleSelectAll}
                    aria-label="Selecionar todos os itens do grupo"
                  />
                )}
                Item
              </div>
              {columns.map((col, colIdx) => (
                <div
                  key={col.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/column-id", String(col.id));
                    e.dataTransfer.effectAllowed = "move";
                    setDragColId(col.id);
                  }}
                  onDragEnd={() => { setDragColId(null); setDragOverColId(null); }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (dragColId !== null && dragColId !== col.id) setDragOverColId(col.id);
                  }}
                  onDragLeave={() => setDragOverColId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const srcId = Number(e.dataTransfer.getData("text/column-id"));
                    if (srcId && srcId !== col.id) reorderColumn(srcId, colIdx);
                    setDragColId(null);
                    setDragOverColId(null);
                  }}
                  className={cn(
                    "group/col relative cursor-grab border-l border-border px-3 py-2 text-center select-none transition-colors",
                    dragOverColId === col.id && "bg-primary/10",
                    dragColId === col.id && "opacity-40",
                  )}
                >
                  {editingColId === col.id ? (
                    <input
                      autoFocus
                      value={editingColTitle}
                      onChange={(e) => setEditingColTitle(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={() => handleSaveColName(col.id, col.title)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveColName(col.id, col.title);
                        if (e.key === "Escape") setEditingColId(null);
                      }}
                      className="w-full rounded border border-primary bg-card px-1 py-0.5 text-center text-[13px] font-semibold text-ink outline-none"
                    />
                  ) : (
                    <span
                      onDoubleClick={(e) => {
                        if (!canEdit) return;
                        e.stopPropagation();
                        setEditingColId(col.id);
                        setEditingColTitle(col.title);
                      }}
                      title={canEdit ? "Duplo-clique para renomear" : undefined}
                    >
                      {toSentenceCase(col.title)}
                    </span>
                  )}
                  {canEdit && editingColId !== col.id && (
                    <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                      {OPTION_COLUMN_TYPES.includes(col.type) && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setStatusEditorCol(col); }}
                          className="rounded p-0.5 text-ink-muted/70 transition-colors hover:bg-card hover:text-primary"
                          title="Gerenciar opções (engrenagem)"
                        >
                          <Settings2 size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); deleteColumn(col.id); }}
                        className="rounded p-0.5 text-ink-muted/50 transition-colors hover:bg-card hover:text-danger"
                        title="Excluir coluna"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
              <div className="flex items-center justify-center border-l border-border">
                {editable && (
                  <button
                    type="button"
                    onClick={onAddColumn}
                    className="flex h-6 w-6 items-center justify-center rounded text-ink-muted/70 transition-colors hover:bg-card hover:text-primary"
                    title="Adicionar coluna"
                    aria-label="Adicionar coluna"
                  >
                    <Plus size={16} />
                  </button>
                )}
              </div>
            </div>

            {getScrollElement && topLevel.length > VIRTUALIZATION_THRESHOLD ? (
              <VirtualizedRows
                topLevel={topLevel}
                childrenByParent={childrenByParent}
                columns={columns}
                gridTemplate={gridTemplate}
                groupColor={group.color}
                getScrollElement={getScrollElement}
              />
            ) : (
              topLevel.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  columns={columns}
                  gridTemplate={gridTemplate}
                  groupColor={group.color}
                  subitemCount={childrenByParent.get(item.id)?.length ?? 0}
                  subitems={childrenByParent.get(item.id) ?? []}
                />
              ))
            )}

            {topLevel.length === 0 && (
              <div className="flex items-center justify-center border-b border-dashed border-border/80 py-6 text-[11px] text-ink-muted">
                Arraste itens aqui ou adicione abaixo
              </div>
            )}

            {topLevel.length > 0 && (
              <SummaryFooterRow
                columns={columns}
                items={topLevel}
                gridTemplate={gridTemplate}
              />
            )}

            {editable && (
            <div className="grid bg-card" style={{ gridTemplateColumns: gridTemplate }}>
              <div className="sticky left-0 z-10 flex items-center border-l-4 border-transparent bg-card shadow-[1px_0_0_0_var(--border)]">
                <input
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAdd()}
                  onBlur={handleAdd}
                  placeholder="+ Adicionar item"
                  className="h-9 w-full bg-transparent px-3 text-[13px] text-ink outline-none placeholder:text-ink-muted focus:bg-primary/5"
                />
              </div>
            </div>
            )}
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={deleteModalOpen}
        title={`Excluir grupo "${group.title}"`}
        description={`Você tem certeza que deseja excluir este grupo e todos os ${topLevel.length} item(ns) dentro dele? Esta ação não pode ser desfeita.`}
        onConfirm={handleDeleteGroup}
        onCancel={() => setDeleteModalOpen(false)}
        isLoading={isDeleting}
      />

      {statusEditorCol && (
        <StatusEditor
          column={statusEditorCol}
          onClose={() => setStatusEditorCol(null)}
        />
      )}
    </section>
  );
}

interface VirtualizedRowsProps {
  topLevel: Item[];
  childrenByParent: Map<number, Item[]>;
  columns: Column[];
  gridTemplate: string;
  groupColor: string;
  getScrollElement: () => HTMLElement | null;
}

// Virtualiza as linhas de um grupo grande com @tanstack/react-virtual.
// O scroll é do <main> da página (não do grupo), então usamos `scrollMargin`
// para informar ao virtualizador onde esta lista começa dentro do scroller.
// Cada bloco virtual = linha + subitens expandidos, medido dinamicamente
// via `measureElement` (alturas variáveis).
function VirtualizedRows({
  topLevel,
  childrenByParent,
  columns,
  gridTemplate,
  groupColor,
  getScrollElement,
}: VirtualizedRowsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  // Distância entre o topo da lista e o topo do conteúdo do scroller.
  const [scrollMargin, setScrollMargin] = useState(0);
  // Ids com subitens expandidos vivem aqui (e não no ItemRow) para que a
  // expansão sobreviva quando a linha sai da janela e é desmontada.
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<number>>(
    () => new Set(),
  );

  // Recalcula o deslocamento quando o conteúdo acima muda de altura (grupo
  // acima colapsado, itens adicionados, janela redimensionada...). O setState
  // roda no callback assíncrono do ResizeObserver, nunca direto no efeito.
  useEffect(() => {
    const scrollEl = getScrollElement();
    const listEl = listRef.current;
    if (!scrollEl || !listEl) return;
    const observer = new ResizeObserver(() => {
      const margin = Math.round(
        listEl.getBoundingClientRect().top -
          scrollEl.getBoundingClientRect().top +
          scrollEl.scrollTop,
      );
      setScrollMargin((prev) => (Math.abs(prev - margin) <= 1 ? prev : margin));
    });
    observer.observe(scrollEl);
    // O filho direto do scroller cresce/encolhe quando qualquer coisa acima
    // (ou abaixo) muda — é o gatilho para re-medir o offset desta lista.
    if (scrollEl.firstElementChild) observer.observe(scrollEl.firstElementChild);
    observer.observe(listEl);
    return () => observer.disconnect();
  }, [getScrollElement]);

  const virtualizer = useVirtualizer<HTMLElement, HTMLDivElement>({
    count: topLevel.length,
    getScrollElement,
    estimateSize: () => ROW_ESTIMATE,
    overscan: 10,
    scrollMargin,
    getItemKey: (index) => topLevel[index]?.id ?? index,
  });

  function toggleExpanded(id: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div
      ref={listRef}
      className="relative"
      style={{ height: virtualizer.getTotalSize() }}
    >
      {virtualizer.getVirtualItems().map((vi) => {
        const item = topLevel[vi.index];
        if (!item) return null;
        const subs = childrenByParent.get(item.id) ?? [];
        return (
          <div
            key={vi.key}
            data-index={vi.index}
            ref={virtualizer.measureElement}
            // `top` (sem transform) evita quebrar o `sticky left-0` das
            // células de título em alguns navegadores. O border-b compensa o
            // `last:border-b-0` da última linha interna do bloco.
            className="absolute left-0 w-full border-b border-border"
            style={{ top: vi.start - scrollMargin }}
          >
            <ItemRow
              item={item}
              columns={columns}
              gridTemplate={gridTemplate}
              groupColor={groupColor}
              subitemCount={subs.length}
              subitems={subs}
              expanded={expandedIds.has(item.id)}
              onToggleExpanded={() => toggleExpanded(item.id)}
            />
          </div>
        );
      })}
    </div>
  );
}
