// Aplica busca + filtros do boardViewStore a uma lista de itens.
// Compartilhado entre a Tabela e as demais views (Kanban, Calendário, Timeline)
// para a barra de filtros funcionar igual em todas.

import type { Column, Item } from "./types";
import { cellTokens, cellSearchText } from "./cellValue";

export function itemMatchesView(
  item: Item,
  columns: Column[],
  search: string,
  filters: Record<number, string[]>,
): boolean {
  const q = search.trim().toLowerCase();
  if (q) {
    const hay = [item.name, ...columns.map((c) => cellSearchText(item, c))]
      .join(" ")
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }
  for (const [colId, tokens] of Object.entries(filters)) {
    if (!tokens.length) continue;
    const col = columns.find((c) => c.id === Number(colId));
    if (!col) continue;
    const its = cellTokens(item, col);
    if (!its.some((t) => tokens.includes(t))) return false;
  }
  return true;
}

// Filtra itens preservando subitens cujos pais passaram no filtro.
export function filterBoardItems(
  items: Item[],
  columns: Column[],
  search: string,
  filters: Record<number, string[]>,
): Item[] {
  const hasSearch = search.trim() !== "";
  const hasFilters = Object.values(filters).some((t) => t.length > 0);
  if (!hasSearch && !hasFilters) return items;

  const top = items.filter(
    (i) => i.parent_id === 0 && itemMatchesView(i, columns, search, filters),
  );
  const topIds = new Set(top.map((i) => i.id));
  const subs = items.filter((i) => i.parent_id !== 0 && topIds.has(i.parent_id));
  return [...top, ...subs];
}
