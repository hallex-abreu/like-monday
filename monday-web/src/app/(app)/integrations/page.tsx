"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { useIsOwner } from "@/lib/permissions";
import { LlmProviderForm } from "./_components/LlmProviderForm";

export default function IntegrationsPage() {
  const router = useRouter();
  const isOwner = useIsOwner();
  const user = useAuthStore((s) => s.user);

  // Guard: só o dono configura a IA (mesma regra da Central da Conta).
  useEffect(() => {
    if (user && !isOwner) router.replace("/workspaces");
  }, [user, isOwner, router]);

  if (!isOwner) {
    return (
      <div className="mx-auto max-w-2xl py-10 text-center">
        <h1 className="text-xl font-semibold text-ink">Acesso restrito</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Apenas o dono da conta pode configurar a integração de IA.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-ink">Inteligência Artificial</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Configure o provedor de LLM que alimenta os recursos de IA do sistema.
          A API key é armazenada de forma cifrada e nunca é exibida por completo.
        </p>
      </div>

      <LlmProviderForm />
    </div>
  );
}
