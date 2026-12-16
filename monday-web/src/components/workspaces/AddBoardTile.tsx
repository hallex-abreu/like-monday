"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

interface AddBoardTileProps {
  onCreate: (name: string) => Promise<void>;
}

export function AddBoardTile({ onCreate }: AddBoardTileProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  function cancel() {
    setEditing(false);
    setName("");
  }

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      await onCreate(trimmed);
      cancel();
    } finally {
      setLoading(false);
    }
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={cn(
          "flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-md",
          "border border-dashed border-border/80 bg-card transition-colors duration-150",
          "text-ink-muted hover:border-primary/40 hover:bg-primary-soft/20 hover:text-primary",
        )}
      >
        <Plus size={18} strokeWidth={1.75} />
        <span className="text-[12px] font-medium">Novo board</span>
      </button>
    );
  }

  return (
    <div className="flex min-h-[72px] flex-col justify-center rounded-md border border-primary/30 bg-primary-soft/20 p-3">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") cancel();
        }}
        placeholder="Nome do board"
        autoFocus
        disabled={loading}
        className="bg-card"
      />
      <div className="mt-2 flex gap-2">
        <Button size="sm" onClick={submit} loading={loading} disabled={!name.trim()}>
          Criar
        </Button>
        <Button size="sm" variant="ghost" onClick={cancel} disabled={loading}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
