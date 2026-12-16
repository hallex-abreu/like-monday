"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { api } from "@/lib/api";
import { useUIStore } from "@/stores/uiStore";
import { useAuthStore } from "@/stores/authStore";

const CONFIRMATION = "EXCLUIR";

/**
 * Modal de encerramento de conta.
 * Para reduzir o risco de click acidental, exige que o usuário digite
 * exatamente "EXCLUIR" no campo de confirmação. Após confirmar, faz logout
 * e redireciona para a tela de login.
 */
export function CloseAccount({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const toast = useUIStore((s) => s.toast);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function reset() {
    setText("");
    setErr(null);
  }

  async function handleSubmit() {
    setErr(null);
    if (text.trim() !== CONFIRMATION) {
      setErr(`Digite exatamente ${CONFIRMATION} para confirmar.`);
      return;
    }
    setBusy(true);
    try {
      // O backend valida `confirmation === "EXCLUIR"` — enviar o texto digitado.
      await api.post("/accounts/close", { confirmation: text.trim() });
      toast("Conta encerrada. Sentiremos sua falta!");
      onClose();
      reset();
      setTimeout(() => {
        useAuthStore.getState().logout();
        window.location.href = "/login";
      }, 1500);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Não foi possível encerrar.";
      setErr(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={() => { onClose(); reset(); }} title="Encerrar conta">
      <div className="mb-4 rounded-md border border-danger/40 bg-surface p-3 text-[13px] text-ink">
        <strong className="text-danger">Esta ação é irreversível.</strong>{" "}
        Ao encerrar a conta, todos os workspaces, boards, itens, atualizações,
        documentos, painéis e membros serão removidos permanentemente.
      </div>

      <label className="mb-4 block">
        <span className="mb-1 block text-[12px] font-medium text-ink-soft">
          Para confirmar, digite <code className="rounded bg-surface px-1.5 py-0.5 text-[12px] text-danger">{CONFIRMATION}</code>
        </span>
        <Input
          type="text"
          placeholder={CONFIRMATION}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>

      {err && <p className="mb-3 text-[12px] text-danger">{err}</p>}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => { onClose(); reset(); }} disabled={busy}>
          Cancelar
        </Button>
        <Button
          variant="danger"
          onClick={handleSubmit}
          disabled={busy || text.trim() !== CONFIRMATION}
        >
          {busy ? "Encerrando…" : "Encerrar conta"}
        </Button>
      </div>
    </Modal>
  );
}
