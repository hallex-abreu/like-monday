"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, Check } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { useMembersStore } from "@/stores/membersStore";
import { CellPopover } from "./CellPopover";

interface PersonCellProps {
  // Aceita o formato novo (string[] | null) e o legado (string | null),
  // normalizando internamente para manter compat com a UI antiga.
  value: string | string[] | null;
  onChange: (value: string[] | null) => void;
  multiple?: boolean; // default true: célula person agora é multi por padrão
}

// Resolve o valor de entrada para um array normalizado.
function normalize(v: PersonCellProps["value"]): string[] {
  if (v == null) return [];
  if (Array.isArray(v)) return v;
  return v ? [v] : [];
}

export function PersonCell({ value, onChange, multiple = true }: PersonCellProps) {
  const { members, fetch } = useMembersStore();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (members.length === 0) fetch();
  }, [members.length, fetch]);

  const selected = normalize(value).map((id) => members.find((m) => String(m.id) === id)).filter(Boolean);
  const visibleStack = selected.slice(0, 3);
  const extra = Math.max(0, selected.length - 3);

  function toggle(id: string) {
    if (!multiple) {
      onChange([id]);
      setOpen(false);
      return;
    }
    const set = new Set(normalize(value));
    if (set.has(id)) set.delete(id);
    else set.add(id);
    onChange(Array.from(set));
  }

  return (
    <div className="relative flex h-full items-center justify-center">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        className="flex h-full w-full items-center justify-center gap-0.5 border-0 px-1 hover:bg-primary/5"
      >
        {selected.length === 0 ? (
          <Plus size={16} className="text-ink-soft/40" />
        ) : (
          <>
            {visibleStack.map((m, idx) => (
              <div
                key={m!.id}
                className="rounded-full border-2 border-card"
                style={{ marginLeft: idx === 0 ? 0 : -8, zIndex: 10 - idx }}
              >
                <Avatar name={m!.name} src={m!.photo_url} size="sm" />
              </div>
            ))}
            {extra > 0 && (
              <span
                className="ml-[-4px] flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-surface text-[10px] font-semibold text-ink-soft"
                title={selected
                  .slice(3)
                  .map((m) => m!.name)
                  .join(", ")}
              >
                +{extra}
              </span>
            )}
          </>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        className="z-50 max-h-56 w-56 overflow-auto rounded-lg border border-border bg-card p-1 shadow-lg"
      >
        {members.map((m) => {
          const isSel = normalize(value).includes(String(m.id));
          return (
            <button
              key={m.id}
              onClick={() => toggle(String(m.id))}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-surface"
            >
              <Avatar name={m.name} src={m.photo_url} size="sm" />
              <span className="flex-1 truncate">{m.name}</span>
              {isSel && <Check size={14} className="text-primary" />}
            </button>
          );
        })}
        {selected.length > 0 && (
          <button
            onClick={() => {
              onChange([]);
              setOpen(false);
            }}
            className="w-full rounded px-2 py-1.5 text-left text-sm text-danger hover:bg-surface"
          >
            Remover todos
          </button>
        )}
      </CellPopover>
    </div>
  );
}
