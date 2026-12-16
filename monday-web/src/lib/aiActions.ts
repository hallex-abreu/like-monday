import type { AiAction, AiColumnSettings } from "@/lib/types";

// Metadados de cada bloco de IA exibido na "Central de colunas" (categoria
// "Alimentado por IA") e usados pela célula de IA para saber o que configurar.
export interface AiActionMeta {
  action: AiAction;
  label: string;
  description: string;
  color: string; // cor do quadradinho do ícone (padrão da central de colunas)
  needsSource: boolean; // exige escolher uma coluna de origem
  needsInstruction: boolean; // usa uma instrução/prompt do usuário
  needsLanguage?: boolean; // idioma alvo (só translate)
  outputHint?: string; // dica do formato de saída (para o placeholder)
}

// Ordem espelha o painel "Alimentado por IA" da monday.
export const AI_ACTIONS: AiActionMeta[] = [
  {
    action: "translate",
    label: "Traduzir",
    description: "Traduz automaticamente uma coluna selecionada.",
    color: "#0073ea",
    needsSource: true,
    needsInstruction: false,
    needsLanguage: true,
  },
  {
    action: "summarize",
    label: "Resumir",
    description: "Gera uma versão resumida do conteúdo escolhido.",
    color: "#00c875",
    needsSource: true,
    needsInstruction: false,
  },
  {
    action: "assign_labels",
    label: "Atribuir rótulos",
    description: "Sugere automaticamente o rótulo mais relevante para o item.",
    color: "#a25ddc",
    needsSource: false,
    needsInstruction: false,
  },
  {
    action: "prioritize",
    label: "Priorizar com IA",
    description: "Sugere a prioridade do item (Alta, Média ou Baixa).",
    color: "#fdab3d",
    needsSource: false,
    needsInstruction: false,
  },
  {
    action: "summarize_updates",
    label: "Resumir atualizações",
    description: "Resume a thread de comentários/atualizações do item.",
    color: "#579bfc",
    needsSource: false,
    needsInstruction: false,
  },
  {
    action: "assign_people",
    label: "Atribuir pessoas",
    description: "Sugere a pessoa mais adequada para o item.",
    color: "#e2445c",
    needsSource: false,
    needsInstruction: false,
  },
  {
    action: "custom_prompt",
    label: "Prompt customizado",
    description: "Escreve qualquer texto usando as propriedades do item.",
    color: "#7e3b8a",
    needsSource: false,
    needsInstruction: true,
    outputHint: "Ex.: Escreva um resumo executivo deste item em 2 linhas.",
  },
  {
    action: "sentiment",
    label: "Detecção de sentimento",
    description: "Detecta o sentimento do conteúdo (Positivo/Neutro/Negativo).",
    color: "#ff642e",
    needsSource: true,
    needsInstruction: false,
  },
  {
    action: "extract_from_file",
    label: "Extrair de arquivo",
    description: "Extrai informação a partir do conteúdo (base textual).",
    color: "#00d1d1",
    needsSource: true,
    needsInstruction: true,
    outputHint: "Ex.: Extraia o valor total e a data de vencimento.",
  },
  {
    action: "generate_docs",
    label: "Gerar documento",
    description: "Cria um texto estruturado a partir dos dados do item.",
    color: "#9d50dd",
    needsSource: false,
    needsInstruction: true,
    outputHint: "Ex.: Gere um briefing com objetivo, escopo e próximos passos.",
  },
  {
    action: "improve_text",
    label: "Melhorar texto",
    description: "Gera uma versão aprimorada do texto escolhido.",
    color: "#66ccff",
    needsSource: true,
    needsInstruction: false,
  },
  {
    action: "write",
    label: "Escrever com IA",
    description: "Gera qualquer tipo de saída conforme sua instrução.",
    color: "#00c875",
    needsSource: false,
    needsInstruction: true,
    outputHint: "Ex.: Escreva um e-mail de follow-up para o cliente.",
  },
  {
    action: "extract_info",
    label: "Extrair informação",
    description: "Encontra e extrai uma informação de outra coluna.",
    color: "#579bfc",
    needsSource: true,
    needsInstruction: true,
    outputHint: "Ex.: Extraia o nome da empresa mencionada.",
  },
];

