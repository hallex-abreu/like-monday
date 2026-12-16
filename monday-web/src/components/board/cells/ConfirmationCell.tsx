"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

interface ConfirmationCellProps {
  value: boolean | null;
  onChange: (value: boolean) => void;
}

// Coluna "confirmação": checkbox booleano.
export function ConfirmationCell({ value, onChange }: ConfirmationCellProps) {
  const checked = value === true;
  return (
    <div className="flex h-full items-center justify-center">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "flex h-5 w-5 items-center justify-center rounded border transition-colors",
          checked
            ? "border-success bg-success text-white"
            : "border-border bg-card hover:border-ink-muted",
        )}
      >
        {checked && <Check size={14} strokeWidth={3} />}
      </button>
    </div>
  );
}
