"use client";

import type { Column } from "@/lib/types";

interface AutoIdCellProps {
  column: Column;
  itemId: number;
}

/**
 * Coluna ID do elemento (read-only). Mostra `${prefix}${itemId}`, onde
 * `prefix` é configurado em `Column.Settings.prefix`. Sem persistência: o
 * valor deriva direto do `Item.ID`, então não há `onChange` nem `value`.
 */
export function AutoIdCell({ column, itemId }: AutoIdCellProps) {
  const settings = (column.settings ?? {}) as { prefix?: string };
  const prefix = typeof settings.prefix === "string" ? settings.prefix : "";
  const display = `${prefix}${itemId}`;

  return (
    <div
      className="flex h-full w-full items-center justify-center font-mono text-xs text-ink-muted"
      title="ID do item (somente leitura)"
    >
      {display}
    </div>
  );
}
