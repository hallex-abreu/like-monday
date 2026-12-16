import type {
  AutomationTriggerType,
  AutomationActionType,
} from "./types";

// Campos configuráveis que uma receita pode exigir do usuário.
// A UI renderiza um controle para cada um, na ordem.
export type RecipeField =
  | "trigger_status_column" // coluna status do gatilho
  | "trigger_status_label" // rótulo do gatilho ("mudar para X")
  | "trigger_any_column" // qualquer coluna (column_changed)
  | "trigger_date_column" // coluna de data (gatilhos de prazo)
  | "trigger_days_before" // dias antes do prazo
  | "trigger_group" // grupo (item movido para)
  | "action_group" // grupo de destino
  | "action_status_column" // coluna status da ação
  | "action_status_label" // rótulo da ação
  | "action_person_column" // coluna pessoa da ação
  | "action_user" // usuário alvo (atribuir/notificar)
  | "action_date_column" // coluna de data da ação
  | "action_days_from_now" // prazo = hoje + N dias
  | "action_message" // mensagem (notificação/comentário)
  | "action_subitem_name" // nome do subitem
  | "action_board"; // board de destino (cross-board)

export interface AutomationRecipe {
  id: string;
  category: string;
  title: string;
  description: string;
  trigger_type: AutomationTriggerType;
  action_type: AutomationActionType;
  fields: RecipeField[];
  /** Presets fixos aplicados sem perguntar ao usuário. */
  presets?: {
    trigger?: Record<string, unknown>;
    action?: Record<string, unknown>;
  };
}

