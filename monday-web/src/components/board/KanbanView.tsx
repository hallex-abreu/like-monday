"use client";

import { useEffect, useMemo, useState } from "react";
import { GripVertical, Calendar, MessageSquare, Plus, CornerDownRight } from "lucide-react";
import type { BoardFull, Column, Item } from "@/lib/types";
import { STATUS_EMPTY } from "./statusPresets";
import { useBoardStore } from "@/stores/boardStore";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useMembersStore } from "@/stores/membersStore";
import { useBoardViewStore } from "@/stores/boardViewStore";
import { filterBoardItems } from "@/lib/boardViewFilter";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/cn";

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

function KanbanCard({
  item,
  board,
  personColumn,
  dateColumn,
  statusColumn,
  onOpen,
}: {
  item: Item;
  board: BoardFull;
  personColumn?: Column;
  dateColumn?: Column;
  statusColumn?: Column;
  onOpen: () => void;
}) {
  const { members } = useMembersStore();
  const { getOptions } = useStatusOptionsStore();
  const group = board.groups.find((g) => g.id === item.group_id);

  const personId = personColumn
    ? (item.values[String(personColumn.id)] as string | null)
    : null;
  const person = personId ? members.find((m) => String(m.id) === personId) : null;

  const dateValue = dateColumn
    ? (item.values[String(dateColumn.id)] as string | null)
    : null;

  const statusValue = statusColumn
    ? (item.values[String(statusColumn.id)] as string | null)
    : null;

  const statusOptions = statusColumn ? getOptions(statusColumn.id) : [];
  const statusOpt = statusOptions.find((o) => o.label === statusValue) ??
    (statusValue ? { label: statusValue, color: "#808080" } : null);

  function handleDragStart(e: React.DragEvent<HTMLDivElement>) {
    e.dataTransfer.setData("text/item-id", String(item.id));
    e.dataTransfer.effectAllowed = "move";
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      className={cn(
        "group relative rounded-md border border-border bg-card transition-shadow duration-150",
        "hover:border-primary/30 hover:shadow-sm",
        "active:cursor-grabbing",
      )}
    >
      {group && (
        <div
          className="h-[3px] rounded-t-md"
          style={{ backgroundColor: group.color }}
        />
      )}

      <div className="flex gap-1 p-2.5">
        <span
          className="mt-0.5 flex shrink-0 cursor-grab text-ink-muted/40 transition-colors group-hover:text-ink-muted"
          title="Arrastar"
        >
          <GripVertical size={14} />
        </span>

        <div className="min-w-0 flex-1">
          {item.parent_id !== 0 && (
            <span className="mb-1 flex items-center gap-0.5 text-[10px] text-ink-muted/70">
              <CornerDownRight size={10} />
              subitem
            </span>
          )}
          <p className="text-[13px] font-medium leading-snug text-ink">{item.name}</p>

          <div className="mt-2 flex flex-col items-start gap-1.5">
            {statusOpt && (
              <span
                className="rounded-sm px-1.5 py-0.5 text-[11px] font-medium text-white"
                style={{ backgroundColor: statusOpt.color }}
              >
                {statusOpt.label}
              </span>
            )}
            {person && (
              <div className="relative group/avatar flex cursor-pointer items-center gap-1.5">
                <Avatar name={person.name} src={person.photo_url} size="sm" className="!h-6 !w-6 !text-[10px] transition-all group-hover/avatar:outline group-hover/avatar:outline-2 group-hover/avatar:outline-primary/40" />
                <span className="text-[11px] text-ink-soft">{person.name}</span>
              </div>
            )}
            {dateValue && (
              <span className="flex items-center gap-1 text-[11px] text-ink-muted">
                <Calendar size={11} />
                {formatDate(dateValue)}
              </span>
            )}
            {item.updates_count > 0 && (
              <span className="flex items-center gap-0.5 text-[11px] text-ink-muted">
                <MessageSquare size={11} />
                {item.updates_count}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-muted transition-colors hover:bg-surface hover:text-primary"
          title="Abrir item"
          aria-label="Abrir item"
        >
          <MessageSquare size={13} />
        </button>
      </div>
    </div>
  );
}

export function KanbanView({ board }: { board: BoardFull }) {
  const updateItemValue = useBoardStore((s) => s.updateItemValue);
  const addItem = useBoardStore((s) => s.addItem);
  const openItem = useBoardStore((s) => s.openItem);
  const { members, fetch: fetchMembers } = useMembersStore();
  const { getOptions } = useStatusOptionsStore();

  const statusColumn = board.columns.find((c) => c.type === "status");
  const personColumn = board.columns.find((c) => c.type === "person");
  const dateColumn = board.columns.find((c) => c.type === "date");

  const [addingLane, setAddingLane] = useState<string | null>(null);
  const [newItemName, setNewItemName] = useState("");

  // Respeita busca + filtros da barra (mesmo estado da view Tabela).
  const viewSearch = useBoardViewStore((s) => s.search);
  const viewFilters = useBoardViewStore((s) => s.filters);
  const visibleItems = useMemo(
    () => filterBoardItems(board.items, board.columns, viewSearch, viewFilters),
    [board.items, board.columns, viewSearch, viewFilters],
  );

  useEffect(() => {
    if (members.length === 0 && (personColumn || dateColumn)) fetchMembers();
  }, [members.length, personColumn, dateColumn, fetchMembers]);

  if (!statusColumn) {
    return (
      <div className="rounded-md border border-border bg-card p-8 text-center text-sm text-ink-soft">
        Adicione uma coluna do tipo <strong>Status</strong> para usar o Kanban.
      </div>
    );
  }

  const statusKey = String(statusColumn.id);
  const dynamicOptions = getOptions(statusColumn.id);
  const lanes = dynamicOptions.length > 0
    ? [STATUS_EMPTY, ...dynamicOptions.filter((o) => !o.disabled)]
    : [STATUS_EMPTY];

  const col = statusColumn;

  function handleDrop(e: React.DragEvent, laneLabel: string) {
    e.preventDefault();
    const itemId = Number(e.dataTransfer.getData("text/item-id"));
    if (itemId) {
      updateItemValue(itemId, col.id, laneLabel === "" ? "" : laneLabel);
    }
  }

  async function handleAddItem(laneLabel: string) {
    const name = newItemName.trim();
    if (!name) return;
    const firstGroup = board.groups[0];
    if (!firstGroup || !statusColumn) return;
    const item = await addItem(firstGroup.id, name);
    if (item && laneLabel) {
      await updateItemValue(item.id, statusColumn.id, laneLabel);
    }
    setNewItemName("");
    setAddingLane(null);
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {lanes.map((lane) => {
        const laneLabel = "label" in lane ? lane.label : "";
        const laneColor = "color" in lane ? lane.color : STATUS_EMPTY.color;
        const laneItems = visibleItems.filter((i) => {
          const v = (i.values[statusKey] as string | null) ?? "";
          return laneLabel === "" ? !v : v === laneLabel;
        });
        const laneKey = laneLabel || "empty";

        return (
          <div key={laneKey} className="flex w-[272px] shrink-0 flex-col">
            <div className="mb-2 flex items-center gap-2 px-1">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: laneColor }}
              />
              <span className="truncate text-[13px] font-medium text-ink">
                {laneLabel || "Sem status"}
              </span>
              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded bg-card px-1.5 text-[11px] font-medium tabular-nums text-ink-muted shadow-sm ring-1 ring-border">
                {laneItems.length}
              </span>
            </div>

            <div
              className="flex min-h-[120px] flex-1 flex-col gap-2 rounded-md bg-surface p-2 transition-colors duration-150 [&.drag-over]:bg-primary-soft [&.drag-over]:outline [&.drag-over]:outline-2 [&.drag-over]:outline-primary/40"
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                e.currentTarget.classList.add("drag-over");
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  e.currentTarget.classList.remove("drag-over");
                }
              }}
              onDrop={(e) => {
                e.currentTarget.classList.remove("drag-over");
                handleDrop(e, laneLabel);
              }}
            >
              {laneItems.map((item) => (
                <KanbanCard
                  key={item.id}
                  item={item}
                  board={board}
                  personColumn={personColumn}
                  dateColumn={dateColumn}
                  statusColumn={statusColumn}
                  onOpen={() => openItem(item.id)}
                />
              ))}

              {laneItems.length === 0 && addingLane !== laneKey && (
                <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-border/80 py-8 text-[11px] text-ink-muted">
                  Arraste itens aqui
                </div>
              )}
            </div>

            {addingLane === laneKey ? (
              <div className="mt-2 flex gap-1">
                <input
                  autoFocus
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddItem(laneLabel);
                    if (e.key === "Escape") { setAddingLane(null); setNewItemName(""); }
                  }}
                  onBlur={() => { if (!newItemName.trim()) { setAddingLane(null); } }}
                  placeholder="Nome do item"
                  className="flex-1 rounded border border-primary px-2 py-1.5 text-[13px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddItem(laneLabel)}
                  className="rounded bg-primary px-2 text-[13px] font-medium text-white"
                >
                  +
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setAddingLane(laneKey); setNewItemName(""); }}
                className="mt-2 flex items-center gap-1 rounded-md px-2 py-1.5 text-[12px] text-ink-muted transition-colors hover:bg-surface hover:text-ink"
              >
                <Plus size={13} /> Adicionar item
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
