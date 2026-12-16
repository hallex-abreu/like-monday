"use client";

import { useEffect } from "react";
import { LayoutGrid, ClipboardList, CheckSquare, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useDashboardStore } from "@/stores/dashboardStore";

const statIcons: Record<string, LucideIcon> = {
  "Áreas de trabalho": LayoutGrid,
  Boards: ClipboardList,
  Itens: CheckSquare,
  Membros: Users,
};

export default function DashboardsPage() {
  const { stats, loading, fetch } = useDashboardStore();

  useEffect(() => {
    fetch();
  }, [fetch]);

  if (loading && !stats) {
    return <p className="text-sm text-ink-soft">Carregando…</p>;
  }
  if (!stats) return null;

  const totalStatus =
    (stats.status_distribution?.reduce((s, d) => s + d.count, 0)) || 1;

  const numbers = [
    { label: "Áreas de trabalho", value: stats.total_workspaces },
    { label: "Boards", value: stats.total_boards },
    { label: "Itens", value: stats.total_items },
    { label: "Membros", value: stats.total_members },
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-xl font-semibold text-ink">Dashboards</h1>
      <p className="mt-1 text-sm text-ink-soft">Visão consolidada da sua conta.</p>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {numbers.map((n) => {
          const Icon = statIcons[n.label] ?? LayoutGrid;
          return (
            <Card key={n.label} className="p-4">
              <div className="flex items-center gap-2 text-ink-muted">
                <Icon size={15} strokeWidth={1.75} />
                <span className="text-[13px]">{n.label}</span>
              </div>
              <div className="mt-2 text-2xl font-semibold tabular-nums text-ink">
                {n.value}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-4 text-sm font-medium text-ink">Distribuição por status</h2>
          {(stats.status_distribution ?? []).length === 0 ? (
            <p className="text-[13px] text-ink-soft">Sem dados de status ainda.</p>
          ) : (
            <>
              <div className="flex h-5 overflow-hidden rounded">
                {(stats.status_distribution ?? []).map((d) => (
                  <div
                    key={d.label}
                    style={{
                      width: `${(d.count / totalStatus) * 100}%`,
                      backgroundColor: d.color || "#808080",
                    }}
                    title={`${d.label}: ${d.count}`}
                  />
                ))}
              </div>
              <ul className="mt-3 flex flex-col gap-1.5">
                {(stats.status_distribution ?? []).map((d) => (
                  <li key={d.label} className="flex items-center gap-2 text-[13px]">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: d.color || "#808080" }}
                    />
                    <span className="text-ink">{d.label}</span>
                    <span className="ml-auto tabular-nums text-ink-muted">{d.count}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="mb-4 text-sm font-medium text-ink">Itens por board</h2>
          {(stats.per_board ?? []).length === 0 ? (
            <p className="text-[13px] text-ink-soft">Nenhum board ainda.</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {(stats.per_board ?? []).map((b) => (
                <li key={b.board_id} className="flex items-center gap-3 text-[13px]">
                  <span className="w-28 truncate text-ink">{b.name}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-sm bg-surface">
                    <div
                      className="h-full rounded-sm bg-primary"
                      style={{
                        width: `${Math.min(b.items * 12, 100)}%`,
                      }}
                    />
                  </div>
                  <span className="w-6 text-right tabular-nums text-ink-muted">
                    {b.items}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
