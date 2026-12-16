"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

// Checkbox estilizado (estilo monday): quadrado arredondado com borda quando
// vazio e preenchido com a cor primária + check branco quando marcado.
export function Checkbox({
  checked,
  onChange,
  indeterminate = false,
  className,
  "aria-label": ariaLabel,
}: {
  checked: boolean;
  onChange: () => void;
  indeterminate?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <span className={cn("relative inline-flex h-5 w-5 shrink-0", className)}>
      <input
        type="checkbox"
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = indeterminate;
        }}
        onChange={onChange}
        aria-label={ariaLabel}
        className={cn(
          "h-5 w-5 cursor-pointer appearance-none rounded-[5px] border-2 transition-colors",
          "border-ink-muted/50 bg-transparent hover:border-ink-muted",
          "checked:border-primary checked:bg-primary",
          "indeterminate:border-primary indeterminate:bg-primary",
        )}
      />
      {checked && (
        <Check
          size={14}
          strokeWidth={3}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white"
        />
      )}
      {indeterminate && !checked && (
        <span className="pointer-events-none absolute left-1/2 top-1/2 h-[2px] w-2.5 -translate-x-1/2 -translate-y-1/2 rounded bg-white" />
      )}
    </span>
  );
}
