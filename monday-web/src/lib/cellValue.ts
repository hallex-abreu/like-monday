import type { Column, Item, TimelineValue } from "@/lib/types";

// Token sentinela para células vazias (usado em filtros/agrupamento).
export const EMPTY_TOKEN = "__empty__";

// Rótulos (tokens) de uma célula, para filtro e agrupamento.
// Célula vazia vira [EMPTY_TOKEN].
export function cellTokens(item: Item, col: Column): string[] {
  const v = item.values[String(col.id)];
  if (v == null || v === "") return [EMPTY_TOKEN];
  if (Array.isArray(v)) {
    return v.length ? v.map((x) => String(x)) : [EMPTY_TOKEN];
  }
  if (typeof v === "object") {
    const t = v as TimelineValue;
    return t.start || t.end ? [`${t.start ?? ""} → ${t.end ?? ""}`] : [EMPTY_TOKEN];
  }
  if (typeof v === "boolean") return [v ? "Confirmado" : EMPTY_TOKEN];
  return [String(v)];
}

// Texto pesquisável de uma célula.
export function cellSearchText(item: Item, col: Column): string {
  return cellTokens(item, col)
    .filter((t) => t !== EMPTY_TOKEN)
    .join(" ");
}

// Chave de ordenação de uma célula.
export function cellSortKey(item: Item, col: Column): string | number {
  const v = item.values[String(col.id)];
  if (v == null || v === "") return col.type === "number" ? -Infinity : "";
  if (col.type === "number") {
    return typeof v === "number" ? v : Number(v) || 0;
  }
  if (Array.isArray(v)) return v.join(",").toLowerCase();
  if (typeof v === "object") {
    const t = v as TimelineValue;
    return t.start ?? t.end ?? "";
  }
  return String(v).toLowerCase();
}

// Rótulo amigável de um token (trata o sentinela de vazio).
export function tokenLabel(token: string, emptyLabel = "Vazio"): string {
  return token === EMPTY_TOKEN ? emptyLabel : token;
}
