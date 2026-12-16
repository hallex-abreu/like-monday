"use client";

import { useRef, useState } from "react";
import { Sparkles, Copy, Check, RefreshCw, Loader2, Settings2 } from "lucide-react";
import { CellPopover } from "./CellPopover";
import { Select, type SelectOption } from "@/components/ui/Select";
import { useBoardStore } from "@/stores/boardStore";
import { useMembersStore } from "@/stores/membersStore";
import { useAIStore } from "@/stores/aiStore";
import { useUIStore } from "@/stores/uiStore";
import { api } from "@/lib/api";
import { formatCellValue } from "@/lib/formatCellValue";
import {
  buildAiPrompt,
  getAiActionMeta,
  toPlainText,
} from "@/lib/aiActions";
import type {
  AiColumnSettings,
  Column,
  Employee,
  ItemUpdate,
  ItemValues,
} from "@/lib/types";

interface AiCellProps {
  column: Column;
  values: ItemValues;
  value: string | null;
  onChange: (value: string) => void;
  itemId?: number;
}

// Tipos que não fazem sentido como origem de texto para a IA.
const NON_SOURCE = new Set(["ai", "button", "auto_id", "file"]);

export function AiCell({ column, values, value, onChange, itemId }: AiCellProps) {
  const board = useBoardStore((s) => s.board);
  const updateColumnSettings = useBoardStore((s) => s.updateColumnSettings);
  const members = useMembersStore((s) => s.members);
  const generate = useAIStore((s) => s.generate);
  const generateFromFile = useAIStore((s) => s.generateFromFile);
  const toast = useUIStore((s) => s.toast);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);

  const settings = (column.settings ?? {}) as AiColumnSettings;
  const meta = getAiActionMeta(settings.action);

  // Persiste alteração de config (nível da coluna) — vale para todas as linhas.
  function patchSettings(patch: Partial<AiColumnSettings>) {
    updateColumnSettings(column.id, { ...settings, ...patch });
  }

  // Texto legível de uma coluna qualquer (texto longo vira texto puro).
  function columnText(col: Column, raw: unknown): string {
    if (col.type === "long_text") return toPlainText(raw);
    const formatted = formatCellValue(raw, col.type, {
      members: members as Employee[],
    });
    return formatted === "—" ? "" : formatted;
  }

  // "Extrair de arquivo" opera sobre uma coluna de ARQUIVO; os demais blocos
  // com origem operam sobre colunas de texto/dados.
  const isFileAction = settings.action === "extract_from_file";
  const sourceOptions: SelectOption<number>[] = (board?.columns ?? [])
    .filter((c) =>
      c.id !== column.id &&
      (isFileAction ? c.type === "file" : !NON_SOURCE.has(c.type)),
    )
    .map((c) => ({ value: c.id, label: c.title }));

  async function handleGenerate() {
    setBusy(true);
    setErr(null);
    try {
      // Bloco de arquivo: lê o(s) arquivo(s) anexado(s) da coluna de origem e
      // manda o primeiro para a IA (o backend lê os bytes e envia ao provedor).
      if (isFileAction) {
        const fileCol = board?.columns.find(
          (c) => c.id === settings.source_column_id,
        );
        const rawFiles = fileCol ? values[String(fileCol.id)] : null;
        const ids = Array.isArray(rawFiles)
          ? rawFiles.filter((x) => Number.isFinite(x))
          : [];
        if (ids.length === 0) {
          toast("Anexe um arquivo nesta linha para extrair.", "error");
          return;
        }
        const instruction =
          (settings.prompt ?? "").trim() || "os dados principais";
        const filePrompt = `Extraia a seguinte informação do arquivo anexado: ${instruction}. Responda apenas com o resultado, sem explicações.`;
        const text = await generateFromFile(filePrompt, ids[0] as number);
        onChange(text);
        return;
      }

      const item = board?.items.find((i) => i.id === itemId);
      const itemName = item?.name ?? "";

      const allFields = (board?.columns ?? [])
        .filter((c) => c.type !== "ai" && c.type !== "button")
        .map((c) => {
          const text = columnText(c, values[String(c.id)]);
          return text ? `- ${c.title}: ${text}` : null;
        })
        .filter(Boolean)
        .join("\n");

      const sourceCol = board?.columns.find(
        (c) => c.id === settings.source_column_id,
      );
      const sourceText = sourceCol
        ? columnText(sourceCol, values[String(sourceCol.id)])
        : "";

      // Só o bloco "resumir atualizações" precisa buscar a thread do item.
      let updatesText = "";
      if (settings.action === "summarize_updates" && board && itemId) {
        try {
          const updates = await api.get<ItemUpdate[]>(
            `/boards/${board.id}/items/${itemId}/updates`,
          );
          updatesText = (updates ?? [])
            .map((u) => `${u.author_name}: ${toPlainText(u.body)}`)
            .join("\n");
        } catch {
          updatesText = "";
        }
      }

      const prompt = buildAiPrompt({
        itemName,
        sourceText,
        allFields,
        members: members.map((m) => m.name),
        updatesText,
        settings,
      });

      const text = await generate(prompt);
      onChange(text);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Falha ao gerar.";
      setErr(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }

  const needsSourceMissing = meta.needsSource && !settings.source_column_id;

  return (
    <div className="relative flex h-full items-center">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        className="flex h-full w-full items-center gap-1.5 px-2 text-left text-[13px] hover:bg-primary/5"
        title={meta.label}
      >
        {value ? (
          <span className="line-clamp-2 text-ink">{value}</span>
        ) : (
          <span className="flex items-center gap-1 text-primary/80">
            <Sparkles size={13} /> Gerar
          </span>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 w-80 rounded-lg border border-border bg-card p-3 shadow-lg"
      >
        <div className="mb-2 flex items-center gap-2">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-white"
            style={{ backgroundColor: meta.color }}
          >
            <Sparkles size={13} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">
              {meta.label}
            </p>
            <p className="truncate text-[11px] text-ink-muted">
              {meta.description}
            </p>
          </div>
        </div>

        {/* Config (nível da coluna) */}
        <div className="space-y-2 border-t border-border pt-2">
          {meta.needsSource && (
            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-ink-soft">
                <Settings2 size={11} />{" "}
                {isFileAction ? "Coluna de arquivo" : "Coluna de origem"}
              </span>
              <Select<number>
                value={settings.source_column_id ?? 0}
                options={sourceOptions}
                onChange={(v) => patchSettings({ source_column_id: v })}
                placeholder={
                  isFileAction
                    ? "Escolha a coluna de arquivo…"
                    : "Escolha a coluna…"
                }
                className="h-8"
              />
            </label>
          )}

          {meta.needsLanguage && (
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                Idioma de destino
              </span>
              <input
                value={settings.language ?? ""}
                onChange={(e) => patchSettings({ language: e.target.value })}
                placeholder="Português"
                className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
              />
            </label>
          )}

          {meta.needsInstruction && (
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-soft">
                Instrução
              </span>
              <textarea
                value={settings.prompt ?? ""}
                onChange={(e) => patchSettings({ prompt: e.target.value })}
                rows={2}
                placeholder={meta.outputHint ?? "Descreva o que a IA deve fazer…"}
                className="w-full resize-y rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
              />
            </label>
          )}
        </div>

        <button
          onClick={handleGenerate}
          disabled={busy || needsSourceMissing}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Gerando…
            </>
          ) : value ? (
            <>
              <RefreshCw size={14} /> Gerar novamente
            </>
          ) : (
            <>
              <Sparkles size={14} /> Gerar
            </>
          )}
        </button>
        {needsSourceMissing && (
          <p className="mt-1 text-[11px] text-ink-muted">
            Escolha a coluna de origem para habilitar.
          </p>
        )}

        {err && (
          <div className="mt-2 rounded-md border border-danger/30 bg-danger/5 p-2">
            <p className="text-[11px] font-medium text-danger">Erro ao gerar</p>
            <p className="mt-0.5 break-words text-[11px] text-ink-soft">{err}</p>
          </div>
        )}

        {value && (
          <div className="mt-3 border-t border-border pt-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] font-medium text-ink-soft">
                Resultado
              </span>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-soft hover:bg-surface hover:text-ink"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? "Copiado" : "Copiar"}
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded bg-surface p-2 text-[12px] text-ink">
              {value}
            </div>
          </div>
        )}
      </CellPopover>
    </div>
  );
}
