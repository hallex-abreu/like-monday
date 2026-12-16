"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SelectOption<T extends string | number> {
  value: T;
  label: string;
  color?: string; // swatch opcional (ex.: opções de status)
}

interface SelectProps<T extends string | number> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  id?: string;
  placeholder?: string;
  className?: string; // aplicado ao gatilho (ex.: altura/largura)
}

export function Select<T extends string | number>({
  value,
  options,
  onChange,
  id,
  placeholder = "Selecionar…",
  className,
}: SelectProps<T>) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open || !anchorRef.current) {
      setPos(null);
      return;
    }
    const el = anchorRef.current;
    function update() {
      const rect = el.getBoundingClientRect();
      setPos({ top: rect.bottom + 4, left: rect.left, width: rect.width });
    }
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        id={id}
        ref={anchorRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex h-10 w-full items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-ink outline-none transition-colors hover:border-ink-muted/60",
          open && "border-primary ring-2 ring-primary/20",
          className,
        )}
      >
        {selected?.color && (
          <span
            className="h-3 w-3 shrink-0 rounded-sm"
            style={{ backgroundColor: selected.color }}
          />
        )}
        <span className={cn("truncate", !selected && "text-ink-muted")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          className={cn(
            "ml-auto shrink-0 text-ink-muted transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open &&
        pos &&
        createPortal(
          <>
            <div
              data-cell-popover-ignore
              className="fixed inset-0 z-[69]"
              onClick={() => setOpen(false)}
              aria-hidden
            />
            <div
              role="listbox"
              data-cell-popover-ignore
              className="max-h-64 overflow-auto rounded-lg border border-border bg-card p-1 shadow-lg"
              style={{
                position: "fixed",
                top: pos.top,
                left: pos.left,
                width: pos.width,
                // Acima do CellPopover (z-index 60) para que o dropdown de
                // seleção de coluna na célula de IA não fique escondido atrás.
                zIndex: 70,
              }}
            >
              {options.map((o) => {
                const active = o.value === value;
                return (
                  <button
                    key={String(o.value)}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onChange(o.value);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors hover:bg-surface",
                      active ? "text-primary" : "text-ink",
                    )}
                  >
                    {o.color && (
                      <span
                        className="h-3 w-3 shrink-0 rounded-sm"
                        style={{ backgroundColor: o.color }}
                      />
                    )}
                    <span className="truncate">{o.label}</span>
                    {active && <Check size={15} className="ml-auto shrink-0" />}
                  </button>
                );
              })}
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
