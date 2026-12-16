"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { api } from "@/lib/api";
import { useUIStore } from "@/stores/uiStore";
import { useAuthStore } from "@/stores/authStore";

/**
 * Modal de transferência de propriedade.
 * O novo dono precisa ser um membro da conta. A confirmação pede a senha
 * do owner atual como proteção extra. Após a transferência, o owner atual
 * vira admin e o novo owner assume a conta.
 */
export function TransferOwnership({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const toast = useUIStore((s) => s.toast);
  const user = useAuthStore((s) => s.user);
  const [targetEmail, setTargetEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function reset() {
    setTargetEmail("");
    setPassword("");
    setErr(null);
  }

  async function handleSubmit() {
    setErr(null);
    if (!targetEmail.trim()) {
      setErr("Informe o e-mail do novo dono.");
      return;
    }
    if (targetEmail.trim() === user?.email) {
      setErr("Você já é o dono desta conta.");
      return;
    }
    if (!password) {
      setErr("Digite sua senha para confirmar.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/accounts/transfer", {
        target_email: targetEmail.trim(),
        password,
      });
      toast("Propriedade transferida. Você agora é administrador.");
      onClose();
      reset();
      // Sessão atual: faz logout para forçar re-login com o novo contexto.
      setTimeout(() => {
        useAuthStore.getState().logout();
        window.location.href = "/login";
      }, 1500);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Não foi possível transferir.";
      setErr(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={() => { onClose(); reset(); }} title="Transferir propriedade">
      <p className="mb-4 text-[13px] text-ink-soft">
        Informe o e-mail de um membro da sua conta. Após confirmar, essa pessoa
        se torna a nova dona e você vira administrador.
      </p>

      <label className="mb-3 block">
        <span className="mb-1 block text-[12px] font-medium text-ink-soft">
          E-mail do novo dono
        </span>
        <Input
          type="email"
          placeholder="novo-dono@empresa.com"
          value={targetEmail}
          onChange={(e) => setTargetEmail(e.target.value)}
        />
      </label>

      <label className="mb-4 block">
        <span className="mb-1 block text-[12px] font-medium text-ink-soft">
          Sua senha (confirmação)
        </span>
        <Input
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>

      {err && <p className="mb-3 text-[12px] text-danger">{err}</p>}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => { onClose(); reset(); }} disabled={busy}>
          Cancelar
        </Button>
        <Button onClick={handleSubmit} disabled={busy}>
          {busy ? "Transferindo…" : "Transferir propriedade"}
        </Button>
      </div>
    </Modal>
  );
}