// Biblioteca inicial de receitas 80/20 (espelha a lista do PRD).
export const AUTOMATION_RECIPES: AutomationRecipe[] = [
  // ---- A) Status → ações ----
  {
    id: "status-move-group",
    category: "Status",
    title: "Status muda → mover para grupo",
    description: "Quando o status mudar para X, mover o item para um grupo.",
    trigger_type: "status_changed",
    action_type: "move_to_group",
    fields: ["trigger_status_column", "trigger_status_label", "action_group"],
  },
  {
    id: "status-archive",
    category: "Status",
    title: "Status muda → arquivar item",
    description: "Quando o status mudar para X (ex.: Pronto), arquivar o item.",
    trigger_type: "status_changed",
    action_type: "archive_item",
    fields: ["trigger_status_column", "trigger_status_label"],
  },
  {
    id: "status-notify",
    category: "Status",
    title: "Status muda → notificar alguém",
    description: "Quando o status mudar para X (ex.: Travado), notificar um usuário.",
    trigger_type: "status_changed",
    action_type: "notify_user",
    fields: ["trigger_status_column", "trigger_status_label", "action_user", "action_message"],
  },
  {
    id: "status-assign",
    category: "Status",
    title: "Status muda → atribuir responsável",
    description: "Quando o status mudar para X, atribuir um responsável padrão.",
    trigger_type: "status_changed",
    action_type: "assign_person",
    fields: ["trigger_status_column", "trigger_status_label", "action_person_column", "action_user"],
  },
  {
    id: "status-comment",
    category: "Status",
    title: "Status muda → comentário automático",
    description: "Quando o status mudar para X, registrar um comentário no item.",
    trigger_type: "status_changed",
    action_type: "add_comment",
    fields: ["trigger_status_column", "trigger_status_label", "action_message"],
  },

  // ---- B) Datas / SLA ----
  {
    id: "due-soon-notify",
    category: "Prazos",
    title: "Prazo se aproximando → notificar responsável",
    description: "Quando faltar N dias para o prazo, notificar os responsáveis do item.",
    trigger_type: "date_arrived",
    action_type: "notify_user",
    fields: ["trigger_date_column", "trigger_days_before", "action_message"],
    presets: { action: { notify_assignee: true } },
  },
  {
    id: "due-today-notify",
    category: "Prazos",
    title: "Prazo chegou → notificar responsável",
    description: "No dia do prazo, notificar os responsáveis do item.",
    trigger_type: "date_arrived",
    action_type: "notify_user",
    fields: ["trigger_date_column", "action_message"],
    presets: { trigger: { days_before: 0 }, action: { notify_assignee: true } },
  },
  {
    id: "overdue-set-status",
    category: "Prazos",
    title: "Prazo venceu → mudar status",
    description: "Quando o prazo vencer, mudar o status para X (ex.: Atrasado).",
    trigger_type: "date_overdue",
    action_type: "set_status",
    fields: ["trigger_date_column", "action_status_column", "action_status_label"],
  },
  {
    id: "overdue-notify",
    category: "Prazos",
    title: "Prazo venceu → notificar",
    description: "Quando o prazo vencer, notificar os responsáveis e/ou um usuário.",
    trigger_type: "date_overdue",
    action_type: "notify_user",
    fields: ["trigger_date_column", "action_user", "action_message"],
    presets: { action: { notify_assignee: true } },
  },

  // ---- C) Responsável / handoff ----
  {
    id: "assignee-notify",
    category: "Responsável",
    title: "Responsável atribuído → notificar",
    description: "Quando alguém for atribuído a um item, notificar essa pessoa.",
    trigger_type: "assignee_changed",
    action_type: "notify_user",
    fields: ["action_message"],
    presets: { action: { notify_assignee: true } },
  },
  {
    id: "assignee-comment",
    category: "Responsável",
    title: "Responsável mudou → comentário de handoff",
    description: "Quando o responsável mudar, registrar um comentário de passagem de bastão.",
    trigger_type: "assignee_changed",
    action_type: "add_comment",
    fields: ["action_message"],
  },

  // ---- D) Criação de item ----
  {
    id: "created-set-status",
    category: "Novos itens",
    title: "Item criado → status inicial",
    description: "Quando um item for criado, definir o status inicial (ex.: Novo).",
    trigger_type: "item_created",
    action_type: "set_status",
    fields: ["action_status_column", "action_status_label"],
  },
  {
    id: "created-set-due",
    category: "Novos itens",
    title: "Item criado → prazo padrão",
    description: "Quando um item for criado, definir o prazo para hoje + N dias.",
    trigger_type: "item_created",
    action_type: "set_date",
    fields: ["action_date_column", "action_days_from_now"],
  },
  {
    id: "created-subitem",
    category: "Novos itens",
    title: "Item criado → criar subitem checklist",
    description: "Quando um item for criado, criar um subitem padrão (ex.: checklist).",
    trigger_type: "item_created",
    action_type: "create_subitem",
    fields: ["action_subitem_name"],
  },
  {
    id: "created-assign",
    category: "Novos itens",
    title: "Item criado → atribuir responsável padrão",
    description: "Quando um item for criado, atribuir automaticamente um responsável.",
    trigger_type: "item_created",
    action_type: "assign_person",
    fields: ["action_person_column", "action_user"],
  },

  // ---- E) Formulários ----
  {
    id: "form-set-status",
    category: "Formulários",
    title: "Formulário enviado → status de triagem",
    description: "Quando chegar uma resposta de formulário, definir o status (ex.: Aguardando triagem).",
    trigger_type: "form_submitted",
    action_type: "set_status",
    fields: ["action_status_column", "action_status_label"],
  },
  {
    id: "form-assign",
    category: "Formulários",
    title: "Formulário enviado → atribuir triagem",
    description: "Quando chegar uma resposta de formulário, atribuir para a pessoa da triagem.",
    trigger_type: "form_submitted",
    action_type: "assign_person",
    fields: ["action_person_column", "action_user"],
  },
  {
    id: "form-notify",
    category: "Formulários",
    title: "Formulário enviado → notificar",
    description: "Quando chegar uma resposta de formulário, notificar um usuário.",
    trigger_type: "form_submitted",
    action_type: "notify_user",
    fields: ["action_user", "action_message"],
  },

  // ---- F) Movimentação / cross-board ----
  {
    id: "moved-comment",
    category: "Movimentação",
    title: "Item movido de grupo → comentário",
    description: "Quando um item for movido para um grupo, registrar um comentário.",
    trigger_type: "item_moved_group",
    action_type: "add_comment",
    fields: ["trigger_group", "action_message"],
  },
  {
    id: "status-crossboard",
    category: "Movimentação",
    title: "Status muda → criar item em outro board",
    description: "Quando o status mudar para X, criar um item com o mesmo nome em outro board (handoff).",
    trigger_type: "status_changed",
    action_type: "create_item_board",
    fields: ["trigger_status_column", "trigger_status_label", "action_board"],
  },
];

export const RECIPE_CATEGORIES = Array.from(
  new Set(AUTOMATION_RECIPES.map((r) => r.category)),
);
