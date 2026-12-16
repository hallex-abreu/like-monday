"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Field } from "@/components/ui/Field";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/password-recovery", { email });
      // Sempre mostramos sucesso (anti-enumeration, igual ao backend).
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Recuperar senha"
      subtitle="Enviaremos um link de redefinição para o seu e-mail."
    >
      {sent ? (
        <div className="rounded-lg border border-border bg-card p-4 text-sm text-ink-soft">
          Se existir uma conta com esse e-mail, você receberá um link para
          redefinir a senha. Verifique também o console do backend (modo dev).
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field label="E-mail" htmlFor="email">
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" loading={loading} fullWidth>
            Enviar link
          </Button>
        </form>
      )}

      <p className="mt-4 text-sm">
        <Link
          href="/login"
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          <ArrowLeft size={15} />
          Voltar para o login
        </Link>
      </p>
    </AuthShell>
  );
}
