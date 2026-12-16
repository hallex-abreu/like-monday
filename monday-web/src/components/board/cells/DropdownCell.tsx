"use client";

import type { Column } from "@/lib/types";
import { OptionsPopover } from "./OptionsPopover";

interface DropdownCellProps {
  column: Column;
  value: string[] | null;
  onChange: (value: string[] | null) => void;
}

// Wrapper fino para a coluna "lista suspensa" (multi-seleção).
// O comportamento está centralizado em OptionsPopover.
export function DropdownCell({ column, value, onChange }: DropdownCellProps) {
  return (
    <OptionsPopover
      column={column}
      selected={value}
      multiple
      emptyColor="#c5c7d0"
      emptyLabel="—"
      onSelect={(v) => onChange((v as string[] | null) ?? null)}
    />
  );
}
