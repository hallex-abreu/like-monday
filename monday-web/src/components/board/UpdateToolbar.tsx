"use client";

import type { Editor } from "@tiptap/react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Table as TableIcon,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Minus,
  Baseline,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { LinkPopover } from "./LinkPopover";

function Btn({
  icon: Icon,
  active,
  onClick,
  title,
}: {
  icon: LucideIcon;
  active?: boolean;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cn(
        "rounded p-1.5 text-ink-soft transition-colors hover:bg-surface hover:text-ink",
        active && "bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary",
      )}
    >
      <Icon size={15} />
    </button>
  );
}

const FONT_SIZES = ["12px", "14px", "16px", "18px", "24px", "32px"];

export function UpdateToolbar({ editor }: { editor: Editor | null }) {
  if (!editor) return null;

  const sep = <span className="mx-0.5 h-5 w-px bg-border" />;

  // Estilo de parágrafo atual (para o <select>).
  const blockValue = editor.isActive("heading", { level: 1 })
    ? "h1"
    : editor.isActive("heading", { level: 2 })
      ? "h2"
      : editor.isActive("heading", { level: 3 })
        ? "h3"
        : "p";

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-border px-2 py-1.5">
      {/* Estilo de parágrafo */}
      <select
        value={blockValue}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "p") editor.chain().focus().setParagraph().run();
          else
            editor
              .chain()
              .focus()
              .toggleHeading({ level: Number(v[1]) as 1 | 2 | 3 })
              .run();
        }}
        className="mr-0.5 rounded border border-border bg-card px-1.5 py-1 text-xs text-ink outline-none focus:border-primary"
        title="Estilo de texto"
      >
        <option value="p">Parágrafo</option>
        <option value="h1">Título 1</option>
        <option value="h2">Título 2</option>
        <option value="h3">Título 3</option>
      </select>

      {sep}

      <Btn icon={Bold} title="Negrito" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} />
      <Btn icon={Italic} title="Itálico" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} />
      <Btn icon={Underline} title="Sublinhado" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()} />
      <Btn icon={Strikethrough} title="Tachado" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()} />

      {sep}

      {/* Cor do texto */}
      <label
        className="relative flex cursor-pointer items-center rounded p-1.5 text-ink-soft hover:bg-surface hover:text-ink"
        title="Cor do texto"
      >
        <Baseline size={15} />
        <input
          type="color"
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
        />
      </label>

      {/* Tamanho da fonte */}
      <select
        defaultValue=""
        onChange={(e) => {
          const v = e.target.value;
          if (v) editor.chain().focus().setFontSize(v).run();
          else editor.chain().focus().unsetFontSize().run();
          e.target.value = "";
        }}
        className="rounded border border-border bg-card px-1.5 py-1 text-xs text-ink outline-none focus:border-primary"
        title="Tamanho da fonte"
      >
        <option value="">Tamanho</option>
        {FONT_SIZES.map((s) => (
          <option key={s} value={s}>
            {s.replace("px", "")}
          </option>
        ))}
      </select>

      {sep}

      <Btn icon={ListOrdered} title="Lista numerada" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
      <Btn icon={List} title="Lista com marcadores" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()} />
      <Btn
        icon={TableIcon}
        title="Inserir tabela"
        onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
      />

      {sep}

      <LinkPopover editor={editor} />

      {sep}

      <Btn icon={AlignLeft} title="Alinhar à esquerda" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()} />
      <Btn icon={AlignCenter} title="Centralizar" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()} />
      <Btn icon={AlignRight} title="Alinhar à direita" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()} />

      {sep}

      <Btn icon={Minus} title="Linha horizontal" onClick={() => editor.chain().focus().setHorizontalRule().run()} />
    </div>
  );
}
