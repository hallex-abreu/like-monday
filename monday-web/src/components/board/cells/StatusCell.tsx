"use client";

import type { Column } from "@/lib/types";
import { OptionsPopover } from "./OptionsPopover";
import { STATUS_EMPTY } from "../statusPresets";

interface StatusCellProps {
  column: Column;
  value: string | null;
  onChange: (value: string | null) => void;
}

// Wrapper fino para a coluna de status. O comportamento está
// centralizado em OptionsPopover (cobre também priority).
export function StatusCell({ column, value, onChange }: StatusCellProps) {
  return (
    <OptionsPopover
      column={column}
      selected={value}
      multiple={false}
      emptyColor={STATUS_EMPTY.color}
      emptyLabel="—"
      onSelect={(v) => onChange((v as string | null) ?? null)}
    />
  );
}
