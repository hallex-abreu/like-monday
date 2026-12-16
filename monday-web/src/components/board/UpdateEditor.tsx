"use client";

import { useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import Placeholder from "@tiptap/extension-placeholder";
import { AtSign, Paperclip, X } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import type { Employee } from "@/lib/types";
import { UpdateToolbar } from "./UpdateToolbar";
import { updateExtensions } from "./UpdateContent";

interface UpdateEditorProps {
  members: Employee[];
  posting: boolean;
  pendingFileName: string | null;
  onPickFile: () => void;
  onRemovePending: () => void;
  onSubmit: (bodyJson: string) => Promise<void> | void;
}

// Editor de texto rico das Atualizações: barra de formatação + conteúdo +
// barra inferior (menção, anexo, GIF, publicar).
export function UpdateEditor({
  members,
  posting,
  pendingFileName,
  onPickFile,
  onRemovePending,
  onSubmit,
}: UpdateEditorProps) {
  const [showMentions, setShowMentions] = useState(false);
  // O useEditor não re-renderiza o React a cada tecla; rastreamos o "vazio".
  const [empty, setEmpty] = useState(true);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      ...updateExtensions,
      Placeholder.configure({ placeholder: "Escreva uma atualização…" }),
    ],
    editorProps: {
      attributes: {
        class: "doc-prose min-h-[120px] px-3 py-2 text-sm text-ink outline-none",
      },
    },
    onCreate: ({ editor }) => setEmpty(editor.isEmpty),
    onUpdate: ({ editor }) => setEmpty(editor.isEmpty),
  });

  const canSubmit = (!empty || !!pendingFileName) && !posting;

  function insertMention(name: string) {
    editor?.chain().focus().insertContent(`@${name} `).run();
    setShowMentions(false);
  }

  async function publish() {
    if (!editor || !canSubmit) return;
    const json = JSON.stringify(editor.getJSON());
    await onSubmit(empty ? "" : json);
    editor.commands.clearContent();
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <UpdateToolbar editor={editor} />
      <EditorContent editor={editor} />

      {pendingFileName && (
        <div className="mx-3 mb-1 flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5">
          <Paperclip size={13} className="shrink-0 text-ink-muted" />
          <span className="min-w-0 flex-1 truncate text-xs text-ink" title={pendingFileName}>
            {pendingFileName}
          </span>
          <button
            type="button"
            onClick={onRemovePending}
            className="shrink-0 text-ink-muted/60 hover:text-danger"
            aria-label="Remover anexo"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Barra inferior de ações */}
      <div className="flex items-center justify-between border-t border-border px-2 py-1.5">
        <div className="flex items-center gap-1">
          {/* Menção */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMentions((v) => !v)}
              className="rounded-md p-1.5 text-ink-soft hover:bg-surface hover:text-ink"
              title="Mencionar alguém"
            >
              <AtSign size={16} />
            </button>
            {showMentions && members.length > 0 && (
              <ul className="absolute bottom-full left-0 z-50 mb-2 max-h-60 w-56 overflow-auto rounded-lg border border-border bg-card shadow-lg">
                {members.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => insertMention(m.name)}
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

          {/* Anexo */}
          <button
            type="button"
            onClick={onPickFile}
            className="rounded-md p-1.5 text-ink-soft hover:bg-surface hover:text-ink"
            title="Anexar arquivo"
          >
            <Paperclip size={16} />
          </button>
        </div>

        <Button type="button" size="sm" disabled={!canSubmit} onClick={publish}>
          {posting ? "Publicando…" : "Publicar"}
        </Button>
      </div>
    </div>
  );
}
