"use client";

import { FormEvent, Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Field } from "@/components/ui/Field";
import { api, ApiError } from "@/lib/api";
import { useUIStore } from "@/stores/uiStore";

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useUIStore((s) => s.toast);
  const code = params.get("code") ?? "";

  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", {
        code,
        new_password: password,
      });
      toast("Senha redefinida com sucesso!");
      router.push("/login");
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "invalid_recover_code"
          ? "Link inválido ou expirado."
          : "Não foi possível redefinir a senha.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (!code) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 text-sm text-danger">
        Link inválido. Solicite um novo em{" "}
        <Link href="/forgot-password" className="underline">
          recuperar senha
        </Link>
        .
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label="Nova senha" htmlFor="password" hint="Mínimo de 6 caracteres.">
        <PasswordInput
          id="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={6}
          required
        />
      </Field>
      {error && <p className="text-sm text-danger">{error}</p>}
      <Button type="submit" loading={loading} fullWidth>
        Redefinir senha
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Nova senha" subtitle="Defina uma nova senha para sua conta.">
      <Suspense fallback={null}>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
