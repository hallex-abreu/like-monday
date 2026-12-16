"use client";

import { useCallback, useRef, useState } from "react";
import { Plus, Settings2, Check, X } from "lucide-react";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useBoardStore } from "@/stores/boardStore";
import type { Column } from "@/lib/types";
import { CellPopover } from "./CellPopover";

const COLOR_PALETTE = [
  "#fdab3d", "#00c875", "#e2445c", "#579bfc",
  "#ff642e", "#a25ddc", "#037f4c", "#9aadbd",
  "#66ccff", "#6161ff", "#c5c7d0", "#323338",
];

interface OptionsPopoverProps {
  column: Column;
  selected: string[] | string | null;
  multiple: boolean;
  emptyColor: string;
  emptyLabel: string;
  onSelect: (value: string[] | string | null) => void;
}

/**
 * Popover unificado de seleção de opções (status / dropdown / priority).
 *
 * - Lista as opções ativas (não-disabled) vindas do statusOptionsStore.
 * - Oferece "Limpar" (se houver seleção).
 * - Oferece "+ Nova opção" inline (cria com cor padrão da paleta).
 * - Oferece link "Gerenciar opções" que abre o StatusEditor (full) — só
 *   fecha o popover e dispara um evento que o parent (GroupSection) escuta.
 *   A célula em si nunca desmonta (sem return null), para evitar buracos no
 *   layout durante a transição.
 */
export function OptionsPopover({
  column,
  selected,
  multiple,
  emptyColor,
  emptyLabel,
  onSelect,
}: OptionsPopoverProps) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newColor, setNewColor] = useState(COLOR_PALETTE[0]);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const popoverId = `cell-options-${column.id}`;

  const { getOptions, create } = useStatusOptionsStore();
  const board = useBoardStore((s) => s.board);
  const options = getOptions(column.id);
  const active = options.filter((o) => !o.disabled);

  const selectedArr: string[] = Array.isArray(selected)
    ? selected
    : selected
      ? [selected]
      : [];

  function toggle(label: string) {
    if (multiple) {
      const next = selectedArr.includes(label)
        ? selectedArr.filter((l) => l !== label)
        : [...selectedArr, label];
      onSelect(next.length ? next : null);
    } else {
      onSelect(label);
      setOpen(false);
    }
  }

  async function handleCreateInline() {
    if (!board || !newLabel.trim()) return;
    const label = newLabel.trim();
    // Reusa o store; já tem proteção de duplicidade no backend.
    await create(board.id, column.id, label, newColor);
    setNewLabel("");
    setNewColor(COLOR_PALETTE[0]);
    setCreating(false);
    // Se for single, já seleciona a opção recém-criada.
    if (!multiple) onSelect(label);
  }

  // Handler estável do CellPopover.onClose (referência estável evita que o
  // useEffect de mousedown re-registre o listener a cada render).
  const handlePopoverClose = useCallback(() => {
    setOpen(false);
    setCreating(false);
    setNewLabel("");
  }, []);

  function handleAnchorClick() {
    setOpen((v) => !v);
    // Auto-entrar em modo "criar" quando o popover abre e não há opções.
    // Derivado durante o render abaixo (em `creating`).
  }

  // Engrenagem: só fecha o popover e dispara o evento para abrir o
  // StatusEditor montado pelo parent. Não desmonta a célula.
  const handleOpenManager = useCallback(() => {
    setOpen(false);
    setCreating(false);
    setNewLabel("");
    window.dispatchEvent(
      new CustomEvent("monday:open-options-editor", {
        detail: { columnId: column.id },
      }),
    );
  }, [column.id]);

  return (
    <div className="relative h-full">
      <button
        ref={anchorRef}
        onClick={handleAnchorClick}
        className="flex h-full w-full flex-wrap items-center justify-center gap-1 px-2 py-1 text-xs"
      >
        {selectedArr.length === 0 ? (
          <span className="text-ink-muted">{emptyLabel}</span>
        ) : multiple ? (
          selectedArr.map((label) => {
            const opt = options.find((o) => o.label === label);
            return (
              <span
                key={label}
                className="rounded px-1.5 py-0.5 font-medium text-white"
                style={{ backgroundColor: opt?.color ?? "#808080" }}
              >
                {label}
              </span>
            );
          })
        ) : (
          <span
            className="rounded px-1.5 py-0.5 font-medium text-white"
            style={{
              backgroundColor:
                options.find((o) => o.label === selectedArr[0])?.color ?? emptyColor,
            }}
          >
            {selectedArr[0]}
          </span>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={handlePopoverClose}
        anchorRef={anchorRef}
        popoverId={popoverId}
        className="w-96 rounded-lg border border-border bg-card p-1.5 shadow-lg"
      >
        {active.length === 0 && !creating && (
          <p className="px-2 py-1.5 text-xs text-ink-muted">
            Nenhuma opção ativa.
          </p>
        )}

        {active.map((o) => {
          const isSelected = selectedArr.includes(o.label);
          return (
            <button
              key={o.id}
              onClick={() => toggle(o.label)}
              title={o.label}
              className="mb-1 flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-xs font-medium text-white"
              style={{ backgroundColor: o.color }}
            >
              <span className="truncate">{o.label}</span>
              {isSelected && <Check size={12} className="shrink-0" />}
            </button>
          );
        })}

        {selectedArr.length > 0 && !creating && (
          <button
            onClick={() => {
              onSelect(null);
              setOpen(false);
            }}
            className="mb-1 flex w-full items-center justify-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-white"
            style={{ backgroundColor: emptyColor }}
          >
            <X size={12} /> Limpar
          </button>
        )}

        {!creating ? (
          <div className="mt-1 flex items-center gap-1 border-t border-border pt-1">
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex flex-1 items-center justify-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-primary hover:bg-primary-soft"
            >
              <Plus size={12} /> Nova opção
            </button>
            <button
              type="button"
              onClick={handleOpenManager}
              className="rounded p-1.5 text-ink-soft hover:bg-surface hover:text-ink"
              title="Gerenciar opções (engrenagem)"
            >
              <Settings2 size={12} />
            </button>
          </div>
        ) : (
          <div className="mt-1 space-y-1 border-t border-border pt-1">
            <div className="flex flex-wrap gap-1">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  onClick={() => setNewColor(c)}
                  className="h-4 w-4 rounded-full transition-transform hover:scale-110"
                  style={{
                    backgroundColor: c,
                    outline: newColor === c ? `2px solid ${c}` : undefined,
                    outlineOffset: "1px",
                  }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <input
                autoFocus
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreateInline();
                  if (e.key === "Escape") setCreating(false);
                }}
                placeholder="Nome da opção"
                className="flex-1 rounded border border-border px-1.5 py-1 text-xs outline-none focus:border-primary"
              />
              <button
                onClick={handleCreateInline}
                disabled={!newLabel.trim()}
                className="rounded bg-primary px-2 py-1 text-xs font-medium text-white disabled:opacity-40"
              >
                Criar
              </button>
            </div>
          </div>
        )}
      </CellPopover>
    </div>
  );
}
