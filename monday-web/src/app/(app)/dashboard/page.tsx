"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  LayoutGrid,
  Users,
  BarChart3,
  ArrowRight,
  Clipboard,
  Layers,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useAuthStore } from "@/stores/authStore";
import { useDashboardStore } from "@/stores/dashboardStore";

const cards: { title: string; desc: string; href: string; icon: LucideIcon }[] = [
  {
    title: "Áreas de trabalho",
    desc: "Crie boards e organize o trabalho",
    href: "/workspaces",
    icon: LayoutGrid,
  },
  {
    title: "Equipe",
    desc: "Cadastre e gerencie funcionários",
    href: "/team",
    icon: Users,
  },
  {
    title: "Dashboards",
    desc: "Visão consolidada da conta",
    href: "/dashboards",
    icon: BarChart3,
  },
];

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const stats = useDashboardStore((s) => s.stats);
  const fetchStats = useDashboardStore((s) => s.fetch);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const fmt = (n: number | undefined) => (n === undefined ? "—" : n);

  const summary: {
    label: string;
    sub: string;
    value: number | undefined;
    icon: LucideIcon;
    color: string;
  }[] = [
    {
      label: "Membros",
      sub: "Ativos na conta",
      value: stats?.total_members,
      icon: Users,
      color: "#6161ff",
    },
    {
      label: "Áreas de trabalho",
      sub: "Criadas",
      value: stats?.total_workspaces,
      icon: LayoutGrid,
      color: "#00c875",
    },
    {
      label: "Itens",
      sub: "Em andamento",
      value: stats?.total_items,
      icon: Layers,
      color: "#fdab3d",
    },
    {
      label: "Boards",
      sub: "Total criados",
      value: stats?.total_boards,
      icon: Clipboard,
      color: "#a358df",
    },
  ];

  return (
    <div className="relative mx-auto max-w-5xl">
      {/* Decoração sutil no canto superior direito */}
      <div className="pointer-events-none absolute right-0 top-0 hidden h-40 w-56 overflow-hidden sm:block">
        <div className="absolute right-8 top-2 h-28 w-28 rounded-full bg-primary-soft/50 blur-3xl" />
        <div className="absolute right-3 top-3 grid grid-cols-6 gap-2 opacity-50">
          {Array.from({ length: 30 }).map((_, i) => (
            <span key={i} className="h-1 w-1 rounded-full bg-ink-muted/40" />
          ))}
        </div>
      </div>

      <h1 className="text-3xl font-normal tracking-tight text-ink">
        {user ? (
          <>
            Olá, <span className="font-bold">{user.name.split(" ")[0]}</span>
          </>
        ) : (
          <span className="font-bold">Início</span>
        )}{" "}
        <span className="inline-block"></span>
      </h1>
      <p className="mt-1.5 text-[15px] text-ink-soft">
        Acesse rapidamente as áreas principais da sua conta.
      </p>

      {/* Cards de acesso rápido */}
      <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.title} href={c.href} className="group">
              <Card className="h-full rounded-2xl border-border/60 p-6 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <div className="mb-8 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft">
                  <Icon size={22} className="text-primary" strokeWidth={1.75} />
                </div>
                <h3 className="text-base font-semibold text-ink">{c.title}</h3>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-[13px] text-ink-soft">{c.desc}</p>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border text-ink-soft transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-white">
                    <ArrowRight size={16} />
                  </span>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Resumo da conta */}
      <Card className="mt-6 rounded-2xl border-border/60 p-6 shadow-sm">
        <h2 className="text-base font-semibold text-ink">Resumo da conta</h2>
        <p className="mt-0.5 text-sm text-ink-soft">
          Visão geral do que está acontecendo.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4 sm:divide-x sm:divide-border">
          {summary.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.label}
                className="flex items-center gap-3 sm:pl-6 sm:first:pl-0"
              >
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${s.color}1a` }}
                >
                  <Icon size={22} style={{ color: s.color }} strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <p className="text-2xl font-bold leading-tight text-ink">
                    {fmt(s.value)}
                  </p>
                  <p className="text-[13px] font-medium text-ink">{s.label}</p>
                  <p className="text-[12px] text-ink-muted">{s.sub}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
