"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Trash2,
  Zap,
  ArrowLeft,
  ChevronRight,
  History,
  Plus,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { Toggle } from "@/components/ui/Toggle";
import { useBoardStore } from "@/stores/boardStore";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useMembersStore } from "@/stores/membersStore";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { useUIStore } from "@/stores/uiStore";
import { api } from "@/lib/api";
import {
  AUTOMATION_RECIPES,
  RECIPE_CATEGORIES,
  type AutomationRecipe,
  type RecipeField,
} from "@/lib/automationRecipes";
import type {
  Automation,
  AutomationRun,
  AutomationTriggerConfig,
  AutomationActionConfig,
} from "@/lib/types";

type View = "list" | "catalog" | { recipe: AutomationRecipe };

// Rótulos amigáveis para a lista de regras ativas.
const TRIGGER_LABELS: Record<string, string> = {
  status_changed: "Quando o status mudar",
  item_created: "Quando um item for criado",
  assignee_changed: "Quando o responsável mudar",
  column_changed: "Quando a coluna mudar",
  form_submitted: "Quando o formulário for enviado",
  item_moved_group: "Quando o item for movido",
  date_arrived: "Quando o prazo chegar",
  date_overdue: "Quando o prazo vencer",
};

const ACTION_LABELS: Record<string, string> = {
  move_to_group: "mover para grupo",
  set_status: "mudar status",
  notify_user: "notificar",
  assign_person: "atribuir responsável",
  set_date: "definir data",
  archive_item: "arquivar item",
  create_subitem: "criar subitem",
  add_comment: "comentar",
  create_item_board: "criar item em outro board",
};

export function AutomationsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  // O conteúdo remonta a cada abertura: estado interno (aba/receita) começa
  // sempre limpo sem precisar de setState em effect.
  return (
    <Modal open={open} onClose={onClose} title="Automações">
      {open ? <AutomationsContent /> : null}
    </Modal>
  );
}

function AutomationsContent() {
  const automations = useBoardStore((s) => s.automations);
  const loadAutomations = useBoardStore((s) => s.loadAutomations);
  const addAutomation = useBoardStore((s) => s.addAutomation);
  const updateAutomation = useBoardStore((s) => s.updateAutomation);
  const deleteAutomation = useBoardStore((s) => s.deleteAutomation);
  const toast = useUIStore((s) => s.toast);

  const [view, setView] = useState<View>("list");

  useEffect(() => {
    loadAutomations();
  }, [loadAutomations]);

  return (
    <>
      {view === "list" && (
        <RulesList
          automations={automations}
          onAdd={() => setView("catalog")}
          onToggle={async (a, enabled) => {
            try {
              await updateAutomation(a.id, { enabled });
            } catch {
              toast("Não foi possível alterar a automação.", "error");
            }
          }}
          onDelete={async (a) => {
            try {
              await deleteAutomation(a.id);
            } catch {
              toast("Não foi possível excluir a automação.", "error");
            }
          }}
        />
      )}
      {view === "catalog" && (
        <RecipeCatalog
          onBack={() => setView("list")}
          onPick={(recipe) => setView({ recipe })}
        />
      )}
      {typeof view === "object" && (
        <RecipeConfig
          key={view.recipe.id}
          recipe={view.recipe}
          onBack={() => setView("catalog")}
          onSave={async (payload) => {
            try {
              await addAutomation(payload);
              toast("Automação criada.");
              setView("list");
            } catch {
              toast("Não foi possível criar a automação. Confira os campos.", "error");
            }
          }}
        />
      )}
    </>
  );
}

// ----- Lista de regras ativas -----

function RulesList({
  automations,
  onAdd,
  onToggle,
  onDelete,
}: {
  automations: Automation[];
  onAdd: () => void;
  onToggle: (a: Automation, enabled: boolean) => void;
  onDelete: (a: Automation) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-ink">
          Regras do board
          {automations.length > 0 && (
            <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary">
              {automations.length}
            </span>
          )}
        </p>
        <Button size="sm" onClick={onAdd}>
          <Plus size={13} /> Adicionar receita
        </Button>
      </div>

      {automations.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border py-8 text-center">
          <Zap size={20} className="mx-auto mb-2 text-ink-muted" />
          <p className="text-[13px] text-ink-soft">
            Nenhuma automação ainda. Escolha uma receita pronta para começar.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {automations.map((a) => (
            <RuleRow key={a.id} automation={a} onToggle={onToggle} onDelete={onDelete} />
          ))}
        </ul>
      )}
    </div>
  );
}

