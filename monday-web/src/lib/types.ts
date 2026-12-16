export type Role = "owner" | "admin" | "member" | "viewer" | "guest";
export type UserStatus = "active" | "pending";

export interface AuthUser {
  id: number;
  account_id: number;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  photo_url: string;
  // Preferência de receber notificações por e-mail (pode faltar em sessões
  // persistidas antes da feature — tratar como true por padrão).
  notify_email?: boolean;
}

export interface Employee {
  id: number;
  account_id: number;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  photo_url: string;
  verified_user: boolean;
  // Data de entrada na conta (pode faltar em respostas antigas em cache).
  created_at?: string;
  // Nome de quem convidou (vazio = self-signup/dono).
  invited_by?: string;
}

// Equipe da conta (agrupamento de usuários, estilo monday).
export interface Team {
  id: number;
  name: string;
  member_ids: number[];
}

// ----- OKRs -----

export interface OkrFolder {
  id: number;
  name: string;
}

export interface KeyResult {
  id: number;
  objective_id: number;
  title: string;
  progress: number; // 0–100
}

export interface Objective {
  id: number;
  folder_id: number; // 0 = sem pasta
  name: string;
  description: string;
  owner_id: number; // 0 = sem dono
  quarter: string;
  progress: number; // média dos KRs (calculada no backend)
  key_results: KeyResult[];
}

