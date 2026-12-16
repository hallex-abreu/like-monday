import type { Doc, Employee, LocationValue, StatusOption, TimelineValue } from "./types";

// Construir Intl.DateTimeFormat é caro; cacheia por fuso (ver WorldClockCell).
const worldClockFmtCache = new Map<string, Intl.DateTimeFormat>();

// Formata uma data ISO curta ("YYYY-MM-DD" ou data completa) para pt-BR curto.
function formatDateShort(value: string): string {
  const iso = value.includes("T") ? value : `${value}T00:00:00`;
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// Converte o valor cru de uma célula numa string legível para exibição.
// Usado pelo painel lateral (histórico/atividade) e pelo espelho de colunas
// na célula connect_boards. Dependências opcionais (members/docs/statusOptions)
// são injetadas pelo chamador quando aplicável.
export function formatCellValue(
  value: unknown,
  type: string,
  ctx?: { members?: Employee[]; docs?: Doc[]; statusOptions?: StatusOption[] },
): string {
  if (value === null || value === undefined || value === "") return "—";
  const raw = String(value);

  switch (type) {
    case "person": {
      const m = ctx?.members?.find((x) => String(x.id) === raw);
      return m ? m.name : raw;
    }
    case "doc": {
      const d = ctx?.docs?.find((x) => String(x.id) === raw);
      return d ? d.title : raw;
    }
    case "status":
    case "priority": {
      const opt = ctx?.statusOptions?.find((o) => o.label === raw);
      return opt?.label ?? raw;
    }
    case "dropdown": {
      try {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr.join(", ");
      } catch {
        /* não é JSON */
      }
      return raw;
    }
    case "world_clock": {
      // Valor = fuso IANA; exibe cidade + hora atual nesse fuso.
      try {
        let fmt = worldClockFmtCache.get(raw);
        if (!fmt) {
          fmt = new Intl.DateTimeFormat("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: raw,
          });
          worldClockFmtCache.set(raw, fmt);
        }
        const time = fmt.format(new Date());
        const city = (raw.split("/").pop() ?? raw).replace(/_/g, " ");
        return `${city} · ${time}`;
      } catch {
        return raw;
      }
    }
    case "creative_brief": {
      const d = ctx?.docs?.find((x) => String(x.id) === raw);
      return d ? d.title : "Briefing";
    }
    case "button":
      // Botão não tem valor de célula.
      return "—";
    case "location": {
      try {
        const l = JSON.parse(raw) as LocationValue;
        return l.address ?? `${l.lat ?? "?"}, ${l.lng ?? "?"}`;
      } catch {
        return raw;
      }
    }
    case "date":
      return formatDateShort(raw);
    case "timeline": {
      try {
        const t = JSON.parse(raw) as TimelineValue;
        const start = t.start ? formatDateShort(t.start) : "";
        const end = t.end ? formatDateShort(t.end) : "";
        if (start && end) return `${start} – ${end}`;
        return start || end || raw;
      } catch {
        return raw;
      }
    }
    case "confirmation":
      return raw === "true" ? "✓" : "";
    default:
      return raw;
  }
}
