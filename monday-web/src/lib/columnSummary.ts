import type { Column, Item, StatusOption, TimelineValue } from "@/lib/types";

// Cor de fallback para rótulos sem opção configurada (mesma do StatusCell).
const FALLBACK_COLOR = "#808080";

export interface DistributionSegment {
  label: string;
  color: string;
  count: number;
}

// Descritor do resumo de uma coluna, discriminado por `kind`.
export type ColumnSummary =
  | { kind: "none" }
  | { kind: "sum"; value: number }
  | { kind: "count"; value: number; unit: string }
  | { kind: "distribution"; segments: DistributionSegment[]; total: number }
  | { kind: "range"; start: string | null; end: string | null };

// Calcula a agregação de uma coluna a partir dos itens (top-level) do grupo.
// Função pura — não depende de stores nem de React.
export function summarizeColumn(
  column: Column,
  items: Item[],
  options: StatusOption[],
): ColumnSummary {
  const key = String(column.id);

  switch (column.type) {
    case "number": {
      let sum = 0;
      let has = false;
      for (const it of items) {
        const v = it.values[key];
        const n =
          typeof v === "number"
            ? v
            : typeof v === "string" && v.trim() !== ""
              ? Number(v)
              : NaN;
        if (!Number.isNaN(n)) {
          sum += n;
          has = true;
        }
      }
      return has ? { kind: "sum", value: sum } : { kind: "none" };
    }

    case "status":
    case "priority":
    case "dropdown": {
      const counts = new Map<string, number>();
      for (const it of items) {
        const v = it.values[key];
        // dropdown guarda string[]; status/priority guardam uma string.
        const labels = Array.isArray(v)
          ? (v as string[])
          : typeof v === "string" && v
            ? [v]
            : [];
        for (const label of labels) {
          if (!label) continue;
          counts.set(label, (counts.get(label) ?? 0) + 1);
        }
      }
      if (counts.size === 0) return { kind: "none" };
      const segments: DistributionSegment[] = [...counts.entries()].map(
        ([label, count]) => ({
          label,
          count,
          color: options.find((o) => o.label === label)?.color ?? FALLBACK_COLOR,
        }),
      );
      const total = segments.reduce((s, seg) => s + seg.count, 0);
      return { kind: "distribution", segments, total };
    }

    case "date": {
      // Datas ISO (YYYY-MM-DD) são comparáveis lexicograficamente.
      let min: string | null = null;
      let max: string | null = null;
      for (const it of items) {
        const v = it.values[key];
        if (typeof v !== "string" || !v) continue;
        if (min === null || v < min) min = v;
        if (max === null || v > max) max = v;
      }
      return min || max ? { kind: "range", start: min, end: max } : { kind: "none" };
    }

    case "timeline": {
      let start: string | null = null;
      let end: string | null = null;
      for (const it of items) {
        const v = it.values[key] as TimelineValue | null;
        if (!v || typeof v !== "object") continue;
        if (v.start && (start === null || v.start < start)) start = v.start;
        if (v.end && (end === null || v.end > end)) end = v.end;
      }
      return start || end ? { kind: "range", start, end } : { kind: "none" };
    }

    case "file": {
      let count = 0;
      for (const it of items) {
        const v = it.values[key];
        if (Array.isArray(v)) count += v.length;
      }
      return count > 0 ? { kind: "count", value: count, unit: "files" } : { kind: "none" };
    }

    default:
      return { kind: "none" };
  }
}
