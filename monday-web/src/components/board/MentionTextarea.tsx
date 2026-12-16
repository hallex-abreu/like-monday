"use client";

import { useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { useMembersStore } from "@/stores/membersStore";

interface MentionTextareaProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  className?: string;
}

// Textarea com autocomplete de menção (@nome) usando os membros do time.
export function MentionTextarea({
  value,
  onChange,
  placeholder,
  rows = 3,
  className,
}: MentionTextareaProps) {
  const { members } = useMembersStore();
  const ref = useRef<HTMLTextAreaElement>(null);
  // query = texto após o "@" antes do cursor; null quando não há menção em curso.
  const [query, setQuery] = useState<string | null>(null);
  const [caret, setCaret] = useState(0);

  const matches =
    query === null
      ? []
      : members
          .filter((m) =>
            m.name.toLowerCase().includes(query.toLowerCase()),
          )
          .slice(0, 6);

  function detectMention(text: string, pos: number) {
    const upToCaret = text.slice(0, pos);
    // Captura "@" seguido de caracteres não-espaço, no fim do texto antes do cursor.
    const m = upToCaret.match(/(?:^|\s)@([^\s@]*)$/);
    setQuery(m ? m[1] : null);
    setCaret(pos);
  }

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    onChange(e.target.value);
    detectMention(e.target.value, e.target.selectionStart ?? 0);
  }

  function pick(name: string) {
    const before = value.slice(0, caret);
    const after = value.slice(caret);
    // Remove o "@query" que está no fim de `before` e insere "@Nome ".
    const replaced = before.replace(/@([^\s@]*)$/, `@${name} `);
    const next = replaced + after;
    onChange(next);
    setQuery(null);
    // Reposiciona o cursor logo após a menção inserida.
    requestAnimationFrame(() => {
      const el = ref.current;
      if (el) {
        const newPos = replaced.length;
        el.focus();
        el.setSelectionRange(newPos, newPos);
      }
    });
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        value={value}
        onChange={handleChange}
        onKeyDown={(e) => {
          if (e.key === "Escape") setQuery(null);
        }}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        placeholder={placeholder}
        rows={rows}
        className={className}
      />
      {query !== null && matches.length > 0 && (
        <ul className="absolute left-3 top-full z-50 mt-1 w-60 overflow-hidden rounded-lg border border-border bg-card shadow-lg">
          {matches.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(m.name);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink hover:bg-surface"
              >
                <Avatar name={m.name} src={m.photo_url} size="sm" />
                <span className="truncate">{m.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
