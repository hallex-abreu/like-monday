"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import type { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle, Color } from "@tiptap/extension-text-style";
import { TextAlign } from "@tiptap/extension-text-align";
import { Underline } from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import type { EditorView } from "@tiptap/pm/view";
import { Avatar } from "@/components/ui/Avatar";
import { useMembersStore } from "@/stores/membersStore";
import { CellPopover } from "./CellPopover";

interface LongTextCellProps {
  value: string | null;
  onChange: (value: string) => void;
}

// Texto longo salvo no backend como JSON serializado do Tiptap (igual ao
// editor de atualizações). Compatível com texto legado: ao montar, tenta
// parsear — se for texto puro, usa como parágrafo simples.
function parseBody(raw: string | null) {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && "type" in parsed) {
      return parsed;
    }
  } catch {
    /* não é JSON */
  }
  return raw;
}

// Extrai o texto puro de um valor de texto longo para a prévia da célula
// fechada. Se o valor for o JSON do Tiptap, percorre os nós de texto; se for
// texto legado (não-JSON), devolve como está. Evita mostrar o JSON cru na grade.
function extractPlainText(raw: string | null): string {
  if (!raw) return "";
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch {
    return raw; // texto puro legado
  }
  if (!doc || typeof doc !== "object" || !("type" in doc)) return raw;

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

const baseExtensions = [
  StarterKit.configure({ link: false }),
  TextStyle,
  Color,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  Underline,
  Link.configure({
    openOnClick: false,
    autolink: true,
    protocols: ["http", "https", "mailto", "tel"],
    HTMLAttributes: {
      rel: "noopener noreferrer",
      target: "_blank",
      class: "underline text-primary",
    },
  }),
  Placeholder.configure({
    placeholder: "Escreva um texto longo. Use @ para mencionar alguém.",
  }),
];

interface MentionItem {
  id: number;
  name: string;
  photo_url: string | null;
}

interface SuggestionState {
  open: boolean;
  query: string;
  range: { from: number; to: number } | null;
  activeIndex: number;
}

function buildSuggestionList(
  query: string,
  members: MentionItem[],
): MentionItem[] {
  const q = query.toLowerCase().trim();
  if (!q) return members.slice(0, 6);
  return members.filter((m) => m.name.toLowerCase().includes(q)).slice(0, 6);
}

function detectMention(view: EditorView): {
  query: string;
  range: { from: number; to: number };
} | null {
  const { state } = view;
  const { $from } = state.selection;
  const textBefore = $from.parent.textBetween(
    0,
    $from.parentOffset,
    "\n",
    "\n",
  );
  const match = /(?:^|\s)@([^\s@]*)$/.exec(textBefore);
  if (!match) return null;
  const query = match[1] ?? "";
  const overlap = query.length + 1; // 1 = "@"
  return {
    query,
    range: { from: $from.pos - overlap, to: $from.pos },
  };
}

/**
 * Hook que faz autocomplete de menção ao digitar `@` no editor Tiptap.
 *
 * O `handleKeyDown` (em `editorProps`) é o ÚNICO caminho que executa antes
 * do Tiptap processar a tecla — então Enter lá retorna `true` para suprimir
 * a quebra de linha do ProseMirror. Listeners nativos de `keydown` no DOM
 * rodam DEPOIS, quando o Tiptap já enfileirou a quebra de parágrafo.
 */
function useMentionAutocomplete(members: MentionItem[]) {
  const [suggestion, setSuggestion] = useState<SuggestionState>({
    open: false,
    query: "",
    range: null,
    activeIndex: 0,
  });
  const editorRef = useRef<Editor | null>(null);

  const list = useMemo(
    () => buildSuggestionList(suggestion.query, members),
    [suggestion.query, members],
  );

  // Mantém `editorRef` em sincronia com o editor criado pelo `useEditor`.
  // É responsabilidade do caller (logo após `useEditor`) atribuir o editor.
  function bindEditor(editor: Editor | null) {
    editorRef.current = editor;
  }

  // Recalcula a cada transação do editor.
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const update = () => {
      const m = detectMention(editor.view);
      setSuggestion((prev) => {
        if (!m) {
          return prev.open
            ? { ...prev, open: false, range: null }
            : prev;
        }
        const newList = buildSuggestionList(m.query, members);
        const activeIndex = prev.activeIndex >= newList.length ? 0 : prev.activeIndex;
        return {
          open: true,
          query: m.query,
          range: m.range,
          activeIndex,
        };
      });
    };
    editor.on("transaction", update);
    editor.on("selectionUpdate", update);
    update();
    return () => {
      editor.off("transaction", update);
      editor.off("selectionUpdate", update);
    };
  }, [members]);

  function insert(name: string) {
    const editor = editorRef.current;
    if (!editor) return;
    // Snapshot do range ANTES de qualquer mutação — `suggestion` pode mudar
    // durante o insert (o `transaction` listener dispara e reescreve).
    const cur = suggestion;
    if (!cur.range) return;
    const { from, to } = cur.range;

    // Substitui a substring `@query` por `@Nome `. Usamos uma única
    // `chain()` para que o ProseMirror faça a substituição como uma única
    // transação (sem renders intermediários e sem aplicar keymap default).
    editor
      .chain()
      .focus()
      .deleteRange({ from, to })
      .insertContent(`@${name} `)
      .run();

    // Fecha popup DEPOIS do commit (deixar pra React processar evita ler
    // `suggestion` inconsistente).
    setSuggestion({ open: false, query: "", range: null, activeIndex: 0 });
  }

  function setActive(next: number) {
    setSuggestion((prev) => {
      const max = buildSuggestionList(prev.query, members).length - 1;
      return { ...prev, activeIndex: Math.max(0, Math.min(next, max)) };
    });
  }

  function close() {
    setSuggestion({ open: false, query: "", range: null, activeIndex: 0 });
  }

  /**
   * Retorna `true` quando consumiu a tecla (e o Tiptap deve suprimir o
   * comportamento default). Retorna `false` para deixar o Tiptap agir.
   */
  function handleKeyDown(event: KeyboardEvent): boolean {
    if (!suggestion.open || !suggestion.range) return false;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive(suggestion.activeIndex + 1);
      return true;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(suggestion.activeIndex - 1);
      return true;
    }
    if (event.key === "Enter") {
      const item = list[suggestion.activeIndex];
      if (item) {
        event.preventDefault();
        insert(item.name);
        return true;
      }
      return false;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return true;
    }
    return false;
  }

  return {
    suggestion,
    list,
    bindEditor,
    insert,
    close,
    setActive,
    handleKeyDown,
  };
}

