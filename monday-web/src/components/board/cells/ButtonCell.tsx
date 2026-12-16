"use client";

import { useRef, useState } from "react";
import { Loader2, Settings2, Zap } from "lucide-react";
import { CellPopover } from "./CellPopover";
import { useBoardStore } from "@/stores/boardStore";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useUIStore } from "@/stores/uiStore";
import { useCanEdit } from "@/lib/permissions";
import type { ButtonSettings, Column } from "@/lib/types";

interface ButtonCellProps {
  column: Column;
  itemId?: number;
}

const BUTTON_COLORS = [
  "#0073ea", "#00c875", "#e2445c", "#fdab3d", "#a25ddc", "#579bfc",
];

/**
 * Coluna Botão: dispara uma ação (mover para grupo / mudar status) ao clicar.
 * A config fica em column.settings (ButtonSettings) e a execução é feita no
 * backend (POST /boards/{id}/columns/{colId}/press), que reusa as ações da
 * engine de automações.
 */
export function ButtonCell({ column, itemId }: ButtonCellProps) {
  const board = useBoardStore((s) => s.board);
  const pressButton = useBoardStore((s) => s.pressButton);
  const updateColumnSettings = useBoardStore((s) => s.updateColumnSettings);
  const getOptions = useStatusOptionsStore((s) => s.getOptions);
  const fetchOptions = useStatusOptionsStore((s) => s.fetch);
  const toast = useUIStore((s) => s.toast);
  const canEdit = useCanEdit();

  const cfg = (column.settings ?? {}) as ButtonSettings;
  const configured =
    (cfg.action === "move_to_group" && (cfg.group_id ?? 0) > 0) ||
    (cfg.action === "set_status" && (cfg.column_id ?? 0) > 0 && !!cfg.value);

  const [pressing, setPressing] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);

  // Rascunho da configuração.
  const [draft, setDraft] = useState<ButtonSettings>({});

  const statusColumns = (board?.columns ?? []).filter(
    (c) => c.type === "status" || c.type === "priority",
  );
  const groups = board?.groups ?? [];
  const draftOptions = draft.column_id ? getOptions(draft.column_id) : [];

  function openConfig() {
    setDraft({
      label: cfg.label ?? "",
      color: cfg.color ?? BUTTON_COLORS[0],
      action: cfg.action ?? "move_to_group",
      group_id: cfg.group_id ?? groups[0]?.id,
      column_id: cfg.column_id ?? statusColumns[0]?.id,
      value: cfg.value ?? "",
    });
    if (board && (cfg.column_id ?? statusColumns[0]?.id)) {
      fetchOptions(board.id, cfg.column_id ?? statusColumns[0].id);
    }
    setConfigOpen(true);
  }

  async function saveConfig() {
    await updateColumnSettings(column.id, { ...draft });
    setConfigOpen(false);
    toast("Botão configurado.");
  }

  async function press() {
    if (!itemId || pressing) return;
    setPressing(true);
    try {
      await pressButton(column.id, itemId);
      toast(
        cfg.action === "move_to_group"
          ? "Item movido."
          : "Status atualizado.",
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Falha ao executar.", "error");
    } finally {
      setPressing(false);
    }
  }

  const draftValid =
    (draft.action === "move_to_group" && (draft.group_id ?? 0) > 0) ||
    (draft.action === "set_status" && (draft.column_id ?? 0) > 0 && !!draft.value);

  return (
    <div className="relative flex h-full items-center justify-center px-1">
      {configured ? (
        <button
          ref={anchorRef}
          onClick={press}
          onContextMenu={(e) => {
            // Botão direito reabre a configuração (só para quem edita).
            if (canEdit) { e.preventDefault(); openConfig(); }
          }}
          disabled={pressing || !itemId}
          title={canEdit ? "Clique para executar · botão direito para configurar" : undefined}
          className="flex max-w-full items-center gap-1 truncate rounded px-3 py-1 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          style={{ backgroundColor: cfg.color || BUTTON_COLORS[0] }}
        >
          {pressing ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <Zap size={12} />
          )}
          <span className="truncate">{cfg.label || "Executar"}</span>
        </button>
      ) : canEdit ? (
        <button
          ref={anchorRef}
          onClick={openConfig}
          className="flex items-center gap-1 rounded border border-dashed border-border px-2 py-1 text-[11px] text-ink-muted hover:border-primary hover:text-primary"
        >
          <Settings2 size={11} /> Configurar
        </button>
      ) : (
        <span className="text-ink-muted">—</span>
      )}

      <CellPopover
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        anchorRef={anchorRef}
        className="z-50 w-72 rounded-lg border border-border bg-card p-3 shadow-lg"
      >
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          Configurar botão
        </p>
        <div className="space-y-2">
          <input
            type="text"
            placeholder="Texto do botão (ex: Concluir)"
            value={draft.label ?? ""}
            onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
            className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
          />

          <div className="flex items-center gap-1.5">
            {BUTTON_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setDraft((d) => ({ ...d, color: c }))}
                className={`h-6 w-6 rounded-full border-2 ${
                  draft.color === c ? "border-ink" : "border-transparent"
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Cor ${c}`}
              />
            ))}
          </div>

          <select
            value={draft.action ?? "move_to_group"}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                action: e.target.value as ButtonSettings["action"],
              }))
            }
            className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
          >
            <option value="move_to_group">Mover item para um grupo</option>
            <option value="set_status">Mudar um status</option>
          </select>

          {draft.action === "move_to_group" ? (
            <select
              value={draft.group_id ?? ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, group_id: Number(e.target.value) || undefined }))
              }
              className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
            >
              <option value="">Grupo de destino…</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.title}</option>
              ))}
            </select>
          ) : (
            <>
              <select
                value={draft.column_id ?? ""}
                onChange={(e) => {
                  const id = Number(e.target.value) || undefined;
                  setDraft((d) => ({ ...d, column_id: id, value: "" }));
                  if (board && id) fetchOptions(board.id, id);
                }}
                className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
              >
                <option value="">Coluna de status…</option>
                {statusColumns.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
              <select
                value={draft.value ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, value: e.target.value }))}
                disabled={!draft.column_id}
                className="w-full rounded border border-border bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-primary disabled:opacity-50"
              >
                <option value="">Novo valor…</option>
                {draftOptions.map((o) => (
                  <option key={o.id} value={o.label}>{o.label}</option>
                ))}
              </select>
            </>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              onClick={() => setConfigOpen(false)}
              className="rounded border border-border px-3 py-1.5 text-[12px] text-ink hover:bg-surface"
            >
              Cancelar
            </button>
            <button
              onClick={saveConfig}
              disabled={!draftValid}
              className="rounded bg-primary px-3 py-1.5 text-[12px] font-medium text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Salvar
            </button>
          </div>
        </div>
      </CellPopover>
    </div>
  );
}
