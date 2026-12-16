// Exportação do quadro para CSV (download client-side).
// Gera uma linha por elemento (subitens indentados), com Grupo + Nome + colunas.

import type { BoardFull, Employee, StatusOption } from "./types";
import { formatCellValue } from "./formatCellValue";

function csvEscape(value: string): string {
  if (/[",;\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function buildBoardCsv(
  board: BoardFull,
  ctx: {
    members: Employee[];
    statusOptionsByColumn?: Record<number, StatusOption[]>;
  },
): string {
  const columns = board.columns ?? [];
  const header = ["Grupo", "Elemento", ...columns.map((c) => c.title)];
  const rows: string[][] = [header];

  for (const group of board.groups ?? []) {
    const top = (board.items ?? [])
      .filter((i) => i.group_id === group.id && i.parent_id === 0)
      .sort((a, b) => a.position - b.position);
    for (const item of top) {
      const line = (it: typeof item, indent: string) => [
        group.title,
        indent + it.name,
        ...columns.map((c) => {
          const v = formatCellValue(it.values[String(c.id)], c.type, {
            members: ctx.members,
            statusOptions: ctx.statusOptionsByColumn?.[c.id],
          });
          return v === "—" ? "" : v;
        }),
      ];
      rows.push(line(item, ""));
      const subs = (board.items ?? [])
        .filter((i) => i.parent_id === item.id)
        .sort((a, b) => a.position - b.position);
      for (const sub of subs) rows.push(line(sub, "  ↳ "));
    }
  }

  // ; como separador (Excel pt-BR) + BOM para acentuação correta no Excel.
  return rows.map((r) => r.map(csvEscape).join(";")).join("\r\n");
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
