"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Field } from "@/components/ui/Field";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";

// Tela bloqueante exibida no primeiro acesso (conta com senha temporária).
// Só libera o app depois que o usuário define uma nova senha (status vira "active").
export function ForcePasswordChange() {
  const changePassword = useAuthStore((s) => s.changePassword);
  const logout = useAuthStore((s) => s.logout);
  const toast = useUIStore((s) => s.toast);
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      toast("A senha deve ter ao menos 6 caracteres.", "error");
      return;
    }
    if (password !== confirm) {
      toast("As senhas não coincidem.", "error");
      return;
    }
    setLoading(true);
    try {
      await changePassword(password);
      toast("Senha definida com sucesso!");
    } catch {
      toast("Não foi possível definir a senha. Tente novamente.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
            <KeyRound size={22} />
          </div>
          <h1 className="text-lg font-semibold text-ink">Defina sua senha</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Você entrou com uma senha temporária. Crie uma nova senha para continuar.
          </p>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field label="Nova senha" htmlFor="new-pass">
            <PasswordInput
              id="new-pass"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
            />
          </Field>
          <Field label="Confirmar senha" htmlFor="confirm-pass">
            <PasswordInput
              id="confirm-pass"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repita a nova senha"
            />
          </Field>
          <Button type="submit" loading={loading} className="mt-1 w-full">
            Salvar e continuar
          </Button>
        </form>

        <button
          onClick={() => {
            logout();
            router.replace("/login");
          }}
          className="mt-4 w-full text-center text-xs text-ink-soft transition-colors hover:text-ink"
        >
          Sair
        </button>
      </div>
    </div>
  );
}
