"use client";

// View "Cards": galeria de cartões por grupo (estilo monday Cards).
// Respeita a barra de busca/filtros compartilhada (boardViewFilter).

import { useMemo } from "react";
import { Calendar, MessageSquare } from "lucide-react";
import type { BoardFull, Item } from "@/lib/types";
import { useBoardStore } from "@/stores/boardStore";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useMembersStore } from "@/stores/membersStore";
import { useBoardViewStore } from "@/stores/boardViewStore";
import { filterBoardItems } from "@/lib/boardViewFilter";
import { Avatar } from "@/components/ui/Avatar";

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

export function CardsView({ board }: { board: BoardFull }) {
  const openItem = useBoardStore((s) => s.openItem);
  const { members } = useMembersStore();
  const { getOptions } = useStatusOptionsStore();

  const statusColumn = board.columns.find((c) => c.type === "status");
  const personColumn = board.columns.find((c) => c.type === "person");
  const dateColumn = board.columns.find((c) => c.type === "date");

  const viewSearch = useBoardViewStore((s) => s.search);
  const viewFilters = useBoardViewStore((s) => s.filters);
  const visibleItems = useMemo(
    () => filterBoardItems(board.items, board.columns, viewSearch, viewFilters),
    [board.items, board.columns, viewSearch, viewFilters],
  );

  const statusOptions = statusColumn ? getOptions(statusColumn.id) : [];

  function cardMeta(item: Item) {
    const status = statusColumn
      ? ((item.values[String(statusColumn.id)] as string | null) ?? "")
      : "";
    const statusOpt = status
      ? (statusOptions.find((o) => o.label === status) ?? {
          label: status,
          color: "#808080",
        })
      : null;
    const personId = personColumn
      ? (item.values[String(personColumn.id)] as string | null)
      : null;
    const person = personId
      ? members.find((m) => String(m.id) === personId)
      : null;
    const date = dateColumn
      ? (item.values[String(dateColumn.id)] as string | null)
      : null;
    return { statusOpt, person, date };
  }

  const groups = [...(board.groups ?? [])].sort((a, b) => a.position - b.position);

  return (
    <div>
      {groups.map((group) => {
        const items = visibleItems.filter(
          (i) => i.group_id === group.id && i.parent_id === 0,
        );
        if (items.length === 0) return null;
        return (
          <section key={group.id} className="mb-6">
            <div className="mb-2 flex items-center gap-2">
              <span
                className="h-3 w-3 rounded-sm"
                style={{ backgroundColor: group.color }}
              />
              <h3 className="text-sm font-semibold" style={{ color: group.color }}>
                {group.title}
              </h3>
              <span className="text-[12px] text-ink-muted">
                {items.length} {items.length === 1 ? "item" : "itens"}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((item) => {
                const { statusOpt, person, date } = cardMeta(item);
                return (
                  <button
                    key={item.id}
                    onClick={() => openItem(item.id)}
                    className="rounded-md border border-border bg-card p-3 text-left transition-shadow hover:border-primary/30 hover:shadow-sm"
                  >
                    <div
                      className="mb-2 h-[3px] w-10 rounded"
                      style={{ backgroundColor: group.color }}
                    />
                    <p className="text-[13px] font-medium leading-snug text-ink">
                      {item.name}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {statusOpt && (
                        <span
                          className="rounded-sm px-1.5 py-0.5 text-[11px] font-medium text-white"
                          style={{ backgroundColor: statusOpt.color }}
                        >
                          {statusOpt.label}
                        </span>
                      )}
                      {person && (
                        <span className="flex items-center gap-1.5">
                          <Avatar
                            name={person.name}
                            src={person.photo_url}
                            size="sm"
                            className="!h-5 !w-5 !text-[9px]"
                          />
                          <span className="text-[11px] text-ink-soft">
                            {person.name.split(" ")[0]}
                          </span>
                        </span>
                      )}
                      {date && (
                        <span className="flex items-center gap-1 text-[11px] text-ink-muted">
                          <Calendar size={11} />
                          {formatDate(date)}
                        </span>
                      )}
                      {item.updates_count > 0 && (
                        <span className="flex items-center gap-0.5 text-[11px] text-ink-muted">
                          <MessageSquare size={11} />
                          {item.updates_count}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      {visibleItems.filter((i) => i.parent_id === 0).length === 0 && (
        <div className="rounded-md border border-dashed border-border/80 bg-card py-12 text-center text-[13px] text-ink-muted">
          Nenhum elemento para mostrar.
        </div>
      )}
    </div>
  );
}
