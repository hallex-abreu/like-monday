"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle, Color, FontSize } from "@tiptap/extension-text-style";
import { TextAlign } from "@tiptap/extension-text-align";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableCell } from "@tiptap/extension-table-cell";
import { Underline } from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import type { JSONContent } from "@tiptap/react";

// Mesmas extensões do editor de atualização, para renderizar o conteúdo salvo.
export const updateExtensions = [
  StarterKit.configure({ link: false }),
  TextStyle,
  Color,
  FontSize,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  Underline,
  Link.configure({
    openOnClick: false,
    autolink: true,
    protocols: ["http", "https", "mailto", "tel"],
    HTMLAttributes: { rel: "noopener noreferrer", target: "_blank", class: "underline text-primary" },
  }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
];

// Converte o conteúdo persistido (JSON do TipTap) — compatível com texto legado.
export function parseUpdateBody(body: string): JSONContent | string {
  if (!body) return "";
  try {
    return JSON.parse(body) as JSONContent;
  } catch {
    // Conteúdo antigo salvo como texto puro.
    return body;
  }
}

// Renderiza um update em modo leitura (read-only), preservando a formatação.
export function UpdateContent({ body }: { body: string }) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: updateExtensions,
    content: parseUpdateBody(body),
    editorProps: {
      attributes: { class: "doc-prose text-sm text-ink outline-none" },
    },
  });

  return <EditorContent editor={editor} />;
}
