"use client";

import type { Column, Item } from "@/lib/types";
import { summarizeColumn, type ColumnSummary } from "@/lib/columnSummary";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { cn } from "@/lib/cn";

interface SummaryFooterRowProps {
  columns: Column[];
  items: Item[]; // itens top-level do grupo
  gridTemplate: string;
}

// Formata número com separador de milhar, sem casas decimais desnecessárias.
function formatNumber(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

// "YYYY-MM-DD" → Date local (evita o shift de fuso do parse ISO como UTC).
function parseLocalDate(iso: string): Date | null {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatDay(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Renderiza o intervalo de datas, colapsando o mês quando início e fim coincidem.
function formatRange(start: string | null, end: string | null): string {
  const s = start ? parseLocalDate(start) : null;
  const e = end ? parseLocalDate(end) : null;
  if (s && e) {
    if (start === end) return formatDay(s);
    if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
      return `${formatDay(s)} - ${e.getDate()}`;
    }
    return `${formatDay(s)} - ${formatDay(e)}`;
  }
  const only = s ?? e;
  return only ? formatDay(only) : "";
}

function SummaryContent({ summary }: { summary: ColumnSummary }) {
  switch (summary.kind) {
    case "sum":
      return (
        <span className="text-[13px] font-semibold tabular-nums text-ink">
          {formatNumber(summary.value)}
        </span>
      );

    case "count":
      return (
        <div className="flex flex-col items-center leading-tight">
          <span className="text-[13px] font-semibold tabular-nums text-ink">
            {summary.value}
          </span>
          <span className="text-[10px] text-ink-muted">{summary.unit}</span>
        </div>
      );

    case "range":
      return (
        <span className="rounded-full bg-ink/80 px-2.5 py-0.5 text-[11px] font-medium text-white">
          {formatRange(summary.start, summary.end)}
        </span>
      );

    case "distribution":
      return (
        <div className="flex h-5 w-full overflow-hidden rounded-sm">
          {summary.segments.map((seg) => (
            <div
              key={seg.label}
              className="h-full"
              style={{
                backgroundColor: seg.color,
                flexGrow: seg.count,
                flexBasis: 0,
              }}
              title={`${seg.label}: ${seg.count}`}
            />
          ))}
        </div>
      );

    case "none":
    default:
      return null;
  }
}

// Linha de resumo (rodapé) exibida abaixo dos itens de um grupo. Agrega cada
// coluna conforme seu tipo: soma (number), distribuição de cor (status/priority/
// dropdown), intervalo (date/timeline) e contagem (file).
export function SummaryFooterRow({ columns, items, gridTemplate }: SummaryFooterRowProps) {
  const { getOptions } = useStatusOptionsStore();

  return (
    <div
      className="grid border-t border-border bg-surface"
      style={{ gridTemplateColumns: gridTemplate }}
    >
      {/* Célula da coluna "Item" (300px) — vazia, fixa no scroll horizontal. */}
      <div className="sticky left-0 z-10 bg-surface px-3 py-2 shadow-[1px_0_0_0_var(--border)]" />

      {columns.map((col) => {
        const summary = summarizeColumn(col, items, getOptions(col.id));
        return (
          <div
            key={col.id}
            className={cn(
              "flex items-center justify-center border-l border-border px-2 py-2",
            )}
          >
            <SummaryContent summary={summary} />
          </div>
        );
      })}

      {/* Célula final (48px) alinhada ao botão de adicionar coluna. */}
      <div className="border-l border-border" />
    </div>
  );
}
