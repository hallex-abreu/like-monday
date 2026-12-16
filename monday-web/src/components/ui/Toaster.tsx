"use client";

import { CheckCircle2, AlertCircle } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";
import { cn } from "@/lib/cn";

export function Toaster() {
  const toasts = useUIStore((s) => s.toasts);
  const dismiss = useUIStore((s) => s.dismissToast);

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismiss(t.id)}
          className={cn(
            "flex min-w-[260px] items-center gap-2 rounded-lg px-4 py-3 text-left text-sm text-white shadow-lg",
            "motion-safe:animate-[fadeIn_.2s_ease-out]",
            t.variant === "success" ? "bg-success" : "bg-danger",
          )}
        >
          {t.variant === "success" ? (
            <CheckCircle2 size={18} className="shrink-0" />
          ) : (
            <AlertCircle size={18} className="shrink-0" />
          )}
          {t.message}
        </button>
      ))}
    </div>
  );
}
