"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Shield,
  KeyRound,
  AlertOctagon,
  ChevronRight,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useAuthStore } from "@/stores/authStore";
import { useIsOwner } from "@/lib/permissions";
import { TransferOwnership } from "./_components/TransferOwnership";
import { CloseAccount } from "./_components/CloseAccount";

interface SectionDef {
  id: string;
  title: string;
  desc: string;
  icon: LucideIcon;
  cta: string;
  danger?: boolean;
}

const SECTIONS: SectionDef[] = [
  {
    id: "ownership",
    title: "Propriedade",
    desc: "Transfira a propriedade da conta para outro membro. Após a transferência, você vira administrador.",
    icon: Shield,
    cta: "Transferir propriedade",
    danger: true,
  },
  {
    id: "security",
    title: "Segurança",
    desc: "Altere sua senha, veja sessões ativas e exporte os dados da conta (LGPD).",
    icon: KeyRound,
    cta: "Alterar senha",
  },
  {
    id: "danger",
    title: "Zona de perigo",
    desc: "Encerra a conta e apaga workspaces, boards, itens, atualizações, arquivos e membros. Esta ação não pode ser desfeita.",
    icon: AlertOctagon,
    cta: "Encerrar conta",
    danger: true,
  },
];

export default function AccountPage() {
  const router = useRouter();
  const isOwner = useIsOwner();
  const user = useAuthStore((s) => s.user);
  const [activeModal, setActiveModal] = useState<string | null>(null);

  // Guard: redireciona quem não é owner. Mantém render amigável primeiro
  // (evita flash de redirect).
  useEffect(() => {
    if (user && !isOwner) router.replace("/workspaces");
  }, [user, isOwner, router]);

  if (!isOwner) {
    return (
      <div className="mx-auto max-w-2xl py-10 text-center">
        <h1 className="text-xl font-semibold text-ink">Acesso restrito</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Você não tem permissão para gerenciar a conta. Apenas o dono pode ver
          esta página.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-ink">Central da Conta</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Ações sensíveis da sua conta. Apenas você (o dono) pode ver e editar.
        </p>
      </div>

      <div className="space-y-3">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.id} className="p-0">
              <div className="flex items-start gap-4 p-4">
                <div
                  className={
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg " +
                    (s.danger ? "bg-surface text-danger" : "bg-primary-soft text-primary")
                  }
                >
                  <Icon size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-ink">{s.title}</h2>
                  <p className="mt-0.5 text-[13px] text-ink-soft">{s.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(s.id)}
                  className={
                    "shrink-0 rounded-md border px-3 py-1.5 text-[13px] font-medium transition-colors " +
                    (s.danger
                      ? "border-danger/40 text-danger hover:bg-surface"
                      : "border-border bg-card text-ink-soft hover:bg-surface")
                  }
                >
                  <span className="flex items-center gap-1">
                    {s.cta}
                    <ChevronRight size={14} />
                  </span>
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      <TransferOwnership
        open={activeModal === "ownership"}
        onClose={() => setActiveModal(null)}
      />
      <CloseAccount
        open={activeModal === "danger"}
        onClose={() => setActiveModal(null)}
      />
    </div>
  );
}
