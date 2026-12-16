"use client";

import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import type { BoardFull, CellValue, FormSettings } from "@/lib/types";
import { useBoardStore } from "@/stores/boardStore";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { Button } from "@/components/ui/Button";
import { Field, FieldInput, inputClass } from "@/components/board/form/FormFields";

export function FormView({ board }: { board: BoardFull }) {
  const addItem = useBoardStore((s) => s.addItem);
  const updateItemValue = useBoardStore((s) => s.updateItemValue);
  const getOptions = useStatusOptionsStore((s) => s.getOptions);

  // Respeita a seleção do admin: se a view tiver `settings.visible_columns`,
  // mostra só essas; senão, mostra todas as colunas do board.
  const fields = useMemo(() => {
    const formView = board.views.find((v) => v.type === "form");
    const settings = (formView?.settings ?? {}) as FormSettings;
    const visible = settings.visible_columns;

    // Tipos sem sentido num formulário (ação/estado interno do board).
    const all = board.columns.filter(
      (c) => !["button", "world_clock", "creative_brief"].includes(c.type),
    );
    if (visible && Array.isArray(visible) && visible.length > 0) {
      const set = new Set(visible);
      return all
        .filter((c) => set.has(c.id))
        // preserva a ordem original das colunas do board
        .sort((a, b) => a.position - b.position);
    }
    return all;
  }, [board.columns, board.views]);
  const firstGroupId = board.groups[0]?.id ?? 0;

  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState<number>(firstGroupId);
  const [values, setValues] = useState<Record<number, CellValue>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function setValue(columnId: number, value: CellValue) {
    setValues((v) => ({ ...v, [columnId]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !groupId) return;
    setBusy(true);
    try {
      const item = await addItem(groupId, trimmed);
      if (item) {
        for (const [colId, value] of Object.entries(values)) {
          if (value === null || value === "" || value === undefined) continue;
          await updateItemValue(item.id, Number(colId), value);
        }
      }
      setName("");
      setValues({});
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    } finally {
      setBusy(false);
    }
  }

  if (board.groups.length === 0) {
    return (
      <p className="text-sm text-ink-soft">
        Crie ao menos um grupo no board para receber as respostas do formulário.
      </p>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto max-w-xl rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <h2 className="mb-1 text-lg font-semibold text-ink">{board.name}</h2>
      <p className="mb-6 text-[13px] text-ink-muted">
        Preencha os campos abaixo para criar um novo item.
      </p>

      <Field label="Nome do item" required>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Digite o nome…"
          className={inputClass}
        />
      </Field>

      {fields.map((col) => (
        <Field key={col.id} label={col.title}>
          <FieldInput
            type={col.type}
            value={values[col.id] ?? null}
            options={getOptions(col.id)}
            onChange={(v) => setValue(col.id, v)}
          />
        </Field>
      ))}

      <Field label="Grupo de destino">
        <select
          value={groupId}
          onChange={(e) => setGroupId(Number(e.target.value))}
          className={inputClass}
        >
          {board.groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
      </Field>

      <div className="mt-6 flex items-center gap-3">
        <Button type="submit" disabled={!name.trim() || busy}>
          {busy ? "Enviando…" : "Enviar"}
        </Button>
        {done && (
          <span className="flex items-center gap-1 text-[13px] font-medium text-[#00c875]">
            <Check size={15} /> Item criado!
          </span>
        )}
      </div>
    </form>
  );
}
