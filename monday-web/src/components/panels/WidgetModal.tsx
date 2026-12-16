"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import type { Board, BoardFull, Widget, WidgetType } from "@/lib/types";

const GROUPABLE = ["status", "priority", "dropdown", "person"];
const LABELED = ["status", "priority", "dropdown"];

const typeOptions: { value: WidgetType; label: string }[] = [
  { value: "battery", label: "Bateria" },
  { value: "bars", label: "Gráfico de barras" },
  { value: "pie", label: "Pizza / Rosca" },
  { value: "trend", label: "Linha / Tendência" },
  { value: "number", label: "Números" },
];

const metricOptions: { value: "count" | "sum"; label: string }[] = [
  { value: "count", label: "Contagem de itens" },
  { value: "sum", label: "Soma de uma coluna" },
];

const granularityOptions: { value: "day" | "month"; label: string }[] = [
  { value: "month", label: "Por mês" },
  { value: "day", label: "Por dia" },
];

// Codifica/decodifica a coluna como "tipo::título" (casada entre boards).
const enc = (type: string, title: string) => `${type}::${title}`;
function dec(v: string): { type: string; title: string } | null {
  if (!v) return null;
  const i = v.indexOf("::");
  if (i < 0) return null;
  return { type: v.slice(0, i), title: v.slice(i + 2) };
}

export function WidgetModal({
  open,
  initial,
  boards,
  boardsCache,
  ensureBoard,
  onSave,
  onClose,
}: {
  open: boolean;
  initial: Widget | null;
  boards: Board[];
  boardsCache: Record<number, BoardFull>;
  ensureBoard: (boardId: number) => void;
  onSave: (widget: Widget) => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={initial ? "Editar widget" : "Adicionar widget"}>
      <WidgetForm
        key={initial?.id ?? "new"}
        initial={initial}
        boards={boards}
        boardsCache={boardsCache}
        ensureBoard={ensureBoard}
        onSave={onSave}
        onClose={onClose}
      />
    </Modal>
  );
}

