"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlignLeft,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  ClipboardPen,
  Clock,
  FileText,
  Fingerprint,
  Flag,
  Globe,
  Hash,
  Link2,
  List,
  Loader2,
  Map,
  MapPin,
  Mail,
  MousePointerClick,
  Paperclip,
  Phone,
  Search,
  Star,
  StickyNote,
  Tag,
  Type,
  Users,
  X,
  Languages,
  Tags,
  MessagesSquare,
  UserPlus,
  Wand2,
  Smile,
  FileSearch,
  Files,
  PenLine,
  ScanText,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useBoardStore } from "@/stores/boardStore";
import { useUIStore } from "@/stores/uiStore";
import { AI_ACTIONS } from "@/lib/aiActions";
import type { AiAction, ColumnType } from "@/lib/types";

interface ColumnMeta {
  value: ColumnType;
  label: string;
  description: string;
  icon: LucideIcon;
  color: string; // cor do quadradinho do ícone
  aiAction?: AiAction; // quando presente, cria uma coluna `ai` com esta ação
}

// Ícone de cada bloco de IA (a categoria em si é montada a partir de AI_ACTIONS).
const AI_ICON: Record<AiAction, LucideIcon> = {
  translate: Languages,
  summarize: FileText,
  assign_labels: Tags,
  prioritize: Flag,
  summarize_updates: MessagesSquare,
  assign_people: UserPlus,
  custom_prompt: Sparkles,
  sentiment: Smile,
  extract_from_file: FileSearch,
  generate_docs: Files,
  improve_text: Wand2,
  write: PenLine,
  extract_info: ScanText,
};

interface Category {
  title: string;
  items: ColumnMeta[];
}

// Chave única por card. Colunas de IA compartilham value "ai", então usamos a
// ação para diferenciá-las (React keys + estado de "adicionando").
const keyOf = (m: ColumnMeta): string => m.aiAction ?? m.value;

// Central de colunas, no espírito da "column center" do monday:
// cards com ícone, descrição e botão de adicionar, agrupados por categoria.
const CATEGORIES: Category[] = [
  {
    title: "Em destaque",
    items: [
      { value: "text", label: "Texto", description: "Informações curtas: nomes, referências, observações.", icon: Type, color: "#00c875" },
      { value: "button", label: "Botão", description: "Executa uma ação ao clicar: mover de grupo ou mudar status.", icon: MousePointerClick, color: "#a25ddc" },
      { value: "number", label: "Números", description: "Valores, custos, estimativas de tempo e mais.", icon: Hash, color: "#579bfc" },
    ],
  },
  {
    title: "Essenciais",
    items: [
      { value: "status", label: "Status", description: "Uma visão clara do andamento de cada item.", icon: Tag, color: "#00c875" },
      { value: "priority", label: "Prioridade", description: "Priorize tarefas e foque no que importa.", icon: Flag, color: "#fdab3d" },
      { value: "dropdown", label: "Lista suspensa", description: "Rótulos e categorias com opções personalizadas.", icon: List, color: "#a25ddc" },
      { value: "person", label: "Pessoa", description: "Atribua responsáveis e melhore o trabalho em equipe.", icon: Users, color: "#0073ea" },
      { value: "doc", label: "Documento", description: "Conecte um documento a cada item do board.", icon: FileText, color: "#579bfc" },
      { value: "timeline", label: "Cronograma", description: "Visualize o início e o fim de cada trabalho.", icon: CalendarRange, color: "#9d50dd" },
      { value: "date", label: "Data", description: "Defina datas, prazos e entregas para cada item.", icon: CalendarDays, color: "#00c875" },
      { value: "long_text", label: "Texto longo", description: "Adicione anotações e detalhes sem limite de espaço.", icon: AlignLeft, color: "#66ccff" },
      { value: "connect_boards", label: "Conectar quadros", description: "Vincule um item de outro board e espelhe colunas dele.", icon: Link2, color: "#e2445c" },
      { value: "notes", label: "Meeting notes", description: "Notas de reunião por item, com autor e data.", icon: StickyNote, color: "#ff642e" },
      { value: "creative_brief", label: "Creative brief", description: "Cria um briefing criativo com template pronto.", icon: ClipboardPen, color: "#7e3b8a" },
    ],
  },
  {
    title: "Super úteis",
    items: [
      { value: "confirmation", label: "Sinal de confirmação", description: "Checkbox para marcar itens concluídos ou aprovados.", icon: CheckSquare, color: "#fdab3d" },
      { value: "link", label: "Link", description: "Guarde URLs com rótulo e abra em um clique.", icon: Link2, color: "#0073ea" },
      { value: "world_clock", label: "Relógio mundial", description: "Mostre a hora atual de um fuso em qualquer lugar do mundo.", icon: Globe, color: "#00d1d1" },
      { value: "auto_id", label: "ID do elemento", description: "Identificador único automático para cada item.", icon: Fingerprint, color: "#66ccff" },
      { value: "phone", label: "Telefone", description: "Ligue para contatos direto do board.", icon: Phone, color: "#00c875" },
      { value: "location", label: "Local", description: "Endereços e localizações dos seus itens.", icon: MapPin, color: "#e2445c" },
      { value: "file", label: "Arquivos", description: "Anexe arquivos e documentos aos elementos.", icon: Paperclip, color: "#ff642e" },
      { value: "email", label: "E-mail", description: "Envie e-mails para contatos em um clique.", icon: Mail, color: "#579bfc" },
      { value: "rating", label: "Avaliação", description: "Classifique itens com estrelas.", icon: Star, color: "#fdab3d" },
      { value: "hour", label: "Horas", description: "Registre durações e estimativas de tempo.", icon: Clock, color: "#9d50dd" },
      { value: "country", label: "País", description: "Associe um país a cada item, com bandeira.", icon: Map, color: "#00c875" },
    ],
  },
  {
    title: "Alimentado por IA",
    items: AI_ACTIONS.map((a) => ({
      value: "ai" as ColumnType,
      label: a.label,
      description: a.description,
      icon: AI_ICON[a.action],
      color: a.color,
      aiAction: a.action,
    })),
  },
];

