"use client";

import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  LabelList,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { BoardFull, Column, Item, Widget } from "@/lib/types";
import type { DistributionSegment } from "@/lib/columnSummary";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useMembersStore } from "@/stores/membersStore";
import { CellPopover } from "@/components/board/cells/CellPopover";

const ACCENT = "#6161ff";
const FALLBACK = "#808080";
const PALETTE = [
  "#6161ff", "#00c875", "#fdab3d", "#e2445c", "#579bfc",
  "#a25ddc", "#ff642e", "#037f4c", "#66ccff", "#bb3354",
];

interface ChartTooltipProps {
  active?: boolean;
  payload?: { value?: number; payload: { name: string; color: string; pct?: number } }[];
}

function ChartTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-[12px] shadow-md">
      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
      <span className="text-ink">{d.name}</span>
      <span className="font-medium text-ink">{payload[0].value}</span>
      {d.pct !== undefined && <span className="text-ink-muted">({d.pct}%)</span>}
    </div>
  );
}

const topItems = (b: BoardFull): Item[] => b.items.filter((i) => i.parent_id === 0);

// Casa a coluna entre boards: mesmo tipo + título (case-insensitive); fallback: 1ª do tipo.
function findCol(board: BoardFull, title?: string, type?: string): Column | undefined {
  if (!type) return undefined;
  const ofType = board.columns.filter((c) => c.type === type);
  if (!title) return ofType[0];
  return ofType.find((c) => c.title.toLowerCase() === title.toLowerCase()) ?? ofType[0];
}

const pct = (count: number, total: number) =>
  total > 0 ? Math.round((count / total) * 100) : 0;

