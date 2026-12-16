"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Field } from "@/components/ui/Field";
import { useAuthStore } from "@/stores/authStore";
import { ApiError } from "@/lib/api";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";

export default function RegisterPage() {
  const router = useRouter();
  const register = useAuthStore((s) => s.register);
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const [form, setForm] = useState({
    name: "",
    account_name: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function update(key: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register(form);
      router.push("/dashboard");
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "email_already_registered"
          ? "Este e-mail já está cadastrado."
          : "Não foi possível criar a conta. Tente novamente.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function onGoogle(credential: string) {
    setError("");
    try {
      await loginWithGoogle(credential);
      router.push("/dashboard");
    } catch {
      setError("Não foi possível continuar com o Google. Tente novamente.");
    }
  }

  return (
    <AuthShell
      title="Criar conta"
      subtitle="Você será o dono da conta e poderá cadastrar funcionários."
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label="Seu nome" htmlFor="name">
          <Input id="name" value={form.name} onChange={update("name")} required />
        </Field>
        <Field label="Nome da empresa / conta" htmlFor="account_name">
          <Input
            id="account_name"
            value={form.account_name}
            onChange={update("account_name")}
            placeholder="Acme Ltda"
            required
          />
        </Field>
        <Field label="E-mail" htmlFor="email">
          <Input
            id="email"
            type="email"
            value={form.email}
            onChange={update("email")}
            required
          />
        </Field>
        <Field label="Senha" htmlFor="password" hint="Mínimo de 6 caracteres.">
          <PasswordInput
            id="password"
            value={form.password}
            onChange={update("password")}
            minLength={6}
            required
          />
        </Field>

        {error && <p className="text-sm text-danger">{error}</p>}

        <Button type="submit" loading={loading} fullWidth>
          Criar conta
        </Button>
      </form>

      <div className="my-4 flex items-center gap-3 text-xs text-ink-soft">
        <span className="h-px flex-1 bg-border" />
        ou
        <span className="h-px flex-1 bg-border" />
      </div>

      <GoogleSignInButton onCredential={onGoogle} text="signup_with" />

      <p className="mt-4 text-sm text-ink-soft">
        Já tem conta?{" "}
        <Link href="/login" className="text-primary hover:underline">
          Entrar
        </Link>
      </p>
    </AuthShell>
  );
}