export function AddColumnModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const addColumn = useBoardStore((s) => s.addColumn);
  const toast = useUIStore((s) => s.toast);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q),
      ),
    })).filter((cat) => cat.items.length > 0);
  }, [search]);

  async function handleAdd(meta: ColumnMeta) {
    if (adding) return;
    setAdding(keyOf(meta));
    try {
      await addColumn(
        meta.label,
        meta.value,
        meta.aiAction ? { action: meta.aiAction } : undefined,
      );
      toast(`Coluna "${meta.label}" adicionada ao quadro.`);
      onClose();
      setSearch("");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Falha ao adicionar coluna.", "error");
    } finally {
      setAdding(null);
    }
  }

  if (!open) return null;

  return (
    <div
      data-cell-popover-ignore
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 motion-safe:animate-[fadeIn_.15s_ease-out]"
      onMouseDown={onClose}
    >
      <div
        className="flex max-h-[calc(100vh-3rem)] w-full max-w-3xl flex-col rounded-md border border-border bg-card shadow-xl motion-safe:animate-[fadeIn_.2s_ease-out]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">Central de colunas</h2>
            <p className="text-[12px] text-ink-soft">
              Escolha um tipo de coluna para adicionar ao quadro.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-ink-soft transition-colors hover:bg-surface hover:text-ink"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="shrink-0 px-5 pt-4">
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              autoFocus
              type="text"
              placeholder="Buscar tipo de coluna…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-md border border-border bg-surface py-2 pl-9 pr-3 text-sm text-ink outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="overflow-y-auto px-5 pb-5">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-soft">
              Nenhum tipo de coluna encontrado para “{search}”.
            </p>
          ) : (
            filtered.map((cat) => (
              <div key={cat.title} className="mt-5 first:mt-4">
                <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-muted">
                  {cat.title}
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {cat.items.map((meta) => {
                    const Icon = meta.icon;
                    const k = keyOf(meta);
                    const busy = adding === k;
                    return (
                      <button
                        key={k}
                        onClick={() => handleAdd(meta)}
                        disabled={adding !== null}
                        className="group flex items-start gap-3 rounded-md border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary-soft/20 disabled:opacity-60"
                      >
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-white"
                          style={{ backgroundColor: meta.color }}
                        >
                          {busy ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            <Icon size={16} strokeWidth={1.75} />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="text-[13px] font-medium text-ink">
                              {meta.label}
                            </span>
                            <span className="hidden text-[11px] font-medium text-primary group-hover:inline">
                              + Adicionar ao quadro
                            </span>
                          </span>
                          <span className="mt-0.5 block truncate text-[12px] text-ink-soft">
                            {meta.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
