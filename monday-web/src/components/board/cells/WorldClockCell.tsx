"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Globe, Search } from "lucide-react";
import { CellPopover } from "./CellPopover";

interface WorldClockCellProps {
  value: string | null; // fuso IANA, ex: "America/Sao_Paulo"
  onChange: (value: string | null) => void;
}

// Lista de fusos: usa a API do runtime quando disponível; senão, um conjunto útil.
const FALLBACK_ZONES = [
  "America/Sao_Paulo", "America/New_York", "America/Los_Angeles",
  "America/Mexico_City", "America/Buenos_Aires", "Europe/London",
  "Europe/Lisbon", "Europe/Paris", "Europe/Berlin", "Europe/Madrid",
  "Africa/Johannesburg", "Asia/Dubai", "Asia/Kolkata", "Asia/Shanghai",
  "Asia/Tokyo", "Asia/Singapore", "Australia/Sydney", "Pacific/Auckland",
];

function listZones(): string[] {
  try {
    if (typeof Intl.supportedValuesOf === "function") {
      return Intl.supportedValuesOf("timeZone");
    }
  } catch {
    /* runtime sem suporte */
  }
  return FALLBACK_ZONES;
}

// "America/Sao_Paulo" -> "Sao Paulo"
function cityLabel(zone: string): string {
  const city = zone.split("/").pop() ?? zone;
  return city.replace(/_/g, " ");
}

// Construir Intl.DateTimeFormat é caro (milissegundos por instância). Sem
// cache, cada célula construía dezenas por render — com muitos itens isso
// congelava a página inteira. `format()` em instância cacheada é barato.
const timeFmtCache = new Map<string, Intl.DateTimeFormat>();
const dayFmtCache = new Map<string, Intl.DateTimeFormat>();

function timeIn(zone: string, withDay = false): string {
  try {
    let timeFmt = timeFmtCache.get(zone);
    if (!timeFmt) {
      timeFmt = new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: zone,
      });
      timeFmtCache.set(zone, timeFmt);
    }
    const time = timeFmt.format(new Date());
    if (!withDay) return time;
    let dayFmt = dayFmtCache.get(zone);
    if (!dayFmt) {
      dayFmt = new Intl.DateTimeFormat("pt-BR", {
        weekday: "short",
        timeZone: zone,
      });
      dayFmtCache.set(zone, dayFmt);
    }
    return `${dayFmt.format(new Date())} ${time}`;
  } catch {
    return "—";
  }
}

export function WorldClockCell({ value, onChange }: WorldClockCellProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const anchorRef = useRef<HTMLButtonElement>(null);

  // Relógio "anda": re-renderiza a cada 30s enquanto houver fuso escolhido.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!value) return;
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, [value]);

  const zones = useMemo(() => listZones(), []);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/\s/g, "_");
    const list = q ? zones.filter((z) => z.toLowerCase().includes(q)) : zones;
    return list.slice(0, 60);
  }, [zones, search]);

  return (
    <div className="relative flex h-full items-center">
      <button
        ref={anchorRef}
        onClick={() => { setSearch(""); setOpen((v) => !v); }}
        className="flex h-full w-full items-center justify-center gap-1 px-2 text-xs text-ink-soft hover:bg-primary/5"
        title={value ?? "Escolher fuso horário"}
      >
        {value ? (
          <>
            <Globe size={12} className="shrink-0 text-ink-muted" />
            <span className="truncate">
              {cityLabel(value)} · {timeIn(value, true)}
            </span>
          </>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </button>

      {/* Só monta o conteúdo quando aberto: o JSX dos filhos é avaliado mesmo
          com o CellPopover fechado (que só devolve null), e a lista de fusos
          chama timeIn() para até 60 zonas — multiplicado por célula/render. */}
      {open && (
      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 w-64 rounded-lg border border-border bg-card p-2 shadow-lg"
      >
        <div className="relative mb-2">
          <Search
            size={12}
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            autoFocus
            type="text"
            placeholder="Buscar cidade/fuso…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded border border-border bg-surface pl-7 pr-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
          />
        </div>
        <div className="max-h-52 overflow-auto rounded border border-border">
          {filtered.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-ink-muted">
              Nenhum fuso encontrado.
            </p>
          ) : (
            filtered.map((z) => (
              <button
                key={z}
                onClick={() => { onChange(z); setOpen(false); }}
                className={`flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-[12px] hover:bg-surface ${
                  z === value ? "text-primary" : "text-ink"
                }`}
              >
                <span className="truncate">{cityLabel(z)}</span>
                <span className="shrink-0 tabular-nums text-ink-muted">{timeIn(z)}</span>
              </button>
            ))
          )}
        </div>
        {value && (
          <button
            onClick={() => { onChange(null); setOpen(false); }}
            className="mt-2 w-full rounded px-2 py-1.5 text-left text-[12px] text-danger hover:bg-surface"
          >
            Remover fuso
          </button>
        )}
      </CellPopover>
      )}
    </div>
  );
}
