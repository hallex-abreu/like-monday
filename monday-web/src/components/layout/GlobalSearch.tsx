"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, List, Table2, FileText } from "lucide-react";
import { api } from "@/lib/api";
import { useUIStore } from "@/stores/uiStore";
import { cn } from "@/lib/cn";

// ===== Tipos do GET /search (envelope { items, boards, docs }) =====

interface SearchItemHit {
  id: number;
  name: string;
  board_id: number;
  board_name: string;
  group_id: number;
  parent_id: number;
}

interface SearchBoardHit {
  id: number;
  name: string;
  workspace_id: number;
}

interface SearchDocHit {
  id: number;
  title: string;
  workspace_id: number;
}

interface SearchResponse {
  items: SearchItemHit[];
  boards: SearchBoardHit[];
  docs: SearchDocHit[];
}

// Entrada "achatada" (todas as seções em sequência) para o roving index
// da navegação por teclado ↑/↓/Enter.
interface FlatEntry {
  key: string;
  kind: "item" | "board" | "doc";
  label: string;
  sub?: string;
  href: string;
}

const EMPTY: SearchResponse = { items: [], boards: [], docs: [] };

// Busca global (⌘K). Fica montada no layout autenticado: registra o atalho de
// teclado e renderiza o palette apenas quando aberto — o palette remonta a cada
// abertura, zerando query/resultados sem precisar de efeitos de reset.
export function GlobalSearch() {
  const open = useUIStore((s) => s.searchOpen);
  const setSearchOpen = useUIStore((s) => s.setSearchOpen);

  // Atalho global ⌘K (mac) / Ctrl+K: alterna o palette.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const ui = useUIStore.getState();
        ui.setSearchOpen(!ui.searchOpen);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!open) return null;
  return <SearchPalette onClose={() => setSearchOpen(false)} />;
}

function SearchPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const timerRef = useRef<number | null>(null);
  const seqRef = useRef(0); // descarta respostas fora de ordem

  // Fecha com Esc de qualquer lugar do palette (mesmo padrão do Modal).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Limpa o debounce pendente ao desmontar.
  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  // Dispara a busca a partir do onChange (com debounce de 250ms) — evita
  // setState síncrono em efeito e mantém o fluxo todo no handler.
  function onQueryChange(raw: string) {
    setQuery(raw);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const q = raw.trim();
    seqRef.current++;
    if (q.length < 2) {
      // Backend exige mínimo de 2 caracteres — nem chamamos a API.
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const seq = seqRef.current;
    timerRef.current = window.setTimeout(async () => {
      try {
        const res = await api.get<SearchResponse>(
          `/search?q=${encodeURIComponent(q)}&limit=8`,
        );
        if (seq !== seqRef.current) return; // resposta antiga: ignora
        setResults({
          items: res?.items ?? [],
          boards: res?.boards ?? [],
          docs: res?.docs ?? [],
        });
        setActiveIndex(0);
        setLoading(false);
      } catch {
        if (seq !== seqRef.current) return;
        setResults(EMPTY);
        setLoading(false);
      }
    }, 250);
  }

  // Lista achatada na ordem visual: Itens → Boards → Docs.
  const flat: FlatEntry[] = [];
  if (results) {
    for (const it of results.items) {
      flat.push({
        key: `item-${it.id}`,
        kind: "item",
        label: it.name,
        sub: it.board_name,
        href: `/boards/${it.board_id}?item=${it.id}`,
      });
    }
    for (const b of results.boards) {
      flat.push({
        key: `board-${b.id}`,
        kind: "board",
        label: b.name,
        href: `/boards/${b.id}`,
      });
    }
    for (const d of results.docs) {
      flat.push({
        key: `doc-${d.id}`,
        kind: "doc",
        label: d.title,
        href: `/docs/${d.id}`,
      });
    }
  }
  const active = Math.min(activeIndex, Math.max(0, flat.length - 1));

  function go(href: string) {
    onClose();
    router.push(href);
  }

  function onInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex(Math.min(active + 1, Math.max(0, flat.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex(Math.max(active - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const entry = flat[active];
      if (entry) go(entry.href);
    }
  }

  const trimmed = query.trim();
  const hasResults = flat.length > 0;

  // Renderiza uma seção (rótulo + entradas) a partir da lista achatada.
  function renderSection(label: string, kind: FlatEntry["kind"]) {
    const entries = flat.filter((f) => f.kind === kind);
    if (entries.length === 0) return null;
    const Icon = kind === "item" ? List : kind === "board" ? Table2 : FileText;
    return (
      <div className="py-1">
        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          {label}
        </p>
        {entries.map((entry) => {
          const idx = flat.indexOf(entry);
          const isActive = idx === active;
          return (
            <button
              key={entry.key}
              type="button"
              // Mantém a opção ativa visível ao navegar com as setas.
              ref={(el) => {
                if (isActive) el?.scrollIntoView({ block: "nearest" });
              }}
              onClick={() => go(entry.href)}
              onMouseEnter={() => setActiveIndex(idx)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left transition-colors",
                isActive ? "bg-surface" : "hover:bg-surface",
              )}
            >
              <Icon size={15} className="shrink-0 text-ink-muted" />
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                {entry.label}
              </span>
              {entry.sub && (
                <span className="max-w-[40%] shrink-0 truncate text-[11px] text-ink-muted">
                  {entry.sub}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/40 p-4"
      onMouseDown={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Busca global"
    >
      <div
        className="mx-auto mt-[12vh] w-full max-w-xl overflow-hidden rounded-xl border border-border bg-card shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search size={17} className="shrink-0 text-ink-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Buscar itens, boards e docs…"
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
          />
          <kbd className="shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] text-ink-muted">
            Esc
          </kbd>
        </div>

        <div className="max-h-[50vh] overflow-y-auto p-1.5">
          {trimmed.length < 2 ? (
            <p className="px-3 py-6 text-center text-[13px] text-ink-muted">
              Digite pelo menos 2 caracteres para buscar.
            </p>
          ) : loading && !hasResults ? (
            <p className="px-3 py-6 text-center text-[13px] text-ink-muted">
              Buscando…
            </p>
          ) : !hasResults ? (
            <p className="px-3 py-6 text-center text-[13px] text-ink-muted">
              Nenhum resultado para “{trimmed}”.
            </p>
          ) : (
            <>
              {renderSection("Itens", "item")}
              {renderSection("Boards", "board")}
              {renderSection("Docs", "doc")}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
