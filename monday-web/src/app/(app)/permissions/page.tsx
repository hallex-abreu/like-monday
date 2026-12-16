"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Lock } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { api } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { cn } from "@/lib/cn";

interface PermissionDef {
  key: string;
  category: string;
  label: string;
}

interface PermissionMatrix {
  catalog: PermissionDef[];
  roles: string[];
  values: Record<string, Record<string, boolean>>;
}

const roleLabels: Record<string, string> = {
  member: "Membro",
  viewer: "Visualizador",
  guest: "Convidado",
};

export default function PermissionsPage() {
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const toast = useUIStore((s) => s.toast);
  const [matrix, setMatrix] = useState<PermissionMatrix | null>(null);
  const [activeRole, setActiveRole] = useState("member");
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    api
      .get<PermissionMatrix>("/permissions")
      .then((m) => {
        if (alive && m) setMatrix(m);
      })
      .catch(() => {
        if (alive) toast("Não foi possível carregar as permissões.", "error");
      });
    return () => {
      alive = false;
    };
  }, [isAdmin, toast]);

  const categories = useMemo(() => {
    if (!matrix) return [];
    const order: string[] = [];
    const map = new Map<string, PermissionDef[]>();
    for (const p of matrix.catalog) {
      if (!map.has(p.category)) {
        map.set(p.category, []);
        order.push(p.category);
      }
      map.get(p.category)!.push(p);
    }
    return order.map((c) => ({ category: c, perms: map.get(c)! }));
  }, [matrix]);

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center gap-2 py-20 text-center">
        <Lock size={24} className="text-ink-muted" />
        <p className="text-sm text-ink-soft">
          Apenas administradores podem ver as permissões.
        </p>
      </div>
    );
  }

  async function toggle(key: string, current: boolean) {
    if (!matrix) return;
    setSavingKey(key);
    try {
      await api.put("/permissions", {
        role: activeRole,
        key,
        allowed: !current,
      });
      setMatrix({
        ...matrix,
        values: {
          ...matrix.values,
          [activeRole]: { ...matrix.values[activeRole], [key]: !current },
        },
      });
    } catch {
      toast("Não foi possível salvar a permissão.", "error");
    } finally {
      setSavingKey(null);
    }
  }

  const values = matrix?.values[activeRole] ?? {};

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-ink">Permissões</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Defina o que cada papel pode fazer na conta. Dono e Admin sempre têm
          todas as permissões.
        </p>
      </div>

      <div className="flex gap-6">
        {/* Papéis (coluna esquerda, estilo monday) */}
        <div className="w-44 shrink-0">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            Funções padrão da conta
          </p>
          <div className="flex flex-col gap-0.5">
            {(matrix?.roles ?? ["member", "viewer", "guest"]).map((role) => (
              <button
                key={role}
                onClick={() => setActiveRole(role)}
                className={cn(
                  "rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors",
                  activeRole === role
                    ? "bg-primary-soft text-primary"
                    : "text-ink-soft hover:bg-surface hover:text-ink",
                )}
              >
                {roleLabels[role] ?? role}
              </button>
            ))}
          </div>
        </div>

        {/* Matriz */}
        <div className="min-w-0 flex-1">
          {!matrix ? (
            <Card className="p-8 text-center text-sm text-ink-soft">
              Carregando…
            </Card>
          ) : (
            <>
              <p className="mb-3 text-sm font-semibold text-ink">
                Permissões de {roleLabels[activeRole] ?? activeRole}
              </p>
              {categories.map(({ category, perms }) => (
                <div key={category} className="mb-5">
                  <p className="mb-1.5 text-[12px] font-semibold text-ink-soft">
                    {category}
                  </p>
                  <Card className="p-0">
                    {perms.map((p) => {
                      const allowed = values[p.key] ?? false;
                      return (
                        <button
                          key={p.key}
                          disabled={savingKey === p.key}
                          onClick={() => toggle(p.key, allowed)}
                          className="flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-surface disabled:opacity-60"
                        >
                          <span
                            className={cn(
                              "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border transition-colors",
                              allowed
                                ? "border-primary bg-primary text-white"
                                : "border-ink-muted/50",
                            )}
                          >
                            {allowed && <Check size={13} strokeWidth={3} />}
                          </span>
                          <span className="text-[13px] text-ink">{p.label}</span>
                        </button>
                      );
                    })}
                  </Card>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
