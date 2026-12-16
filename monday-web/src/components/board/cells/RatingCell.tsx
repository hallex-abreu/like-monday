"use client";

import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

interface RatingCellProps {
  value: number | null; // 0..max
  onChange: (value: number | null) => void;
  max?: number; // default 5
}

export function RatingCell({ value, onChange, max = 5 }: RatingCellProps) {
  const current = value ?? 0;
  return (
    <div className="flex h-full items-center justify-center gap-0.5 px-2">
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => {
        const active = n <= current;
        return (
          <button
            key={n}
            type="button"
            onClick={() => onChange(current === n ? null : n)}
            className="rounded p-0.5 hover:bg-primary/10"
            title={`${n} de ${max}`}
            aria-label={`Avaliar ${n}`}
          >
            <Star
              size={14}
              className={cn(
                "transition-colors",
                active ? "fill-warning text-warning" : "text-ink-muted/40",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