/**
 * Coluna Texto longo: célula fechada mostra prévia do texto plano. Popover
 * abre editor Tiptap com autocomplete de menção ao digitar `@`. Salva no
 * backend como JSON do Tiptap.
 */
export function LongTextCell({ value, onChange }: LongTextCellProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const { members, fetch: fetchMembers } = useMembersStore();

  // Garante que a lista de membros carrega antes do usuário digitar.
  useEffect(() => {
    if (members.length === 0) fetchMembers();
  }, [members.length, fetchMembers]);

  const [plain, setPlain] = useState<string>(() => extractPlainText(value));

  const mention = useMentionAutocomplete(members);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: baseExtensions,
    content: parseBody(value ?? null),
    editorProps: {
      attributes: {
        class: "doc-prose min-h-[180px] max-h-[60vh] overflow-y-auto px-3 py-2 text-sm text-ink outline-none",
      },
      // IMPORTANTE: este hook roda ANTES do Tiptap processar a tecla.
      // Retornar `true` suprime o comportamento default (Enter = quebrar
      // parágrafo, ↑/↓ = mover cursor, etc.).
      handleKeyDown(_view, event) {
        return mention.handleKeyDown(event);
      },
    },
    onCreate({ editor }) {
      editorRef.current = editor;
      mention.bindEditor(editor);
      // Garante que a prévia use o texto real assim que o editor monta
      // (onUpdate só dispara em edições, não no carregamento inicial).
      setPlain(editor.getText());
    },
    onUpdate: ({ editor }) => {
      setPlain(editor.getText());
    },
  });

  // Sincroniza o conteúdo se o valor externo mudar.
  useEffect(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const current = JSON.stringify(ed.getJSON());
    const incoming = JSON.stringify(parseBody(value ?? null));
    if (current !== incoming) {
      ed.commands.setContent(parseBody(value ?? null) as never);
      setPlain(ed.getText());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function handleCommit() {
    const ed = editorRef.current;
    if (!ed) return;
    const json = JSON.stringify(ed.getJSON());
    if (ed.isEmpty) {
      if (value) onChange("");
      return;
    }
    if (json !== value) onChange(json);
  }

  const preview = plain.trim();

  return (
    <div className="relative h-full">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        className="flex h-full w-full items-center px-3 text-left text-xs text-ink-soft hover:bg-primary/5"
        title="Clique para editar"
      >
        {preview ? (
          <span className="line-clamp-2">{preview}</span>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => {
          handleCommit();
          setOpen(false);
          mention.close();
        }}
        anchorRef={anchorRef}
        className="w-[28rem] rounded-lg border border-border bg-card p-0 shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-xs font-semibold text-ink">Texto longo</span>
          <button
            type="button"
            onClick={() => {
              handleCommit();
              setOpen(false);
              mention.close();
            }}
            className="rounded bg-primary px-2 py-1 text-xs font-medium text-white"
          >
            Salvar
          </button>
        </div>
        <div className="relative">
          <EditorContent editor={editor} />
          {mention.suggestion.open && mention.list.length > 0 && (
            <MentionPopover
              items={mention.list}
              activeIndex={mention.suggestion.activeIndex}
              onSelect={(item) => mention.insert(item.name)}
              onHover={(i) => mention.setActive(i)}
            />
          )}
        </div>
      </CellPopover>
    </div>
  );
}

function MentionPopover({
  items,
  activeIndex,
  onSelect,
  onHover,
}: {
  items: MentionItem[];
  activeIndex: number;
  onSelect: (item: MentionItem) => void;
  onHover: (i: number) => void;
}) {
  return (
    <ul className="pointer-events-auto absolute left-3 top-2 z-10 w-56 overflow-hidden rounded-lg border border-border bg-card shadow-lg">
      {items.map((m, i) => (
        <li key={m.id}>
          <button
            type="button"
            onMouseDown={(e) => {
              // Não deixa o textarea perder foco antes do insert.
              e.preventDefault();
              onSelect(m);
            }}
            onMouseEnter={() => onHover(i)}
            className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs ${
              i === activeIndex
                ? "bg-primary text-white"
                : "text-ink hover:bg-surface"
            }`}
          >
            <Avatar name={m.name} src={m.photo_url} size="sm" />
            <span className="truncate">{m.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
