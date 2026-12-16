"use client";

import { useEffect, useRef, useState } from "react";
import { useEditor } from "@tiptap/react";
import { Link as LinkIcon, X, ExternalLink } from "lucide-react";
import { cn } from "@/lib/cn";
import { sanitizeHref } from "@/lib/sanitize";

/**
 * Popover de Link usado no editor de atualizações.
 * Substitui o window.prompt usado antes — agora:
 *  - mostra o href atual quando o link está ativo (permite editar)
 *  - tem checkbox "abrir em nova aba" (sempre true por segurança, mas pode desligar)
 *  - normaliza URL sem scheme (google.com → https://google.com)
 *  - rejeita schemes perigosos (javascript:, data:, vbscript:)
 */
export function LinkPopover({ editor }: { editor: ReturnType<typeof useEditor> }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [newTab, setNewTab] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const isActive = editor?.isActive("link") ?? false;
  const currentHref = (editor?.getAttributes("link").href as string | undefined) ?? "";

  // Fecha ao clicar fora ou ao receber Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (
        popoverRef.current?.contains(e.target as Node) ||
        triggerRef.current?.contains(e.target as Node)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Quando abre, preenche com o href atual (se houver) e limpa erro.
  useEffect(() => {
    if (open) {
      setUrl(currentHref);
      setNewTab(true);
      setError(null);
    }
  }, [open, currentHref]);

  if (!editor) return null;

  const apply = () => {
    const safe = sanitizeHref(url);
    if (!safe) {
      // Mantém o popover aberto, mostra erro inline em vez de fechar silenciosamente.
      setError("URL inválida — use http(s)://, mailto: ou tel:");
      return;
    }
    setError(null);

    // Se há texto na seleção, aplica o mark. Se o doc está vazio ou sem
    // seleção, insere um texto placeholder clicável (corrige o caso
    // "doc novo, quero inserir link").
    const { from, to, empty } = editor.state.selection;
    const hasSelection = !empty && from !== to;

    if (hasSelection) {
      editor.chain().focus().extendMarkRange("link").setLink({
        href: safe,
        target: newTab ? "_blank" : null,
        rel: newTab ? "noopener noreferrer" : null,
      }).run();
    } else {
      // Extrai hostname como texto visível quando possível.
      let label = "novo link";
      try {
        const host = new URL(safe).hostname.replace(/^www\./, "");
        if (host) label = host;
      } catch {
        // Mantém "novo link"
      }
      editor.chain().focus().insertContent({
        type: "text",
        text: label,
        marks: [
          {
            type: "link",
            attrs: {
              href: safe,
              target: newTab ? "_blank" : null,
              rel: newTab ? "noopener noreferrer" : null,
            },
          },
        ],
      }).run();
    }
    setOpen(false);
  };

  const remove = () => {
    editor.chain().focus().unsetLink().run();
    setOpen(false);
  };

  return (
    <div className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        title="Link"
        aria-label="Link"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "rounded p-1.5 text-ink-soft transition-colors hover:bg-surface hover:text-ink",
          (isActive || open) && "bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary",
        )}
      >
        <LinkIcon size={15} />
      </button>

      {open && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Configurar link"
          className="absolute left-0 top-full z-30 mt-1 w-72 rounded-lg border border-border bg-card p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-soft">Link</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar"
              className="rounded p-0.5 text-ink-soft hover:bg-surface hover:text-ink"
            >
              <X size={14} />
            </button>
          </div>

          <label className="block text-xs font-medium text-ink-soft">URL</label>
          <input
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                apply();
              }
            }}
            placeholder="https://exemplo.com.br"
            autoFocus
            aria-invalid={error ? true : undefined}
            className={cn(
              "mt-1 w-full rounded border bg-surface px-2 py-1.5 text-sm text-ink outline-none",
              error
                ? "border-danger focus:border-danger"
                : "border-border focus:border-primary",
            )}
          />
          {error && (
            <p className="mt-1 text-xs text-danger">{error}</p>
          )}

          <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-ink-soft">
            <input
              type="checkbox"
              checked={newTab}
              onChange={(e) => setNewTab(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-border accent-primary"
            />
            <ExternalLink size={12} />
            Abrir em nova aba
          </label>

          <div className="mt-3 flex items-center justify-between gap-2">
            {isActive ? (
              <button
                type="button"
                onClick={remove}
                className="rounded px-2 py-1 text-xs text-danger hover:bg-surface"
              >
                Remover link
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded border border-border bg-card px-3 py-1 text-xs text-ink-soft hover:bg-surface"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={apply}
                disabled={!url.trim()}
                className="rounded bg-primary px-3 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
