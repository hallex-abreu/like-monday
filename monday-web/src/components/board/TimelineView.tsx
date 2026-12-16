"use client";

import { useMemo } from "react";
import type { BoardFull } from "@/lib/types";
import { useBoardStore } from "@/stores/boardStore";
import { useBoardViewStore } from "@/stores/boardViewStore";
import { filterBoardItems } from "@/lib/boardViewFilter";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { statusByLabel } from "./statusPresets";
import { cn } from "@/lib/cn";

const NAME_COL = 200;

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

export function TimelineView({ board }: { board: BoardFull }) {
  const openItem = useBoardStore((s) => s.openItem);
  const { getOptions } = useStatusOptionsStore();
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

  const dated = useMemo(() => {
    if (!dateCol) return [];
    const dkey = String(dateCol.id);
    return visibleItems
      .filter((i) => i.parent_id === 0 && i.values[dkey])
      .slice()
      .sort(
        (a, b) =>
          new Date(a.values[dkey] as string).getTime() -
          new Date(b.values[dkey] as string).getTime(),
      );
  }, [visibleItems, dateCol]);

  const scale = useMemo(() => {
    if (dated.length === 0) return null;
    const dkey = String(dateCol!.id);
    const times = dated.map((i) =>
      new Date(i.values[dkey] as string).getTime(),
    );
    const min = Math.min(...times);
    const max = Math.max(...times);
    const span = Math.max(max - min, 1);
    const count = Math.min(dated.length, 6);
    const ticks: number[] = [];
    for (let i = 0; i < count; i++) {
      ticks.push(min + (span * i) / Math.max(count - 1, 1));
    }
    return { min, span, ticks };
  }, [dated, dateCol]);

  if (!dateCol) {
    return (
      <div className="rounded-md border border-border bg-card p-8 text-center text-sm text-ink-soft">
        Adicione uma coluna do tipo <strong>Data</strong> para usar a timeline.
      </div>
    );
  }

  const dkey = String(dateCol.id);
  const statusKey = statusCol ? String(statusCol.id) : null;

  if (dated.length === 0 || !scale) {
    return (
      <div className="rounded-md border border-border bg-card p-8 text-center text-sm text-ink-soft">
        Nenhum item com data definida ainda.
      </div>
    );
  }

  const { min, span, ticks } = scale;

  function pct(t: number) {
    return ((t - min) / span) * 100;
  }

  return (
    <div className="overflow-x-auto rounded-md border border-border bg-card">
      <div className="min-w-[700px]">
      {/* Cabeçalho da escala de datas */}
      <div className="flex border-b border-border bg-surface">
        <div
          className="shrink-0 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted"
          style={{ width: NAME_COL }}
        >
          Item
        </div>
        <div className="relative min-w-0 flex-1 py-2 pr-3">
          <div className="relative h-4">
            {ticks.map((t, i) => (
              <span
                key={i}
                className="absolute -translate-x-1/2 text-[10px] font-medium tabular-nums text-ink-muted"
                style={{ left: `${pct(t)}%` }}
              >
                {formatDate(new Date(t).toISOString().slice(0, 10))}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Linhas de itens */}
      <div className="divide-y divide-border">
        {dated.map((item) => {
          const dateStr = item.values[dkey] as string;
          const t = new Date(dateStr).getTime();
          const group = board.groups.find((g) => g.id === item.group_id);
          const status = statusKey
            ? statusByLabel(item.values[statusKey] as string | null, statusOptions)
            : null;
          const color = status?.color ?? "#6161ff";

          return (
            <div
              key={item.id}
              className="group flex transition-colors duration-150 hover:bg-surface/40"
            >
              <div
                className="flex shrink-0 items-center gap-2 border-r border-border px-3 py-2.5"
                style={{ width: NAME_COL }}
              >
                {group && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-sm"
                    style={{ backgroundColor: group.color }}
                  />
                )}
                <button
                  onClick={() => openItem(item.id)}
                  className="truncate text-left text-[13px] font-medium text-ink transition-colors hover:text-primary"
                >
                  {item.name}
                </button>
              </div>

              <div className="relative min-w-0 flex-1 px-3 py-2.5">
                {/* Trilha */}
                <div className="absolute inset-x-3 top-1/2 h-px -translate-y-1/2 bg-border" />

                {/* Marcador */}
                <button
                  onClick={() => openItem(item.id)}
                  className={cn(
                    "absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5",
                    "whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium text-white shadow-sm",
                    "transition-transform duration-150 hover:scale-105",
                  )}
                  style={{ left: `${pct(t)}%`, backgroundColor: color }}
                  title={formatDate(dateStr)}
                >
                  {formatDate(dateStr)}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}