function RuleRow({
  automation: a,
  onToggle,
  onDelete,
}: {
  automation: Automation;
  onToggle: (a: Automation, enabled: boolean) => void;
  onDelete: (a: Automation) => void;
}) {
  const board = useBoardStore((s) => s.board);
  const [runsOpen, setRunsOpen] = useState(false);
  const [runs, setRuns] = useState<AutomationRun[] | null>(null);

  const description = useMemo(() => {
    const trigger = TRIGGER_LABELS[a.trigger_type] ?? a.trigger_type;
    const action = ACTION_LABELS[a.action_type] ?? a.action_type;
    const label = a.trigger_config?.label;
    return `${trigger}${label ? ` para "${label}"` : ""} → ${action}`;
  }, [a]);

  async function toggleRuns() {
    const next = !runsOpen;
    setRunsOpen(next);
    if (next && runs === null && board) {
      try {
        const data = await api.get<AutomationRun[]>(
          `/boards/${board.id}/automations/${a.id}/runs`,
        );
        setRuns(data ?? []);
      } catch {
        setRuns([]);
      }
    }
  }

  return (
    <li className="rounded-lg border border-border bg-card">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <Toggle checked={a.enabled} onChange={(v) => onToggle(a, v)} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-ink">
            {a.name || description}
          </p>
          {a.name && (
            <p className="truncate text-[12px] text-ink-muted">{description}</p>
          )}
        </div>
        <button
          onClick={toggleRuns}
          className="shrink-0 rounded p-1 text-ink-muted/70 transition-colors hover:bg-surface hover:text-ink"
          title="Ver execuções"
        >
          <History size={14} />
        </button>
        <button
          onClick={() => onDelete(a)}
          className="shrink-0 rounded p-1 text-ink-muted/60 transition-colors hover:bg-surface hover:text-danger"
          title="Excluir automação"
        >
          <Trash2 size={14} />
        </button>
      </div>
      {runsOpen && (
        <div className="border-t border-border px-3 py-2">
          {runs === null ? (
            <p className="text-[12px] text-ink-muted">Carregando…</p>
          ) : runs.length === 0 ? (
            <p className="text-[12px] text-ink-muted">Nenhuma execução ainda.</p>
          ) : (
            <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
              {runs.map((r) => (
                <li key={r.id} className="flex items-center gap-2 text-[12px]">
                  <span
                    className={
                      r.status === "success"
                        ? "h-1.5 w-1.5 rounded-full bg-success"
                        : "h-1.5 w-1.5 rounded-full bg-danger"
                    }
                  />
                  <span className="text-ink-muted">
                    {new Date(r.started_at).toLocaleString("pt-BR")}
                  </span>
                  <span className="text-ink">
                    {r.status === "success" ? "Sucesso" : `Falha: ${r.error_message}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

// ----- Catálogo de receitas -----

function RecipeCatalog({
  onBack,
  onPick,
}: {
  onBack: () => void;
  onPick: (r: AutomationRecipe) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <button
        onClick={onBack}
        className="flex w-fit items-center gap-1 text-[12px] text-ink-muted hover:text-ink"
      >
        <ArrowLeft size={12} /> Voltar
      </button>
      <AiAutomationPrompt onCreated={onBack} />
      <div className="flex max-h-[420px] flex-col gap-4 overflow-y-auto pr-1">
        {RECIPE_CATEGORIES.map((cat) => (
          <div key={cat}>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              {cat}
            </p>
            <ul className="flex flex-col gap-1.5">
              {AUTOMATION_RECIPES.filter((r) => r.category === cat).map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => onPick(r)}
                    className="flex w-full items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-surface"
                  >
                    <Zap size={14} className="shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink">
                        {r.title}
                      </span>
                      <span className="block truncate text-[12px] text-ink-muted">
                        {r.description}
                      </span>
                    </span>
                    <ChevronRight size={14} className="shrink-0 text-ink-muted" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

// ----- Criar automação por linguagem natural (IA) -----

function AiAutomationPrompt({ onCreated }: { onCreated: () => void }) {
  const board = useBoardStore((s) => s.board);
  const addAutomation = useBoardStore((s) => s.addAutomation);
  const toast = useUIStore((s) => s.toast);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<RecipePayload | null>(null);

  async function generate() {
    if (!board || prompt.trim().length < 5) return;
    setLoading(true);
    setDraft(null);
    try {
      const res = await api.post<RecipePayload>(
        `/ai/boards/${board.id}/automation-draft`,
        { prompt },
      );
      setDraft(res);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Não foi possível gerar a automação.";
      toast(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  async function confirm() {
    if (!draft) return;
    try {
      await addAutomation(draft);
      toast("Automação criada.");
      onCreated();
    } catch {
      toast("A regra sugerida não passou na validação. Ajuste o pedido.", "error");
    }
  }

  const describe = (d: RecipePayload) => {
    const trigger = TRIGGER_LABELS[d.trigger_type] ?? d.trigger_type;
    const action = ACTION_LABELS[d.action_type] ?? d.action_type;
    const label = d.trigger_config?.label;
    return `${trigger}${label ? ` para "${label}"` : ""} → ${action}`;
  };

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
      <p className="mb-2 text-[12px] font-semibold text-ink">
        ✨ Descreva a regra em linguagem natural
      </p>
      <div className="flex gap-2">
        <Input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder='Ex.: "quando o status virar Pronto, mover para Concluídos"'
          onKeyDown={(e) => {
            if (e.key === "Enter") generate();
          }}
        />
        <Button size="sm" onClick={generate} disabled={loading || prompt.trim().length < 5}>
          {loading ? "Gerando…" : "Gerar"}
        </Button>
      </div>
      {draft && (
        <div className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
          <Zap size={14} className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-ink">{draft.name || "Regra sugerida"}</p>
            <p className="truncate text-[12px] text-ink-muted">{describe(draft)}</p>
          </div>
          <Button size="sm" onClick={confirm}>Criar</Button>
        </div>
      )}
    </div>
  );
}

// ----- Configuração de uma receita -----

interface RecipePayload {
  name: string;
  trigger_type: AutomationRecipe["trigger_type"];
  trigger_config: AutomationTriggerConfig;
  action_type: AutomationRecipe["action_type"];
  action_config: AutomationActionConfig;
}

function RecipeConfig({
  recipe,
  onBack,
  onSave,
}: {
  recipe: AutomationRecipe;
  onBack: () => void;
  onSave: (payload: RecipePayload) => void;
}) {
  const board = useBoardStore((s) => s.board);
  const { getOptions, fetch: fetchOptions } = useStatusOptionsStore();
  const members = useMembersStore((s) => s.members);
  const fetchMembers = useMembersStore((s) => s.fetch);
  const workspaces = useWorkspaceStore((s) => s.workspaces);

  const statusCols = board?.columns.filter((c) => c.type === "status") ?? [];
  const dateCols = board?.columns.filter((c) => c.type === "date") ?? [];
  const personCols = board?.columns.filter((c) => c.type === "person") ?? [];
  const groups = board?.groups ?? [];
  const otherBoards = workspaces
    .flatMap((w) => w.boards ?? [])
    .filter((b) => b.id !== board?.id);

  // Estado dos campos, com defaults calculados uma vez na montagem
  // (o componente é remontado por key a cada receita escolhida).
  const [values, setValues] = useState<Record<RecipeField, string | number>>(() => {
    const v = {} as Record<RecipeField, string | number>;
    if (statusCols[0]) {
      v.trigger_status_column = statusCols[0].id;
      v.action_status_column = statusCols[0].id;
    }
    if (dateCols[0]) {
      v.trigger_date_column = dateCols[0].id;
      v.action_date_column = dateCols[0].id;
    }
    if (personCols[0]) v.action_person_column = personCols[0].id;
    if (groups[0]) v.action_group = groups[0].id;
    v.trigger_group = 0;
    v.trigger_days_before = 2;
    v.action_days_from_now = 7;
    return v;
  });

  const needsMembers = recipe.fields.includes("action_user");
  useEffect(() => {
    if (needsMembers && members.length === 0) fetchMembers();
  }, [needsMembers, members.length, fetchMembers]);

  // Carrega opções de status das colunas selecionadas.
  const triggerStatusCol = Number(values.trigger_status_column ?? 0);
  const actionStatusCol = Number(values.action_status_column ?? 0);
  useEffect(() => {
    if (board && triggerStatusCol) fetchOptions(board.id, triggerStatusCol);
  }, [board, triggerStatusCol, fetchOptions]);
  useEffect(() => {
    if (board && actionStatusCol) fetchOptions(board.id, actionStatusCol);
  }, [board, actionStatusCol, fetchOptions]);

  function set(field: RecipeField, v: string | number) {
    setValues((prev) => ({ ...prev, [field]: v }));
  }

  function missingRequired(): boolean {
    for (const f of recipe.fields) {
      const v = values[f];
      switch (f) {
        case "trigger_status_label":
        case "action_status_label":
        case "action_subitem_name":
          if (!v) return true;
          break;
        case "trigger_status_column":
        case "trigger_date_column":
        case "action_group":
        case "action_status_column":
        case "action_person_column":
        case "action_date_column":
        case "action_user":
        case "action_board":
          if (!Number(v)) return true;
          break;
        default:
          break;
      }
    }
    return false;
  }

  function buildPayload() {
    const trigger: AutomationTriggerConfig = {
      ...(recipe.presets?.trigger as AutomationTriggerConfig | undefined),
    };
    const action: AutomationActionConfig = {
      ...(recipe.presets?.action as AutomationActionConfig | undefined),
    };
    for (const f of recipe.fields) {
      const v = values[f];
      switch (f) {
        case "trigger_status_column":
        case "trigger_any_column":
        case "trigger_date_column":
          trigger.column_id = Number(v);
          break;
        case "trigger_status_label":
          trigger.label = String(v);
          break;
        case "trigger_days_before":
          trigger.days_before = Number(v) || 0;
          break;
        case "trigger_group":
          if (Number(v)) trigger.group_id = Number(v);
          break;
        case "action_group":
          action.group_id = Number(v);
          break;
        case "action_status_column":
        case "action_person_column":
        case "action_date_column":
          action.column_id = Number(v);
          break;
        case "action_status_label":
          action.value = String(v);
          break;
        case "action_user":
          action.user_id = Number(v);
          break;
        case "action_days_from_now":
          action.days_from_now = Number(v) || 0;
          break;
        case "action_message":
          if (v) action.message = String(v);
          break;
        case "action_subitem_name":
          action.name = String(v);
          break;
        case "action_board":
          action.board_id = Number(v);
          break;
      }
    }
    return {
      name: recipe.title,
      trigger_type: recipe.trigger_type,
      trigger_config: trigger,
      action_type: recipe.action_type,
      action_config: action,
    };
  }

  function renderField(field: RecipeField) {
    switch (field) {
      case "trigger_status_column":
        return (
          <Labeled key={field} label="Coluna de status (gatilho)">
            <Select
              value={Number(values[field] ?? 0)}
              onChange={(v) => {
                set(field, v);
                set("trigger_status_label", "");
              }}
              options={statusCols.map((c) => ({ value: c.id, label: c.title }))}
              placeholder="Selecione a coluna"
            />
          </Labeled>
        );
      case "trigger_status_label": {
        const opts = triggerStatusCol
          ? getOptions(triggerStatusCol).filter((o) => !o.disabled)
          : [];
        return (
          <Labeled key={field} label="Quando mudar para">
            <Select
              value={String(values[field] ?? "")}
              onChange={(v) => set(field, v)}
              options={opts.map((o) => ({ value: o.label, label: o.label, color: o.color }))}
              placeholder="Selecione o status"
            />
          </Labeled>
        );
      }
      case "trigger_date_column":
        return (
          <Labeled key={field} label="Coluna de prazo">
            <Select
              value={Number(values[field] ?? 0)}
              onChange={(v) => set(field, v)}
              options={dateCols.map((c) => ({ value: c.id, label: c.title }))}
              placeholder={dateCols.length ? "Selecione a coluna" : "Crie uma coluna de data primeiro"}
            />
          </Labeled>
        );
      case "trigger_days_before":
        return (
          <Labeled key={field} label="Dias antes do prazo">
            <Input
              type="number"
              min={0}
              max={60}
              value={String(values[field] ?? 2)}
              onChange={(e) => set(field, Number(e.target.value))}
            />
          </Labeled>
        );
      case "trigger_group":
        return (
          <Labeled key={field} label="Quando mover para o grupo (opcional)">
            <Select
              value={Number(values[field] ?? 0)}
              onChange={(v) => set(field, v)}
              options={[
                { value: 0, label: "Qualquer grupo" },
                ...groups.map((g) => ({ value: g.id, label: g.title })),
              ]}
            />
          </Labeled>
        );
      case "action_group":
        return (
          <Labeled key={field} label="Mover para o grupo">
            <Select
              value={Number(values[field] ?? 0)}
              onChange={(v) => set(field, v)}
              options={groups.map((g) => ({ value: g.id, label: g.title }))}
            />
          </Labeled>
        );
      case "action_status_column":
        return (
          <Labeled key={field} label="Coluna de status (ação)">
            <Select
              value={Number(values[field] ?? 0)}
              onChange={(v) => {
                set(field, v);
                set("action_status_label", "");
              }}
              options={statusCols.map((c) => ({ value: c.id, label: c.title }))}
            />
          </Labeled>
        );
      case "action_status_label": {
        const opts = actionStatusCol
          ? getOptions(actionStatusCol).filter((o) => !o.disabled)
          : [];
        return (
          <Labeled key={field} label="Mudar status para">
            <Select
              value={String(values[field] ?? "")}
              onChange={(v) => set(field, v)}
              options={opts.map((o) => ({ value: o.label, label: o.label, color: o.color }))}
              placeholder="Selecione o status"
            />
          </Labeled>
        );
      }
      case "action_person_column":
        return (
          <Labeled key={field} label="Coluna de pessoa">
            <Select
              value={Number(values[field] ?? 0)}
              onChange={(v) => set(field, v)}
              options={personCols.map((c) => ({ value: c.id, label: c.title }))}
              placeholder={personCols.length ? "Selecione a coluna" : "Crie uma coluna de pessoa primeiro"}
            />
          </Labeled>
        );
      case "action_user":
        return (
          <Labeled key={field} label="Usuário">
            <Select
              value={Number(values[field] ?? 0)}
              onChange={(v) => set(field, v)}
              options={members.map((m) => ({ value: m.id, label: m.name }))}
              placeholder="Selecione o usuário"
            />
          </Labeled>
        );
      case "action_date_column":
        return (
          <Labeled key={field} label="Coluna de data (ação)">
            <Select
              value={Number(values[field] ?? 0)}
              onChange={(v) => set(field, v)}
              options={dateCols.map((c) => ({ value: c.id, label: c.title }))}
              placeholder={dateCols.length ? "Selecione a coluna" : "Crie uma coluna de data primeiro"}
            />
          </Labeled>
        );
      case "action_days_from_now":
        return (
          <Labeled key={field} label="Prazo = hoje + dias">
            <Input
              type="number"
              min={0}
              max={365}
              value={String(values[field] ?? 7)}
              onChange={(e) => set(field, Number(e.target.value))}
            />
          </Labeled>
        );
      case "action_message":
        return (
          <Labeled key={field} label="Mensagem">
            <Input
              value={String(values[field] ?? "")}
              onChange={(e) => set(field, e.target.value)}
              placeholder="Texto da notificação/comentário"
            />
          </Labeled>
        );
      case "action_subitem_name":
        return (
          <Labeled key={field} label="Nome do subitem">
            <Input
              value={String(values[field] ?? "")}
              onChange={(e) => set(field, e.target.value)}
              placeholder="Ex.: Checklist inicial"
            />
          </Labeled>
        );
      case "action_board":
        return (
          <Labeled key={field} label="Board de destino">
            <Select
              value={Number(values[field] ?? 0)}
              onChange={(v) => set(field, v)}
              options={otherBoards.map((b) => ({ value: b.id, label: b.name }))}
              placeholder={otherBoards.length ? "Selecione o board" : "Nenhum outro board disponível"}
            />
          </Labeled>
        );
      default:
        return null;
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <button
        onClick={onBack}
        className="flex w-fit items-center gap-1 text-[12px] text-ink-muted hover:text-ink"
      >
        <ArrowLeft size={12} /> Receitas
      </button>

      <div className="rounded-xl border border-border bg-surface/50 p-4">
        <div className="mb-1 flex items-center gap-2">
          <Zap size={14} className="text-primary" />
          <p className="text-[13px] font-semibold text-ink">{recipe.title}</p>
        </div>
        <p className="mb-4 text-[12px] text-ink-muted">{recipe.description}</p>

        <div className="flex flex-col gap-3">{recipe.fields.map(renderField)}</div>

        <div className="mt-4 flex justify-end">
          <Button
            size="sm"
            disabled={missingRequired()}
            onClick={() => onSave(buildPayload())}
          >
            <Zap size={13} /> Criar automação
          </Button>
        </div>
      </div>
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
        {label}
      </label>
      {children}
    </div>
  );
}
