"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { BoardFull } from "@/lib/types";
import { useBoardStore } from "@/stores/boardStore";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { statusByLabel } from "./statusPresets";
import { useBoardViewStore } from "@/stores/boardViewStore";
import { filterBoardItems } from "@/lib/boardViewFilter";
import { cn } from "@/lib/cn";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function CalendarView({ board }: { board: BoardFull }) {
  const openItem = useBoardStore((s) => s.openItem);
  const { getOptions } = useStatusOptionsStore();
  const [ref, setRef] = useState(() => new Date());
  const dateCol = board.columns.find((c) => c.type === "date");
  const statusCol = board.columns.find((c) => c.type === "status");
  const statusOptions = statusCol ? getOptions(statusCol.id) : [];

  // Respeita busca + filtros da barra (mesmo estado da view Tabela).
  const viewSearch = useBoardViewStore((s) => s.search);
  const viewFilters = useBoardViewStore((s) => s.filters);
  const visibleItems = useMemo(
    () => filterBoardItems(board.items, board.columns, viewSearch, viewFilters),
    [board.items, board.columns, viewSearch, viewFilters],
  );

  const { cells, label } = useMemo(() => {
    const year = ref.getFullYear();
    const month = ref.getMonth();
    const first = new Date(year, month, 1);
    const startDow = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < startDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    const label = ref.toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric",
    });
    return { cells, label };
  }, [ref]);

  if (!dateCol) {
    return (
      <div className="rounded-md border border-border bg-card p-8 text-center text-sm text-ink-soft">
        Adicione uma coluna do tipo <strong>Data</strong> para usar o calendário.
      </div>
    );
  }

  const key = String(dateCol.id);
  const statusKey = statusCol ? String(statusCol.id) : null;
  const year = ref.getFullYear();
  const month = ref.getMonth();
  const today = new Date();
  const isToday = (day: number) =>
    today.getFullYear() === year &&
    today.getMonth() === month &&
    today.getDate() === day;

  function itemsOn(day: number) {
    const target = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return visibleItems.filter(
      (i) => i.parent_id === 0 && (i.values[key] as string | null) === target,
    );
  }

  function goToToday() {
    setRef(new Date());
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setRef(new Date(year, month - 1, 1))}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-ink-soft transition-colors hover:bg-surface hover:text-ink"
            aria-label="Mês anterior"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[160px] text-center text-[15px] font-semibold capitalize text-ink">
            {label}
          </span>
          <button
            onClick={() => setRef(new Date(year, month + 1, 1))}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-ink-soft transition-colors hover:bg-surface hover:text-ink"
            aria-label="Próximo mês"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <button
          onClick={goToToday}
          className="rounded-md border border-border bg-card px-3 py-1.5 text-[13px] font-medium text-ink-soft transition-colors hover:bg-surface hover:text-ink"
        >
          Hoje
        </button>
      </div>

      <div className="overflow-hidden rounded-md border border-border bg-card">
        <div className="grid grid-cols-7 border-b border-border bg-surface">
          {WEEKDAYS.map((d) => (
            <div
              key={d}
              className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-muted"
            >
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((day, idx) => {
            const dayItems = day ? itemsOn(day) : [];
            const visible = dayItems.slice(0, 3);
            const overflow = dayItems.length - visible.length;

            return (
              <div
                key={idx}
                className={cn(
                  "min-h-[100px] border-b border-r border-border p-1.5 last:border-r-0",
                  day === null && "bg-surface/50",
                  day !== null && isToday(day) && "bg-primary-soft/30 outline outline-2 outline-inset outline-primary/25",
                )}
              >
                {day && (
                  <>
                    <div
                      className={cn(
                        "mb-1.5 flex justify-end text-[11px] font-medium tabular-nums",
                        isToday(day)
                          ? "text-primary"
                          : "text-ink-muted",
                      )}
                    >
                      {isToday(day) ? (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] text-white">
                          {day}
                        </span>
                      ) : (
                        day
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      {visible.map((i) => {
                        const status = statusKey
                          ? statusByLabel(i.values[statusKey] as string | null, statusOptions)
                          : null;
                        return (
                          <button
                            key={i.id}
                            onClick={() => openItem(i.id)}
                            className="group flex w-full items-center gap-1.5 truncate rounded-md border border-border bg-card px-1.5 py-1 text-left text-[11px] font-medium text-ink transition-shadow hover:border-primary/30 hover:shadow-sm"
                          >
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: status?.color ?? "#6161ff",
                              }}
                            />
                            <span className="truncate">{i.name}</span>
                          </button>
                        );
                      })}
                      {overflow > 0 && (
                        <span className="px-1 text-[10px] font-medium text-ink-muted">
                          +{overflow} mais
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