function formatBucket(key: string, gran: "day" | "month") {
  if (gran === "month")
    return new Date(`${key}-01T00:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
  return new Date(`${key}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

// Agrega os segmentos (rótulo, cor, contagem) somando TODOS os boards conectados.
function useSegments(
  widget: Widget,
  boards: BoardFull[],
): { segments: DistributionSegment[]; total: number } {
  const optionsMap = useStatusOptionsStore((s) => s.options);
  const members = useMembersStore((s) => s.members);

  if (boards.length === 0) return { segments: [], total: 0 };
  const sort = (segs: DistributionSegment[]) =>
    [...segs].sort((a, b) => b.count - a.count).filter((s) => s.count > 0);
  const totalItems = boards.reduce((n, b) => n + topItems(b).length, 0);

  // Agrupar por grupos dos boards (casados por título).
  if (widget.group_by === "group") {
    const counts = new Map<string, number>();
    const color = new Map<string, string>();
    boards.forEach((b) => {
      b.groups.forEach((g, i) => {
        const c = topItems(b).filter((it) => it.group_id === g.id).length;
        counts.set(g.title, (counts.get(g.title) ?? 0) + c);
        if (!color.has(g.title)) color.set(g.title, g.color || PALETTE[i % PALETTE.length]);
      });
    });
    const segments = [...counts].map(([label, count]) => ({
      label, count, color: color.get(label) ?? FALLBACK,
    }));
    return { segments: sort(segments), total: totalItems };
  }

  // Coluna de pessoa: conta por membro (ids são da conta, iguais entre boards).
  if (widget.col_type === "person") {
    const counts = new Map<string, number>();
    boards.forEach((b) => {
      const col = findCol(b, widget.col_title, "person");
      if (!col) return;
      const key = String(col.id);
      topItems(b).forEach((it) => {
        const v = it.values[key];
        if (typeof v === "string" && v) counts.set(v, (counts.get(v) ?? 0) + 1);
      });
    });
    const segments = [...counts.entries()].map(([id, count], i) => ({
      label: members.find((m) => String(m.id) === id)?.name ?? `#${id}`,
      color: PALETTE[i % PALETTE.length],
      count,
    }));
    return { segments: sort(segments), total: totalItems };
  }

  // Status / prioridade / lista: distribuição por rótulo, merge entre boards.
  const counts = new Map<string, number>();
  const color = new Map<string, string>();
  boards.forEach((b) => {
    const col = findCol(b, widget.col_title, widget.col_type);
    if (!col) return;
    const key = String(col.id);
    const opts = optionsMap[col.id] ?? [];
    topItems(b).forEach((it) => {
      const v = it.values[key];
      const labels = Array.isArray(v) ? (v as string[]) : typeof v === "string" && v ? [v] : [];
      labels.forEach((label) => {
        if (!label) return;
        counts.set(label, (counts.get(label) ?? 0) + 1);
        if (!color.has(label)) {
          const c = opts.find((o) => o.label === label)?.color;
          if (c) color.set(label, c);
        }
      });
    });
  });
  const segments = [...counts].map(([label, count]) => ({
    label, count, color: color.get(label) ?? FALLBACK,
  }));
  const total = segments.reduce((s, seg) => s + seg.count, 0);
  return { segments: sort(segments), total };
}

function Legend({ segments, total }: { segments: DistributionSegment[]; total: number }) {
  return (
    <ul className="flex flex-col gap-2">
      {segments.map((d) => (
        <li key={d.label} className="flex items-center gap-2 text-[13px]">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
          <span className="truncate text-ink-soft">{d.label}</span>
          <span className="ml-auto flex items-center gap-1.5">
            <span className="tabular-nums font-medium text-ink">{d.count}</span>
            <span className="tabular-nums text-[11px] text-ink-muted">{pct(d.count, total)}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Empty({ msg }: { msg: string }) {
  return (
    <div className="flex flex-1 items-center justify-center py-10 text-center text-[13px] text-ink-muted">
      {msg}
    </div>
  );
}

function WidgetBody({ widget, boards }: { widget: Widget; boards: BoardFull[] }) {
  const { segments, total } = useSegments(widget, boards);

  if (boards.length === 0) return <Empty msg="Carregando dados…" />;
  const allItems = boards.flatMap(topItems);

  // NÚMEROS — contagem ou soma, somando todos os boards.
  if (widget.type === "number") {
    if (widget.metric === "sum") {
      let value = 0;
      boards.forEach((b) => {
        const col = findCol(b, widget.col_title, "number");
        if (!col) return;
        const key = String(col.id);
        topItems(b).forEach((it) => {
          const v = it.values[key];
          const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
          if (!Number.isNaN(n)) value += n;
        });
      });
      return (
        <div className="flex flex-1 flex-col items-center justify-center py-4">
          <span className="text-5xl font-bold tabular-nums text-ink">{value.toLocaleString("pt-BR")}</span>
          <span className="mt-2 text-[13px] font-medium text-ink-soft">
            {widget.col_title ? `Soma de ${widget.col_title}` : "Soma"}
          </span>
        </div>
      );
    }
    let filtered = allItems.length;
    if (widget.col_title && widget.filter_label) {
      filtered = 0;
      boards.forEach((b) => {
        const col = findCol(b, widget.col_title, widget.col_type);
        if (!col) return;
        const key = String(col.id);
        filtered += topItems(b).filter((it) => it.values[key] === widget.filter_label).length;
      });
    }
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-4">
        <span className="text-5xl font-bold tabular-nums text-ink">{filtered}</span>
        <span className="mt-2 text-[13px] font-medium text-ink-soft">{widget.filter_label || "itens"}</span>
        {widget.filter_label && (
          <span className="mt-0.5 text-[11px] text-ink-muted">
            de {allItems.length} ({pct(filtered, allItems.length)}%)
          </span>
        )}
      </div>
    );
  }

  // TENDÊNCIA — área temporal (coluna de data) somando os boards.
  if (widget.type === "trend") {
    const gran = widget.granularity ?? "month";
    const counts = new Map<string, number>();
    boards.forEach((b) => {
      const col = findCol(b, widget.col_title, "date");
      if (!col) return;
      const key = String(col.id);
      topItems(b).forEach((it) => {
        const v = it.values[key];
        if (typeof v !== "string" || !v) return;
        const bucket = gran === "month" ? v.slice(0, 7) : v;
        counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
      });
    });
    const keys = [...counts.keys()].sort();
    if (keys.length === 0) return <Empty msg="Sem datas preenchidas." />;
    const data = keys.map((k) => ({ name: formatBucket(k, gran), value: counts.get(k) ?? 0, color: ACCENT }));
    return (
      <div className="min-h-[180px] flex-1 text-ink-muted">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <defs>
              <linearGradient id={`grad-${widget.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={ACCENT} stopOpacity={0.35} />
                <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="name" tick={{ fill: "currentColor", fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} width={28} tick={{ fill: "currentColor", fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ stroke: ACCENT, strokeOpacity: 0.3 }} content={<ChartTooltip />} />
            <Area type="monotone" dataKey="value" stroke={ACCENT} strokeWidth={2} fill={`url(#grad-${widget.id})`} dot={{ r: 3, fill: ACCENT, strokeWidth: 0 }} activeDot={{ r: 4 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (segments.length === 0) return <Empty msg="Sem dados ainda." />;

  // BATERIA — barra empilhada arredondada com % + legenda.
  if (widget.type === "battery") {
    const t = total || 1;
    return (
      <div className="flex flex-1 flex-col gap-4">
        <div className="flex h-7 w-full overflow-hidden rounded-lg">
          {segments.map((d) => {
            const p = (d.count / t) * 100;
            return (
              <div
                key={d.label}
                className="flex items-center justify-center text-[11px] font-semibold text-white"
                style={{ width: `${p}%`, backgroundColor: d.color }}
                title={`${d.label}: ${d.count} (${Math.round(p)}%)`}
              >
                {p >= 9 ? `${Math.round(p)}%` : ""}
              </div>
            );
          })}
        </div>
        <Legend segments={segments} total={total} />
      </div>
    );
  }

  // PIZZA/ROSCA — donut (Recharts) com total no centro.
  if (widget.type === "pie") {
    const data = segments.map((s) => ({ name: s.label, value: s.count, color: s.color, pct: pct(s.count, total) }));
    return (
      <div className="flex flex-1 items-center gap-4">
        <div className="relative h-40 w-40 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="100%" paddingAngle={2} stroke="none" startAngle={90} endAngle={-270}>
                {data.map((d) => (<Cell key={d.name} fill={d.color} />))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold tabular-nums leading-none text-ink">{total}</span>
            <span className="mt-0.5 text-[10px] uppercase tracking-wide text-ink-muted">itens</span>
          </div>
        </div>
        <div className="min-w-0 flex-1"><Legend segments={segments} total={total} /></div>
      </div>
    );
  }

  // BARRAS — horizontais (Recharts).
  const data = segments.map((s) => ({ name: s.label, value: s.count, color: s.color, pct: pct(s.count, total) }));
  return (
    <div className="flex-1 text-ink-soft" style={{ minHeight: data.length * 40 + 8 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 28, bottom: 4, left: 0 }} barCategoryGap={10}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={92} tick={{ fill: "currentColor", fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: "currentColor", fillOpacity: 0.08 }} content={<ChartTooltip />} />
          <Bar dataKey="value" radius={[4, 4, 4, 4]} barSize={16} isAnimationActive={false}>
            {data.map((d) => (<Cell key={d.name} fill={d.color} />))}
            <LabelList dataKey="value" position="right" fill="currentColor" fontSize={12} fontWeight={600} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const TYPE_LABEL: Record<Widget["type"], string> = {
  battery: "Bateria",
  bars: "Gráfico de barras",
  number: "Números",
  pie: "Pizza",
  trend: "Tendência",
};

export function PanelWidget({
  widget,
  boards,
  canEdit,
  onEdit,
  onRemove,
}: {
  widget: Widget;
  boards: BoardFull[];
  canEdit: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const menuRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const source =
    boards.length === 1 ? boards[0].name : `${widget.board_ids?.length ?? 0} boards`;

  return (
    <div className="flex min-h-[260px] flex-col rounded-xl border border-border/70 bg-card p-5 shadow-sm transition-shadow duration-200 hover:shadow-md">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-ink">{widget.title}</h3>
          <p className="mt-0.5 truncate text-[11px] text-ink-muted">
            {source} · {TYPE_LABEL[widget.type]}
          </p>
        </div>
        {canEdit && (
          <>
            <button
              ref={menuRef}
              onClick={() => setMenuOpen((v) => !v)}
              className="shrink-0 cursor-pointer rounded-md p-1 text-ink-muted/60 transition-colors hover:bg-surface hover:text-ink-muted"
              aria-label="Opções do widget"
            >
              <MoreHorizontal size={16} />
            </button>
            <CellPopover
              open={menuOpen}
              onClose={() => setMenuOpen(false)}
              anchorRef={menuRef}
              className="z-50 w-40 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-lg"
            >
              <button
                onClick={() => { setMenuOpen(false); onEdit(); }}
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink"
              >
                <Pencil size={14} /> Editar
              </button>
              <button
                onClick={() => { setMenuOpen(false); onRemove(); }}
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-[13px] text-danger transition-colors hover:bg-surface"
              >
                <Trash2 size={14} /> Excluir
              </button>
            </CellPopover>
          </>
        )}
      </div>
      <WidgetBody widget={widget} boards={boards} />
    </div>
  );
}
