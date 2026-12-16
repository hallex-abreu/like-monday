import { cn } from "@/lib/cn";

// Placeholder animado para estados de carregamento. Usa a cor neutra do tema
// (`bg-border`) e `animate-pulse` pra dar a sensação de shimmer sem depender
// de libs externas.
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-border", className)}
    />
  );
}
