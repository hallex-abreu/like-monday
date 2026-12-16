"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ClipboardPen, ExternalLink, Loader2, Plus } from "lucide-react";
import { CellPopover } from "./CellPopover";
import { api } from "@/lib/api";
import { useBoardStore } from "@/stores/boardStore";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import type { Doc } from "@/lib/types";

interface CreativeBriefCellProps {
  value: string | null; // id do documento de briefing vinculado
  onChange: (value: string | null) => void;
}

// Título + parágrafo no schema do TipTap.
function section(title: string, hint: string) {
  return [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: title }],
    },
    { type: "paragraph", content: [{ type: "text", text: hint }] },
  ];
}

// Template de briefing criativo (JSON nativo do editor de documentos).
const BRIEF_TEMPLATE = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Creative brief" }],
    },
    ...section("🎯 Objetivo", "O que esta peça/campanha precisa alcançar?"),
    ...section("👥 Público-alvo", "Para quem estamos falando? Perfil, dores e desejos."),
    ...section("💬 Mensagem principal", "A única coisa que o público deve lembrar."),
    ...section("🎨 Tom e estilo", "Referências visuais, tom de voz, o que evitar."),
    ...section("📦 Entregáveis", "Formatos e tamanhos esperados (ex: post, banner, vídeo)."),
    ...section("📅 Prazo", "Data de entrega e marcos intermediários."),
    ...section("🔗 Referências", "Links, exemplos e materiais de apoio."),
  ],
};

export function CreativeBriefCell({ value, onChange }: CreativeBriefCellProps) {
  const board = useBoardStore((s) => s.board);
  const { workspaces, fetch } = useWorkspaceStore();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (workspaces.length === 0) fetch();
  }, [workspaces.length, fetch]);

  const docs = workspaces.find((w) => w.id === board?.workspace_id)?.docs ?? [];
  const linked = docs.find((d) => String(d.id) === value) ?? null;

  async function createBrief() {
    if (!board || creating) return;
    setCreating(true);
    try {
      const doc = await api.post<Doc>("/docs", {
        workspace_id: board.workspace_id,
        title: `Creative brief — ${board.name}`,
      });
      // Semeia o template no doc recém-criado.
      await api.patch(`/docs/${doc.id}`, {
        content: JSON.stringify(BRIEF_TEMPLATE),
      });
      onChange(String(doc.id));
      setOpen(false);
      // Atualiza a lista de docs do workspace (sidebar e células doc).
      fetch();
      window.open(`/docs/${doc.id}`, "_blank", "noopener");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="relative flex h-full items-center">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        className="flex h-full w-full items-center gap-1.5 px-2 text-[13px] hover:bg-primary/5"
        title="Creative brief"
      >
        {value ? (
          <>
            <ClipboardPen size={14} className="shrink-0 text-ink-muted" />
            <span className="truncate text-primary">
              {linked?.title ?? "Briefing"}
            </span>
          </>
        ) : (
          <Plus size={16} className="mx-auto text-ink-soft/40" />
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 w-60 rounded-lg border border-border bg-card p-1 shadow-lg"
      >
        {value ? (
          <>
            <Link
              href={`/docs/${value}`}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-ink-soft hover:bg-surface hover:text-ink"
            >
              <ExternalLink size={14} /> Abrir briefing
            </Link>
            <button
              onClick={() => { onChange(null); setOpen(false); }}
              className="mt-1 w-full rounded border-t border-border px-2 py-1.5 text-left text-sm text-danger hover:bg-surface"
            >
              Desvincular
            </button>
          </>
        ) : (
          <button
            onClick={createBrief}
            disabled={creating}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-ink hover:bg-surface disabled:opacity-60"
          >
            {creating ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Criando briefing…
              </>
            ) : (
              <>
                <ClipboardPen size={14} /> Criar briefing com template
              </>
            )}
          </button>
        )}
      </CellPopover>
    </div>
  );
}
