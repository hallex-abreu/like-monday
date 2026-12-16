"use client";

import { cn } from "@/lib/cn";

type Tone = "primary" | "accent" | "success" | "warning" | "neutral";

const tones: Record<Tone, string> = {
  primary: "bg-primary-soft text-primary",
  accent: "bg-accent/10 text-accent",
  success: "bg-success/10 text-[#037f4c]",
  warning: "bg-warning/15 text-[#9a6700]",
  neutral: "bg-surface text-ink-soft",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
