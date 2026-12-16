// Sugestão de menção (@usuário) para o editor de documentos.
// Renderiza o dropdown com DOM puro (sem tippy) posicionado pelo clientRect
// do cursor; os usuários vêm do membersStore (lista de funcionários da conta).

import type { SuggestionOptions, SuggestionProps } from "@tiptap/suggestion";
import { useMembersStore } from "@/stores/membersStore";
import type { Employee } from "@/lib/types";

type MentionItem = { id: number; label: string };

function toItem(m: Employee): MentionItem {
  return { id: m.id, label: m.name };
}

class MentionList {
  element: HTMLDivElement;
  items: MentionItem[] = [];
  selected = 0;
  command: (item: MentionItem) => void = () => {};

  constructor() {
    this.element = document.createElement("div");
    this.element.className =
      "z-50 max-h-56 w-56 overflow-y-auto rounded-md border border-border bg-card py-1 shadow-lg";
    this.element.style.position = "absolute";
    document.body.appendChild(this.element);
  }

  update(props: SuggestionProps<MentionItem>) {
    this.items = props.items;
    this.selected = 0;
    this.command = props.command;
    this.render();
    this.position(props.clientRect?.() ?? null);
  }

  position(rect: DOMRect | null) {
    if (!rect) return;
    this.element.style.left = `${rect.left + window.scrollX}px`;
    this.element.style.top = `${rect.bottom + window.scrollY + 4}px`;
  }

  render() {
    this.element.innerHTML = "";
    if (this.items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "px-3 py-2 text-[13px] text-ink-muted";
      empty.textContent = "Nenhum usuário encontrado";
      this.element.appendChild(empty);
      return;
    }
    this.items.forEach((item, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-ink hover:bg-surface ${
        i === this.selected ? "bg-surface" : ""
      }`;
      const dot = document.createElement("span");
      dot.className =
        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-white";
      dot.textContent = item.label.charAt(0).toUpperCase();
      const name = document.createElement("span");
      name.className = "truncate";
      name.textContent = item.label;
      btn.append(dot, name);
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        this.command(item);
      });
      this.element.appendChild(btn);
    });
  }

  onKeyDown(event: KeyboardEvent): boolean {
    if (event.key === "ArrowDown") {
      this.selected = (this.selected + 1) % Math.max(this.items.length, 1);
      this.render();
      return true;
    }
    if (event.key === "ArrowUp") {
      this.selected =
        (this.selected - 1 + Math.max(this.items.length, 1)) %
        Math.max(this.items.length, 1);
      this.render();
      return true;
    }
    if (event.key === "Enter") {
      const item = this.items[this.selected];
      if (item) this.command(item);
      return true;
    }
    return false;
  }

  destroy() {
    this.element.remove();
  }
}

export const mentionSuggestion: Omit<SuggestionOptions<MentionItem>, "editor"> = {
  char: "@",
  items: async ({ query }) => {
    const store = useMembersStore.getState();
    if (store.members.length === 0 && !store.loading) {
      try {
        await store.fetch();
      } catch {
        /* sem membros — dropdown mostra vazio */
      }
    }
    const q = query.toLowerCase();
    return useMembersStore
      .getState()
      .members.filter((m) => m.name.toLowerCase().includes(q))
      .slice(0, 8)
      .map(toItem);
  },
  render: () => {
    let list: MentionList | null = null;
    return {
      onStart: (props) => {
        list = new MentionList();
        list.update(props);
      },
      onUpdate: (props) => {
        list?.update(props);
      },
      onKeyDown: ({ event }) => {
        if (event.key === "Escape") {
          list?.destroy();
          list = null;
          return true;
        }
        return list?.onKeyDown(event) ?? false;
      },
      onExit: () => {
        list?.destroy();
        list = null;
      },
    };
  },
};
