"use client";

// View "Workload": carga de trabalho por responsável — total de elementos e
// distribuição por status, estilo monday Workload. Respeita busca/filtros.

import { useMemo } from "react";
import { Users } from "lucide-react";
import type { BoardFull, Item } from "@/lib/types";
import { useMembersStore } from "@/stores/membersStore";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useBoardStore } from "@/stores/boardStore";
import { useBoardViewStore } from "@/stores/boardViewStore";
import { filterBoardItems } from "@/lib/boardViewFilter";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";

export function WorkloadView({ board }: { board: BoardFull }) {
  const members = useMembersStore((s) => s.members);
  const { getOptions } = useStatusOptionsStore();
  const openItem = useBoardStore((s) => s.openItem);

  const personColumn = board.columns.find((c) => c.type === "person");
  const statusColumn = board.columns.find((c) => c.type === "status");

  const viewSearch = useBoardViewStore((s) => s.search);
  const viewFilters = useBoardViewStore((s) => s.filters);
  const visibleItems = useMemo(
    () => filterBoardItems(board.items, board.columns, viewSearch, viewFilters),
    [board.items, board.columns, viewSearch, viewFilters],
  );

  const lanes = useMemo(() => {
    if (!personColumn) return [];
    const key = String(personColumn.id);
    const map = new Map<string, Item[]>();
    for (const it of visibleItems) {
      if (it.parent_id !== 0) continue;
      const v = (it.values[key] as string | null) ?? "";
      if (!map.has(v)) map.set(v, []);
      map.get(v)!.push(it);
    }
    // Atribuídos primeiro (mais carregados no topo), "Não atribuído" por último.
    return [...map.entries()]
      .sort((a, b) => {
        if (a[0] === "") return 1;
        if (b[0] === "") return -1;
        return b[1].length - a[1].length;
      })
      .map(([personId, items]) => ({ personId, items }));
  }, [personColumn, visibleItems]);

  if (!personColumn) {
    return (
      <div className="rounded-md border border-border bg-card p-8 text-center text-sm text-ink-soft">
        Adicione uma coluna do tipo <strong>Pessoa</strong> para usar o Workload.
      </div>
    );
  }

  const statusKey = statusColumn ? String(statusColumn.id) : null;
  const statusOptions = statusColumn ? getOptions(statusColumn.id) : [];
  const maxCount = Math.max(1, ...lanes.map((l) => l.items.length));

  if (lanes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border/80 bg-card py-14 text-center">
        <Users size={22} className="text-ink-muted" />
        <p className="text-[13px] text-ink-muted">Nenhum elemento para mostrar.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {lanes.map(({ personId, items }) => {
        const person = personId
          ? members.find((m) => String(m.id) === personId)
          : null;
        const name = person?.name ?? (personId ? `#${personId}` : "Não atribuído");

        // Distribuição por status para a barra empilhada.
        const segments = statusKey
          ? (() => {
              const counts = new Map<string, number>();
              for (const it of items) {
                const v = (it.values[statusKey] as string | null) ?? "";
                counts.set(v, (counts.get(v) ?? 0) + 1);
              }
              return [...counts.entries()].map(([label, count]) => {
                const opt = statusOptions.find((o) => o.label === label);
                return {
                  label: label || "Sem status",
                  count,
                  color: opt?.color ?? (label ? "#808080" : "#c5c7d0"),
                };
              });
            })()
          : [];

        return (
          <Card key={personId || "unassigned"} className="p-4">
            <div className="mb-2.5 flex items-center gap-2.5">
              {person ? (
                <Avatar name={person.name} src={person.photo_url} size="sm" />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface">
                  <Users size={13} className="text-ink-muted" />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                {name}
              </span>
              <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[12px] font-semibold tabular-nums text-ink">
                {items.length} {items.length === 1 ? "item" : "itens"}
              </span>
            </div>

            {/* Barra proporcional à carga, segmentada por status. */}
            <div
              className="flex h-3 overflow-hidden rounded-full bg-surface"
              title={segments.map((s) => `${s.label}: ${s.count}`).join(" · ")}
            >
              {segments.map((s) => (
                <div
                  key={s.label}
                  style={{
                    width: `${(s.count / maxCount) * 100}%`,
                    backgroundColor: s.color,
                  }}
                />
              ))}
              {segments.length === 0 && (
                <div
                  className="bg-primary"
                  style={{ width: `${(items.length / maxCount) * 100}%` }}
                />
              )}
            </div>

            {/* Itens (clicáveis) */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {items.slice(0, 8).map((it) => (
                <button
                  key={it.id}
                  onClick={() => openItem(it.id)}
                  className="max-w-56 truncate rounded border border-border bg-surface px-2 py-1 text-[12px] text-ink-soft transition-colors hover:border-primary/40 hover:text-ink"
                >
                  {it.name}
                </button>
              ))}
              {items.length > 8 && (
                <span className="px-1 py-1 text-[12px] text-ink-muted">
                  +{items.length - 8}
                </span>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
