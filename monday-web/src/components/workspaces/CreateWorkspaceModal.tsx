"use client";

import { FormEvent, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Field } from "@/components/ui/Field";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { useUIStore } from "@/stores/uiStore";

export function CreateWorkspaceModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);
  const toast = useUIStore((s) => s.toast);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  function reset() {
    setName("");
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      await createWorkspace(trimmed);
      toast("Área de trabalho criada!");
      reset();
      onClose();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Nova área de trabalho">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field
          label="Nome"
          htmlFor="ws-name"
          hint="Ex.: Marketing, Produto, Operações…"
        >
          <Input
            id="ws-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome da área de trabalho"
            autoFocus
            required
          />
        </Field>

        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={handleClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={loading}>
            Criar área de trabalho
          </Button>
        </div>
      </form>
    </Modal>
  );
}
