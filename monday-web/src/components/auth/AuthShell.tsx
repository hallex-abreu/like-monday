"use client";

import { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";

interface AuthShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="flex min-h-screen bg-card">
      <div className="flex w-full flex-col justify-center px-8 py-12 sm:px-12 lg:w-1/2 lg:px-16">
        <div className="mx-auto w-full max-w-[380px]">
          <div className="mb-10">
            <Logo />
          </div>
          <h1 className="text-[26px] font-semibold tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-ink-soft">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>

      <div className="hidden w-1/2 items-center justify-center bg-sidebar p-12 lg:flex">
        <div className="w-full max-w-md">
          <BoardPreview />
        </div>
      </div>
    </div>
  );
}

function BoardPreview() {
  const groups = [
    { name: "Sprint atual", color: "#579bfc", items: 4 },
    { name: "Backlog", color: "#a25ddc", items: 3 },
    { name: "Concluído", color: "#00c875", items: 2 },
  ];

  const statuses = ["#579bfc", "#fdab3d", "#00c875", "#e2445c"];

  return (
    <div className="overflow-hidden rounded-lg border border-white/10 bg-[#1e2138] shadow-2xl">
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <div className="h-2.5 w-2.5 rounded-full bg-[#579bfc]" />
        <span className="text-sm font-medium text-white/90">Projeto Alpha</span>
      </div>

      <div className="p-4">
        {groups.map((group) => (
          <div key={group.name} className="mb-4 last:mb-0">
            <div className="mb-2 flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: group.color }}
              />
              <span className="text-xs font-medium text-white/70">{group.name}</span>
              <span className="text-xs text-white/40">{group.items}</span>
            </div>
            <div className="space-y-1.5">
              {Array.from({ length: group.items }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 rounded-md bg-white/5 px-3 py-2"
                >
                  <div className="h-3.5 w-3.5 rounded border border-white/20" />
                  <div className="h-2 flex-1 rounded bg-white/10" />
                  <div
                    className="h-4 w-12 rounded"
                    style={{ backgroundColor: statuses[i % statuses.length] + "40" }}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
