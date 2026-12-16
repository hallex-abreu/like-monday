"use client";

import { useMemo, useState } from "react";
import { Copy, Check, Ban } from "lucide-react";
import { useBoardStore } from "@/stores/boardStore";
import type { FormSettings } from "@/lib/types";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/Toggle";

export function ShareFormModal({
  viewId,
  open,
  onClose,
}: {
  viewId: number | null;
  open: boolean;
  onClose: () => void;
}) {
  const board = useBoardStore((s) => s.board);
  const updateViewSettings = useBoardStore((s) => s.updateViewSettings);
  const setFormPassword = useBoardStore((s) => s.setFormPassword);

  const view = board?.views.find((v) => v.id === viewId) ?? null;
  const settings = (view?.settings ?? {}) as FormSettings;
  const hasPassword = view?.has_password ?? false;

  const link = useMemo(() => {
    if (!view?.share_token || typeof window === "undefined") return "";
    return `${window.location.origin}/forms/${view.share_token}`;
  }, [view?.share_token]);

  const [copied, setCopied] = useState(false);
  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const [password, setPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  if (!view || view.type !== "form") return null;

  async function copyLink() {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function togglePassword(next: boolean) {
    if (next) {
      setShowPasswordInput(true); // abre o campo; só salva ao confirmar
    } else {
      await setFormPassword(view!.id, null); // remove a senha
      setShowPasswordInput(false);
      setPassword("");
    }
  }

  async function savePassword() {
    const trimmed = password.trim();
    if (!trimmed) return;
    setSavingPassword(true);
    try {
      await setFormPassword(view!.id, trimmed);
      setShowPasswordInput(false);
      setPassword("");
    } finally {
      setSavingPassword(false);
    }
  }

  const passwordOn = hasPassword || showPasswordInput;

  return (
    <Modal open={open} onClose={onClose} title="Configurações de compartilhamento">
      <div className="space-y-1">
        {/* Link do formulário */}
        <div className="pb-4">
          <Row
            title="Link do formulário"
            description="Compartilhe este link para receber respostas."
          >
            <Button size="sm" variant="secondary" onClick={copyLink} disabled={!link}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "Copiado" : "Copiar"}
            </Button>
          </Row>
          <input
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-2 w-full rounded-md border border-border bg-surface px-3 py-2 text-[12px] text-ink-soft outline-none"
          />
        </div>

        <Divider />

        {/* Proteção por senha */}
        <div className="py-4">
          <Row
            title={
              <span className="flex items-center gap-2">
                Proteção por senha <Badge tone="primary">Teste</Badge>
              </span>
            }
            description="Mantenha a segurança de seus formulários com uma senha personalizada"
          >
            <Toggle
              aria-label="Proteção por senha"
              checked={passwordOn}
              onChange={togglePassword}
            />
          </Row>
          {showPasswordInput && (
            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && savePassword()}
                placeholder="Defina uma senha"
                className="flex-1 rounded-md border border-border bg-card px-3 py-2 text-[13px] text-ink placeholder-ink-muted outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <Button size="sm" onClick={savePassword} disabled={!password.trim() || savingPassword}>
                {savingPassword ? "Salvando…" : "Salvar"}
              </Button>
            </div>
          )}
          {hasPassword && !showPasswordInput && (
            <p className="mt-2 text-[12px] text-ink-muted">
              Senha ativa.{" "}
              <button
                onClick={() => setShowPasswordInput(true)}
                className="font-medium text-primary hover:underline"
              >
                Alterar
              </button>
            </p>
          )}
        </div>

        <Divider />

        {/* Exigir login */}
        <Row
          title="Exigir login no Friday"
          description="Apenas usuários em sua conta poderão enviar"
        >
          <Toggle
            aria-label="Exigir login no Friday"
            checked={!!settings.require_login}
            onChange={(v) => updateViewSettings(view.id, { require_login: v })}
          />
        </Row>

        <Divider />

        {/* Colunas visíveis no formulário público */}
        <ColumnVisibilitySelector
          boardColumns={board?.columns ?? []}
          current={settings.visible_columns}
          onChange={(ids) => updateViewSettings(view.id, { visible_columns: ids })}
        />

        <Divider />

        {/* Acesso ao formulário (ativar/desativar) */}
        <Row
          title="Acesso ao formulário"
          description={
            settings.is_active
              ? "O formulário está ativo. Desative para bloquear o acesso a este formulário"
              : "O formulário está desativado. Reative para voltar a receber respostas"
          }
        >
          {settings.is_active ? (
            <button
              onClick={() => updateViewSettings(view.id, { is_active: false })}
              className="flex items-center gap-1.5 text-[13px] font-medium text-danger hover:underline"
            >
              <Ban size={15} /> Desativar formulário
            </button>
          ) : (
            <Button size="sm" onClick={() => updateViewSettings(view.id, { is_active: true })}>
              Ativar formulário
            </Button>
          )}
        </Row>
      </div>
    </Modal>
  );
}

function Row({
  title,
  description,
  children,
}: {
  title: React.ReactNode;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-4">
      <div className="min-w-0">
        <div className="text-[14px] font-semibold text-ink">{title}</div>
        <p className="mt-0.5 text-[13px] text-ink-soft">{description}</p>
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  );
}

function Divider() {
  return <div className="border-t border-border" />;
}

// Lista TODAS as colunas do board no seletor de visibilidade. O admin
// desativa individualmente as que não quiser expor no formulário público.
function ColumnVisibilitySelector({
  boardColumns,
  current,
  onChange,
}: {
  boardColumns: { id: number; title: string; type: string }[];
  current: number[] | undefined;
  onChange: (ids: number[] | undefined) => void;
}) {
  // current undefined → todas visíveis (default).
  // Para evitar checkbox desmarcado ficar sem efeito, mantemos o array completo
  // em memória e mandamos `undefined` quando o usuário re-selecionar todas.
  const all = boardColumns;
  const selected = new Set(current ?? all.map((c) => c.id));

  function toggle(id: number) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next.size === all.length ? undefined : Array.from(next));
  }

  function selectAll() { onChange(undefined); }
  function selectNone() { onChange([]); }

  return (
    <div className="py-4">
      <div className="mb-2 flex items-start justify-between gap-4">
        <div>
          <div className="text-[14px] font-semibold text-ink">
            Colunas do formulário
          </div>
          <p className="mt-0.5 text-[13px] text-ink-soft">
            Escolha quais colunas aparecem para quem responde. Por padrão, todas
            são incluídas.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={selectAll}
            className="rounded text-[12px] text-primary hover:underline"
          >
            Selecionar todas
          </button>
          <button
            type="button"
            onClick={selectNone}
            className="rounded text-[12px] text-ink-soft hover:underline"
          >
            Limpar
          </button>
        </div>
      </div>
      <div className="mt-2 grid max-h-48 grid-cols-1 gap-1 overflow-auto rounded border border-border bg-surface p-2 sm:grid-cols-2">
        {all.length === 0 ? (
          <p className="px-2 py-1.5 text-[12px] text-ink-muted">
            Este board ainda não tem colunas.
          </p>
        ) : (
          all.map((c) => {
            const isOn = selected.has(c.id);
            return (
              <label
                key={c.id}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-[13px] text-ink hover:bg-card"
              >
                <input
                  type="checkbox"
                  checked={isOn}
                  onChange={() => toggle(c.id)}
                  className="h-3.5 w-3.5 rounded border-border accent-primary"
                />
                <span className="flex-1 truncate">{c.title}</span>
                <span className="shrink-0 text-[10px] uppercase text-ink-muted">
                  {c.type}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
