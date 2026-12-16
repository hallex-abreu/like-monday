"use client";

// View "Gráfico": contagem de elementos por Status, Grupo ou Responsável
// (barra), estilo monday Chart. Respeita a barra de busca/filtros.

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BoardFull } from "@/lib/types";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useMembersStore } from "@/stores/membersStore";
import { useBoardViewStore } from "@/stores/boardViewStore";
import { filterBoardItems } from "@/lib/boardViewFilter";
import { GROUP_COLORS } from "@/lib/groupColors";
import { cn } from "@/lib/cn";

type Dimension = "status" | "group" | "person";

const DIMENSION_LABELS: Record<Dimension, string> = {
  status: "Status",
  group: "Grupo",
  person: "Responsável",
};

interface Bucket {
  name: string;
  value: number;
  color: string;
}

export function ChartView({ board }: { board: BoardFull }) {
  const { getOptions } = useStatusOptionsStore();
  const members = useMembersStore((s) => s.members);
  const [dimension, setDimension] = useState<Dimension>("status");

  const statusColumn = board.columns.find((c) => c.type === "status");
  const personColumn = board.columns.find((c) => c.type === "person");

  const viewSearch = useBoardViewStore((s) => s.search);
  const viewFilters = useBoardViewStore((s) => s.filters);
  const visibleItems = useMemo(
    () => filterBoardItems(board.items, board.columns, viewSearch, viewFilters),
    [board.items, board.columns, viewSearch, viewFilters],
  );
  const topItems = useMemo(
    () => visibleItems.filter((i) => i.parent_id === 0),
    [visibleItems],
  );

  const data: Bucket[] = useMemo(() => {
    if (dimension === "group") {
      return [...(board.groups ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((g) => ({
          name: g.title,
          value: topItems.filter((i) => i.group_id === g.id).length,
          color: g.color,
        }));
    }
    if (dimension === "person" && personColumn) {
      const key = String(personColumn.id);
      const counts = new Map<string, number>();
      for (const it of topItems) {
        const v = (it.values[key] as string | null) ?? "";
        counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      return [...counts.entries()].map(([id, value], idx) => ({
        name: id
          ? (members.find((m) => String(m.id) === id)?.name.split(" ")[0] ?? id)
          : "Não atribuído",
        value,
        color: id ? GROUP_COLORS[idx % GROUP_COLORS.length] : "#c5c7d0",
      }));
    }
    if (statusColumn) {
      const key = String(statusColumn.id);
      const options = getOptions(statusColumn.id);
      const counts = new Map<string, number>();
      for (const it of topItems) {
        const v = (it.values[key] as string | null) ?? "";
        counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      const buckets: Bucket[] = [];
      for (const [label, value] of counts.entries()) {
        const opt = options.find((o) => o.label === label);
        buckets.push({
          name: label || "Sem status",
          value,
          color: opt?.color ?? (label ? "#808080" : "#c5c7d0"),
        });
      }
      return buckets.sort((a, b) => b.value - a.value);
    }
    return [];
  }, [dimension, board.groups, topItems, personColumn, statusColumn, members, getOptions]);

  const dimensions: Dimension[] = ["status", "group", "person"];

  return (
    <div className="rounded-md border border-border bg-card p-4">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-semibold text-ink">
          Elementos por {DIMENSION_LABELS[dimension].toLowerCase()}
        </p>
        <div className="flex overflow-hidden rounded-md border border-border">
          {dimensions.map((d) => (
            <button
              key={d}
              onClick={() => setDimension(d)}
              className={cn(
                "px-3 py-1.5 text-[12px] font-medium transition-colors",
                dimension === d
                  ? "bg-primary-soft text-primary"
                  : "text-ink-soft hover:bg-surface",
                d !== "status" && "border-l border-border",
              )}
            >
              {DIMENSION_LABELS[d]}
            </button>
          ))}
        </div>
      </div>

      {data.length === 0 || data.every((d) => d.value === 0) ? (
        <div className="py-16 text-center text-[13px] text-ink-muted">
          Sem dados para este gráfico.
        </div>
      ) : (
        <div className="h-[360px] text-ink-muted">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="currentColor"
                strokeOpacity={0.15}
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: "currentColor", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                width={28}
                tick={{ fill: "currentColor", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "currentColor", fillOpacity: 0.06 }}
                contentStyle={{
                  borderRadius: 8,
                  border: "1px solid rgba(128,128,128,.25)",
                  fontSize: 12,
                }}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={56}>
                {data.map((d) => (
                  <Cell key={d.name} fill={d.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