function WidgetForm({
  initial,
  boards,
  boardsCache,
  ensureBoard,
  onSave,
  onClose,
}: {
  initial: Widget | null;
  boards: Board[];
  boardsCache: Record<number, BoardFull>;
  ensureBoard: (boardId: number) => void;
  onSave: (widget: Widget) => void;
  onClose: () => void;
}) {
  const optionsMap = useStatusOptionsStore((s) => s.options);

  const initColSel = initial?.col_title ? enc(initial.col_type ?? "", initial.col_title) : "";

  const [title, setTitle] = useState(initial?.title ?? "");
  const [type, setType] = useState<WidgetType>(initial?.type ?? "battery");
  const [boardIds, setBoardIds] = useState<number[]>(
    initial?.board_ids ?? (initial?.board_id ? [initial.board_id] : []),
  );
  const [groupSel, setGroupSel] = useState<string>(
    initial ? (initial.group_by === "group" ? "group" : initColSel) : "",
  );
  const [metric, setMetric] = useState<"count" | "sum">(initial?.metric ?? "count");
  const [numSel, setNumSel] = useState<string>(initial?.metric === "sum" ? initColSel : "");
  const [filterSel, setFilterSel] = useState<string>(
    initial?.metric !== "sum" && initial?.type === "number" ? initColSel : "",
  );
  const [filterLabel, setFilterLabel] = useState<string>(initial?.filter_label ?? "");
  const [dateSel, setDateSel] = useState<string>(initial?.type === "trend" ? initColSel : "");
  const [granularity, setGranularity] = useState<"day" | "month">(initial?.granularity ?? "month");

  // Carrega as colunas/opções de todos os boards conectados.
  useEffect(() => {
    boardIds.forEach((id) => ensureBoard(id));
  }, [boardIds, ensureBoard]);

  const primary = boardsCache[boardIds[0]];
  const cols = primary?.columns ?? [];
  const groupableCols = cols.filter((c) => GROUPABLE.includes(c.type));
  const numberCols = cols.filter((c) => c.type === "number");
  const labeledCols = cols.filter((c) => LABELED.includes(c.type));
  const dateCols = cols.filter((c) => c.type === "date");
  const typeLabel = typeOptions.find((t) => t.value === type)?.label ?? "Widget";

  function toggleBoard(id: number) {
    setBoardIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  // Opções de valor para o filtro de Números (rótulos da coluna no board principal).
  const filterCol = dec(filterSel);
  const filterColId = filterCol
    ? cols.find((c) => c.type === filterCol.type && c.title === filterCol.title)?.id
    : undefined;
  const labelOptions = filterColId
    ? [
        { value: "", label: "Selecione um valor" },
        ...(optionsMap[filterColId] ?? []).map((o) => ({ value: o.label, label: o.label, color: o.color })),
      ]
    : [];

  function handleSave() {
    if (boardIds.length === 0) return;
    const widget: Widget = {
      id: initial?.id ?? crypto.randomUUID(),
      type,
      title: title.trim() || typeLabel,
      board_ids: boardIds,
    };

    if (type === "number") {
      widget.metric = metric;
      if (metric === "sum") {
        const d = dec(numSel) ?? (numberCols[0] ? { type: "number", title: numberCols[0].title } : null);
        if (d) { widget.col_type = d.type; widget.col_title = d.title; }
      } else if (filterSel && filterLabel) {
        const d = dec(filterSel);
        if (d) { widget.col_type = d.type; widget.col_title = d.title; widget.filter_label = filterLabel; }
      }
    } else if (type === "trend") {
      const d = dec(dateSel) ?? (dateCols[0] ? { type: "date", title: dateCols[0].title } : null);
      if (d) { widget.col_type = d.type; widget.col_title = d.title; }
      widget.granularity = granularity;
    } else {
      const sel = groupSel || (groupableCols[0] ? enc(groupableCols[0].type, groupableCols[0].title) : "group");
      if (sel === "group") {
        widget.group_by = "group";
      } else {
        const d = dec(sel);
        widget.group_by = "column";
        if (d) { widget.col_type = d.type; widget.col_title = d.title; }
      }
    }
    onSave(widget);
  }

  return (
    <div className="flex flex-col gap-4">
      <Field label="Título" htmlFor="w-title">
        <Input id="w-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={typeLabel} />
      </Field>

      <Field label="Tipo" htmlFor="w-type">
        <Select value={type} onChange={(v) => setType(v)} options={typeOptions} />
      </Field>

      <Field label={`Boards conectados${boardIds.length ? ` (${boardIds.length})` : ""}`}>
        <div className="max-h-44 overflow-auto rounded-lg border border-border p-1">
          {boards.length === 0 ? (
            <p className="px-2 py-2 text-[13px] text-ink-muted">Nenhum board nesta área de trabalho.</p>
          ) : (
            boards.map((b) => (
              <label
                key={b.id}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] hover:bg-surface"
              >
                <input
                  type="checkbox"
                  checked={boardIds.includes(b.id)}
                  onChange={() => toggleBoard(b.id)}
                  className="h-4 w-4 accent-primary"
                />
                <span className="truncate text-ink">{b.name}</span>
              </label>
            ))
          )}
        </div>
      </Field>

      {type === "trend" && (
        <>
          <Field label="Coluna de data" htmlFor="w-datecol">
            <Select
              value={dateSel}
              onChange={(v) => setDateSel(v)}
              placeholder={dateCols.length ? "Selecione a coluna" : "Sem coluna de data"}
              options={dateCols.map((c) => ({ value: enc(c.type, c.title), label: c.title }))}
            />
          </Field>
          <Field label="Agrupar por" htmlFor="w-gran">
            <Select value={granularity} onChange={(v) => setGranularity(v)} options={granularityOptions} />
          </Field>
        </>
      )}

      {type !== "number" && type !== "trend" && (
        <Field label="Agrupar por" htmlFor="w-group">
          <Select
            value={groupSel}
            onChange={(v) => setGroupSel(v)}
            placeholder={groupableCols.length ? "Selecione" : "Apenas por grupo"}
            options={[
              { value: "group", label: "Grupo (dos boards)" },
              ...groupableCols.map((c) => ({ value: enc(c.type, c.title), label: c.title })),
            ]}
          />
        </Field>
      )}

      {type === "number" && (
        <>
          <Field label="Métrica" htmlFor="w-metric">
            <Select value={metric} onChange={(v) => setMetric(v)} options={metricOptions} />
          </Field>

          {metric === "sum" ? (
            <Field label="Coluna numérica" htmlFor="w-numcol">
              <Select
                value={numSel}
                onChange={(v) => setNumSel(v)}
                placeholder={numberCols.length ? "Selecione a coluna" : "Sem coluna numérica"}
                options={numberCols.map((c) => ({ value: enc(c.type, c.title), label: c.title }))}
              />
            </Field>
          ) : (
            <>
              <Field label="Filtrar por coluna (opcional)" htmlFor="w-filtercol">
                <Select
                  value={filterSel}
                  onChange={(v) => {
                    setFilterSel(v);
                    setFilterLabel("");
                  }}
                  placeholder="Sem filtro (contar todos)"
                  options={[
                    { value: "", label: "Sem filtro (contar todos)" },
                    ...labeledCols.map((c) => ({ value: enc(c.type, c.title), label: c.title })),
                  ]}
                />
              </Field>
              {filterSel && (
                <Field label="Valor" htmlFor="w-label">
                  <Select value={filterLabel} onChange={(v) => setFilterLabel(v)} options={labelOptions} />
                </Field>
              )}
            </>
          )}
        </>
      )}

      <div className="mt-1 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button onClick={handleSave} disabled={boardIds.length === 0}>
          {initial ? "Salvar" : "Adicionar"}
        </Button>
      </div>
    </div>
  );
}
