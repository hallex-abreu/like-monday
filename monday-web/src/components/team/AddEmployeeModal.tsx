"use client";

import { FormEvent, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { useMembersStore } from "@/stores/membersStore";
import { useUIStore } from "@/stores/uiStore";
import { ApiError } from "@/lib/api";
import type { Role } from "@/lib/types";

const roleOptions: { value: Role; label: string; description: string }[] = [
  { value: "member", label: "Membro", description: "Acesso total para criar e editar" },
  { value: "admin", label: "Admin", description: "Gerencia equipe e configurações" },
  { value: "viewer", label: "Visualizador", description: "Apenas visualização" },
  { value: "guest", label: "Convidado", description: "Acesso limitado a boards específicos" },
];

export function AddEmployeeModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const add = useMembersStore((s) => s.add);
  const toast = useUIStore((s) => s.toast);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function reset() {
    setName("");
    setEmail("");
    setRole("member");
    setError("");
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await add({ name, email, role });
      toast(`Funcionário ${name} cadastrado! A senha temporária foi enviada por e-mail.`);
      reset();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "email_already_registered") {
        setError("Este e-mail já está cadastrado.");
      } else if (err instanceof ApiError && err.code === "forbidden") {
        setError("Você não tem permissão para cadastrar funcionários.");
      } else {
        setError("Não foi possível cadastrar. Tente novamente.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Cadastrar funcionário">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label="Nome" htmlFor="emp-name">
          <Input
            id="emp-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </Field>
        <Field
          label="E-mail"
          htmlFor="emp-email"
          hint="Uma senha temporária será enviada para este e-mail."
        >
          <Input
            id="emp-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field label="Função" htmlFor="emp-role">
          <Select
            id="emp-role"
            value={role}
            onChange={(v) => setRole(v)}
            options={roleOptions}
          />
        </Field>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={loading}>
            Cadastrar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