export interface OkrOverview {
  folders: OkrFolder[];
  objectives: Objective[];
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

// ===== Boards =====

export type ColumnType =
  | "text"
  | "status"
  | "person"
  | "date"
  | "number"
  | "file"
  | "dropdown"
  | "timeline"
  | "priority"
  | "confirmation"
  | "doc"
  | "phone"
  | "email"
  | "link"
  | "country"
  | "rating"
  | "hour"
  | "connect_boards"
  | "long_text"
  | "notes"
  | "auto_id"
  | "location"
  | "world_clock"
  | "creative_brief"
  | "button"
  | "ai";

// Config guardada em Column.settings para colunas do tipo button.
// Reusa as ações da engine de automações do backend.
export interface ButtonSettings {
  label?: string;
  color?: string;
  action?: "move_to_group" | "set_status";
  group_id?: number;
  column_id?: number;
  value?: string;
}

// ===== Colunas de IA (AI Blocks) =====
// Cada bloco de IA da "Central de colunas" é uma coluna do tipo `ai` com uma
// `action` diferente em Column.settings. Todos usam o mesmo motor (POST /ai/generate).
export type AiAction =
  | "translate" // traduz uma coluna de origem
  | "summarize" // resume uma coluna de origem
  | "assign_labels" // sugere um rótulo/categoria para o item
  | "prioritize" // sugere prioridade (Alta/Média/Baixa)
  | "summarize_updates" // resume a thread de atualizações do item
  | "assign_people" // sugere a pessoa mais adequada
  | "custom_prompt" // instrução livre usando os dados do item
  | "sentiment" // detecta sentimento de uma coluna (Positivo/Neutro/Negativo)
  | "extract_from_file" // extrai informação (base textual por enquanto)
  | "generate_docs" // gera um documento estruturado a partir do item
  | "improve_text" // melhora o texto de uma coluna
  | "write" // gera qualquer saída conforme a instrução
  | "extract_info"; // extrai uma informação específica de uma coluna

// Config (nível da coluna) de uma coluna de IA, guardada em Column.settings.
export interface AiColumnSettings {
  action?: AiAction;
  source_column_id?: number; // coluna de origem, quando o bloco exige
  prompt?: string; // instrução do usuário (custom_prompt/write/extract_info)
  language?: string; // idioma alvo (translate)
}

// Valor da coluna cronograma (timeline): intervalo de datas.
export interface TimelineValue {
  start: string | null;
  end: string | null;
}

// Entrada da coluna de notas (Meeting notes / Creative brief). Cada nota tem
// texto, autor (resolvido no servidor, cacheado aqui) e timestamp ISO.
export interface NotesValue {
  id: string;
  text: string;
  author_id?: number;
  author_name?: string;
  created_at: string;
}

// Valor da coluna Local (address + lat/lng opcionais). `address` é o único
// obrigatório para exibição; lat/lng podem ser preenchidos via geolocation.
export interface LocationValue {
  address?: string;
  lat?: number;
  lng?: number;
}

// Metadados de um arquivo enviado (avatar, anexo de tarefa ou coluna de arquivo).
export interface FileUpload {
  id: number;
  item_id: number;
  name: string;
  url: string;
  size: number;
  mime_type: string;
  created_at: string;
}

export interface Workspace {
  id: number;
  name: string;
  boards?: Board[];
  docs?: Doc[];
  panels?: Panel[];
}

export interface Board {
  id: number;
  workspace_id: number;
  name: string;
}

// Documento de texto rico (estilo monday Docs / Notion).
export interface Doc {
  id: number;
  workspace_id: number;
  title: string;
}

export interface DocFull extends Doc {
  content: string; // JSON serializado do editor (Tiptap)
}

// Painel (dashboard configurável, estilo monday).
export interface Panel {
  id: number;
  workspace_id: number;
  name: string;
}

export interface PanelFull extends Panel {
  config: string; // JSON serializado de Widget[]
}

// Schema dos widgets (client-only, serializado em PanelFull.config).
// Como no monday, cada widget conecta VÁRIOS boards e agrega os dados de todos.
// As colunas são casadas entre boards pelo título + tipo (col_title / col_type).
export type WidgetType = "battery" | "bars" | "number" | "pie" | "trend";

export interface Widget {
  id: string; // uuid
  type: WidgetType;
  title: string;
  board_ids: number[]; // boards conectados (agrega todos)
  board_id?: number; // legado (compat com widgets antigos)
  // battery / pie / bars: agrupar por "group" (grupos) ou por uma coluna (col_title/type).
  group_by?: "group" | "column";
  col_title?: string; // título da coluna a casar entre boards (grupo/soma/filtro/data)
  col_type?: string; // tipo da coluna (status/priority/dropdown/person/number/date)
  // number: métrica de contagem ou soma de uma coluna numérica.
  metric?: "count" | "sum";
  filter_label?: string; // number/count: filtra itens com esse valor (vazio = todos)
  // trend: granularidade do agrupamento temporal (por coluna de data).
  granularity?: "day" | "month";
}

export interface Group {
  id: number;
  title: string;
  color: string;
  position: number;
  // Estado persistido de "grupo recolhido" (PATCH /boards/:id/groups/:groupId).
  collapsed: boolean;
}

export interface Column {
  id: number;
  title: string;
  type: ColumnType;
  settings: Record<string, unknown>;
  position: number;
}

// Valor de uma célula. A coluna "file" guarda um array de ids de FileUpload,
// "dropdown" um array de rótulos, "timeline" um intervalo e "confirmation" um booleano.
export type CellValue =
  | string
  | number
  | number[]
  | string[]
  | boolean
  | TimelineValue
  | NotesValue[]
  | LocationValue
  | null;

// Valores das colunas, indexados pelo id da coluna.
export type ItemValues = Record<string, CellValue>;

export interface Item {
  id: number;
  group_id: number;
  parent_id: number;
  name: string;
  values: ItemValues;
  position: number;
  updates_count: number;
}

export interface StatusOption {
  id: number;
  column_id: number;
  label: string;
  color: string;
  position: number;
  disabled: boolean;
}

export interface ItemUpdate {
  id: number;
  item_id: number;
  user_id: number;
  author_name: string;
  body: string;
  file_id?: number;
  file_name?: string;
  file_url?: string;
  created_at: string;
}

// Evento do histórico automático (Activity Log) de um item.
export type ActivityAction =
  | "created"
  | "name_changed"
  | "value_changed"
  | "moved";

export interface ItemActivity {
  id: number;
  item_id: number;
  board_id: number;
  user_id: number;
  author_name: string;
  action: ActivityAction;
  field: string;
  column_type: string;
  old_value: string;
  new_value: string;
  created_at: string;
}

// ===== Automações (gatilho → ação, modelo 80/20) =====

export type AutomationTriggerType =
  | "status_changed"
  | "item_created"
  | "assignee_changed"
  | "column_changed"
  | "form_submitted"
  | "item_moved_group"
  | "date_arrived"
  | "date_overdue";

export type AutomationActionType =
  | "move_to_group"
  | "set_status"
  | "notify_user"
  | "assign_person"
  | "set_date"
  | "archive_item"
  | "create_subitem"
  | "add_comment"
  | "create_item_board";

export interface AutomationTriggerConfig {
  column_id?: number;
  label?: string;
  value?: string;
  group_id?: number;
  days_before?: number;
  not_status_label?: string;
}

export interface AutomationActionConfig {
  group_id?: number;
  column_id?: number;
  value?: string;
  user_id?: number;
  notify_assignee?: boolean;
  message?: string;
  days_from_now?: number;
  name?: string;
  board_id?: number;
}

export interface Automation {
  id: number;
  board_id: number;
  name: string;
  enabled: boolean;
  trigger_type: AutomationTriggerType;
  trigger_config: AutomationTriggerConfig | null;
  action_type: AutomationActionType;
  action_config: AutomationActionConfig | null;
  created_at: string;
}

export interface AutomationRun {
  id: number;
  automation_id: number;
  item_id: number;
  status: "success" | "failed";
  error_message?: string;
  attempt: number;
  started_at: string;
  finished_at: string;
}

export interface DashboardStats {
  total_workspaces: number;
  total_boards: number;
  total_items: number;
  total_members: number;
  status_distribution: { label: string; color: string; count: number }[];
  per_board: { board_id: number; name: string; items: number }[];
}

export type BoardViewType =
  | "table"
  | "kanban"
  | "calendar"
  | "timeline"
  | "form"
  | "cards"
  | "files"
  | "chart"
  | "workload";

// Configurações de compartilhamento da view Formulário (BoardView.settings quando type === "form").
export interface FormSettings {
  is_active: boolean;
  require_login: boolean;
  title?: string;
  description?: string;
  // IDs de colunas visíveis no formulário público. Se vazio/undefined,
  // mostra todas as colunas suportadas (whitelist padrão).
  visible_columns?: number[];
}

export interface BoardView {
  id: number;
  board_id: number;
  type: BoardViewType;
  name: string;
  settings: FormSettings | Record<string, unknown>;
  share_token?: string;
  has_password?: boolean;
  position: number;
}

// ===== Formulário público (link compartilhado) =====
export interface PublicFormField {
  column_id: number;
  title: string;
  type: ColumnType;
  options?: { id: number; label: string; color: string }[];
}

export interface PublicForm {
  board_name: string;
  title: string;
  description: string;
  has_password: boolean;
  require_login: boolean;
  is_active: boolean;
  fields: PublicFormField[];
  groups: { id: number; title: string }[];
}

export interface BoardFull {
  id: number;
  workspace_id: number;
  name: string;
  groups: Group[];
  columns: Column[];
  items: Item[];
  views: BoardView[];
}

// ===== Configuração de IA (integração de LLM) =====
// Provedores de LLM suportados. Espelha as constantes do backend.
export type LLMProvider = "openai" | "gemini" | "anthropic";

// Resposta de GET/PUT /integrations/llm. Nunca contém a API key em texto puro —
// apenas `configured` (se há chave salva) e `key_preview` mascarado.
export interface AISettings {
  provider: LLMProvider;
  configured: boolean;
  key_preview: string;
  model: string;
}