export function getAiActionMeta(action: AiAction | undefined): AiActionMeta {
  return AI_ACTIONS.find((a) => a.action === action) ?? AI_ACTIONS[0];
}

// Extrai texto puro de um valor que pode ser JSON do Tiptap (texto longo /
// updates) ou texto simples. Evita mandar JSON cru para o modelo.
export function toPlainText(raw: unknown): string {
  if (raw == null) return "";
  const str = typeof raw === "string" ? raw : String(raw);
  let doc: unknown;
  try {
    doc = JSON.parse(str);
  } catch {
    return str;
  }
  if (!doc || typeof doc !== "object" || !("type" in doc)) return str;
  const parts: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const n = node as { text?: unknown; content?: unknown };
    if (typeof n.text === "string") parts.push(n.text);
    if (Array.isArray(n.content)) n.content.forEach(walk);
  };
  walk(doc);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

// Contexto montado pela célula para alimentar o prompt de cada bloco.
export interface AiPromptContext {
  itemName: string;
  sourceText: string; // conteúdo da coluna de origem (quando aplicável)
  allFields: string; // "- Coluna: valor" de todas as colunas do item
  members: string[]; // nomes da equipe (assign_people)
  updatesText: string; // thread de atualizações (summarize_updates)
  settings: AiColumnSettings;
}

// Constrói o prompt final enviado a POST /ai/generate para cada bloco.
export function buildAiPrompt(ctx: AiPromptContext): string {
  const { itemName, sourceText, allFields, members, updatesText, settings } = ctx;
  const action = settings.action ?? "custom_prompt";
  const instruction = (settings.prompt ?? "").trim();
  const language = (settings.language ?? "Português").trim() || "Português";
  const src = sourceText.trim() || "(coluna de origem vazia)";

  switch (action) {
    case "translate":
      return `Traduza o texto a seguir para ${language}. Responda apenas com a tradução, sem comentários.\n\nTexto:\n${src}`;
    case "summarize":
      return `Resuma o texto a seguir em poucas frases, preservando os pontos principais. Responda apenas com o resumo.\n\nTexto:\n${src}`;
    case "improve_text":
      return `Reescreva o texto a seguir melhorando clareza, gramática e tom profissional, mantendo o significado. Responda apenas com o texto melhorado.\n\nTexto:\n${src}`;
    case "sentiment":
      return `Analise o sentimento do texto a seguir. Responda com apenas UMA palavra: Positivo, Neutro ou Negativo.\n\nTexto:\n${src}`;
    case "extract_info":
      return `Extraia a seguinte informação do texto: ${instruction || "a informação principal"}. Responda apenas com o valor extraído, sem explicações.\n\nTexto:\n${src}`;
    case "extract_from_file":
      return `Extraia a seguinte informação do conteúdo abaixo: ${instruction || "os dados principais"}. Responda apenas com o resultado.\n\nConteúdo:\n${src}`;
    case "assign_labels":
      return `Com base nas informações do item, sugira UM rótulo/categoria curto (1 a 3 palavras) que melhor o classifique. Responda apenas com o rótulo.\n\nItem: ${itemName}\n${allFields}`;
    case "prioritize":
      return `Com base nas informações do item, classifique a prioridade. Responda com apenas uma destas palavras: Alta, Média ou Baixa.\n\nItem: ${itemName}\n${allFields}`;
    case "assign_people":
      return `Dada a equipe e as informações do item, indique a pessoa mais adequada para assumi-lo. Responda apenas com o nome, exatamente como aparece na lista.\n\nEquipe: ${members.join(", ") || "(sem membros)"}\n\nItem: ${itemName}\n${allFields}`;
    case "summarize_updates":
      return `Resuma a thread de atualizações/comentários do item "${itemName}". Destaque decisões tomadas e pendências. Responda apenas com o resumo.\n\nAtualizações:\n${updatesText.trim() || "(sem atualizações)"}`;
    case "generate_docs":
      return `${instruction || "Gere um documento estruturado (com títulos e tópicos)"} a partir dos dados do item a seguir. Formate de forma clara e organizada.\n\nItem: ${itemName}\n${allFields}`;
    case "custom_prompt":
    case "write":
    default: {
      const base = instruction || "Escreva um texto útil sobre este item.";
      return `${base}\n\nContexto do item "${itemName}":\n${allFields}`;
    }
  }
}
