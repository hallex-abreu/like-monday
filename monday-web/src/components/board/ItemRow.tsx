"use client";

import { useState } from "react";
import { GripVertical, MessageSquare, CornerDownRight, Trash2, ChevronDown, ChevronRight, CopyPlus } from "lucide-react";
import type { Column, Item } from "@/lib/types";
import { CellRenderer } from "./cells/CellRenderer";
import { DeleteConfirmModal } from "./DeleteConfirmModal";
import { Checkbox } from "@/components/ui/Checkbox";
import { useBoardStore } from "@/stores/boardStore";
import { useSelectionStore } from "@/stores/selectionStore";
import { useCanEdit } from "@/lib/permissions";
import { cn } from "@/lib/cn";

interface ItemRowProps {
  item: Item;
  columns: Column[];
  gridTemplate: string;
  groupColor: string;
  subitemCount: number;
  subitems?: Item[];
  isSubitem?: boolean;
  // Expansão controlada (usada pela virtualização): o estado vive no pai para
  // sobreviver ao unmount quando a linha sai da janela visível.
  expanded?: boolean;
  onToggleExpanded?: () => void;
}

export function ItemRow({
  item,
  columns,
  gridTemplate,
  groupColor,
  subitemCount,
  subitems = [],
  isSubitem = false,
  expanded: expandedProp,
  onToggleExpanded,
}: ItemRowProps) {
  const { updateItemName, updateItemValue, deleteItem, openItem, duplicateItem } =
    useBoardStore();
  const canEdit = useCanEdit();
  const selected = useSelectionStore((s) => s.selectedIds.includes(item.id));
  const toggleSelected = useSelectionStore((s) => s.toggle);
  const [name, setName] = useState(item.name);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  // Modo não controlado (padrão) mantém o estado local; o controlado delega ao pai.
  const [internalExpanded, setInternalExpanded] = useState(false);
  const expanded = expandedProp ?? internalExpanded;

  // Ressincroniza o nome quando o item muda por fora (padrão "derivar estado
  // de props" do React — evita setState síncrono dentro de useEffect).
  const [prevItemName, setPrevItemName] = useState(item.name);
  if (item.name !== prevItemName) {
    setPrevItemName(item.name);
    setName(item.name);
  }

  function toggleExpanded() {
    if (onToggleExpanded) onToggleExpanded();
    else setInternalExpanded((v) => !v);
  }

  async function handleDeleteItem() {
    setIsDeleting(true);
    try {
      await deleteItem(item.id);
      setDeleteModalOpen(false);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <div
        draggable={!isSubitem}
        onDragStart={(e) => {
          if (isSubitem) return;
          e.dataTransfer.setData("text/item-id", String(item.id));
          e.dataTransfer.effectAllowed = "move";
        }}
        className={cn(
          "group/row grid items-stretch border-b border-border transition-colors duration-150",
          "last:border-b-0",
          selected ? "bg-primary-soft" : "bg-card hover:bg-surface/40",
        )}
        style={{ gridTemplateColumns: gridTemplate }}
      >
        <div
          className={cn(
            "sticky left-0 z-10 flex items-center border-l-[3px] shadow-[1px_0_0_0_var(--border)]",
            selected ? "bg-primary-soft" : "bg-card",
          )}
          style={{ borderColor: groupColor, paddingLeft: isSubitem ? "32px" : undefined }}
        >
          {!isSubitem && (
            <span className="flex shrink-0 items-center pl-2 pr-2.5">
              <Checkbox
                checked={selected}
                onChange={() => toggleSelected(item.id)}
                aria-label="Selecionar item"
              />
            </span>
          )}

          {isSubitem && (
            <span className="mr-1 shrink-0 text-ink-muted/40">
              <CornerDownRight size={13} />
            </span>
          )}
          {!isSubitem && (
            <span
              className="flex shrink-0 cursor-grab items-center px-1 text-ink-muted/40 transition-colors group-hover/row:text-ink-muted"
              title="Arraste para mover"
            >
              <GripVertical size={14} />
            </span>
          )}
          {subitemCount > 0 && !isSubitem && (
            <button
              type="button"
              onClick={toggleExpanded}
              className="shrink-0 mr-0.5 text-ink-muted/50 hover:text-ink-muted transition-colors"
              aria-label={expanded ? "Colapsar subitens" : "Expandir subitens"}
            >
              {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>
          )}

          <input
            value={name}
            readOnly={!canEdit}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => canEdit && name !== item.name && updateItemName(item.id, name)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="h-9 w-full min-w-0 bg-transparent px-1 text-[13px] font-medium text-ink outline-none focus:bg-primary/5 read-only:cursor-default read-only:focus:bg-transparent"
          />

          <div className="mr-1.5 flex shrink-0 items-center gap-0.5">
            <button
              onClick={() => openItem(item.id)}
              className="flex h-6 items-center gap-0.5 rounded px-1 text-ink-muted transition-all hover:bg-surface hover:text-primary"
              title="Abrir item (updates / subitens)"
              aria-label="Abrir updates e subitens"
            >
              <MessageSquare size={13} />
              {subitemCount > 0 && (
                <span className="flex items-center text-[10px] tabular-nums">
                  <CornerDownRight size={10} />
                  {subitemCount}
                </span>
              )}
            </button>

            {canEdit && (
              <button
                onClick={() => duplicateItem(item.id)}
                className="flex h-6 items-center rounded px-1 text-ink-muted/60 transition-colors hover:bg-surface hover:text-ink-muted"
                title="Duplicar item"
                aria-label="Duplicar item"
              >
                <CopyPlus size={13} />
              </button>
            )}
          </div>
        </div>

        {columns.map((col) => (
          <div key={col.id} className="relative border-l border-border">
            <CellRenderer
              column={col}
              values={item.values}
              itemId={item.id}
              onChange={(value) => updateItemValue(item.id, col.id, value)}
            />
            <CellPendingIndicator itemId={item.id} columnId={col.id} />
          </div>
        ))}

        <div className="flex items-center justify-center border-l border-border">
          {canEdit && (
            <button
              onClick={() => setDeleteModalOpen(true)}
              disabled={isDeleting}
              className="rounded p-0.5 text-ink-muted/60 transition-colors hover:bg-surface hover:text-danger disabled:opacity-50 disabled:cursor-not-allowed"
              title="Excluir item"
              aria-label="Excluir item"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>

        <DeleteConfirmModal
          open={deleteModalOpen}
          title={`Excluir item "${item.name}"`}
          description="Você tem certeza que deseja excluir este item? Esta ação não pode ser desfeita."
          onConfirm={handleDeleteItem}
          onCancel={() => setDeleteModalOpen(false)}
          isLoading={isDeleting}
        />
      </div>

      {expanded && subitems.map((sub) => (
        <ItemRow
          key={sub.id}
          item={sub}
          columns={columns}
          gridTemplate={gridTemplate}
          groupColor={groupColor}
          subitemCount={0}
          isSubitem
        />
      ))}
    </>
  );
}

// Indicador discreto de "salvando…" por célula. Componente separado com
// selector próprio: só ele re-renderiza quando o pendingCells da SUA célula
// muda (assinatura seletiva por boolean, não pelo mapa inteiro).
function CellPendingIndicator({
  itemId,
  columnId,
}: {
  itemId: number;
  columnId: number;
}) {
  const pending = useBoardStore(
    (s) => s.pendingCells[`${itemId}:${columnId}`] === true,
  );
  if (!pending) return null;
  return (
    <span
      aria-hidden
      title="Salvando…"
      className="pointer-events-none absolute right-1 top-1 z-10 h-1.5 w-1.5 animate-pulse rounded-full bg-primary"
    />
  );
}
