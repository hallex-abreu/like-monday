"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import type { BoardFull, Group, Item } from "@/lib/types";
import { GroupSection } from "./GroupSection";
import { AddColumnModal } from "./AddColumnModal";
import { SelectionBar } from "./SelectionBar";
import { BoardToolbar } from "./BoardToolbar";
import { useBoardStore } from "@/stores/boardStore";
import { useSelectionStore } from "@/stores/selectionStore";
import { useBoardViewStore } from "@/stores/boardViewStore";
import { useMembersStore } from "@/stores/membersStore";
import { useCanEdit } from "@/lib/permissions";
import { nextGroupColor, GROUP_COLORS } from "@/lib/groupColors";
import { cellTokens, cellSortKey, tokenLabel } from "@/lib/cellValue";
import { itemMatchesView } from "@/lib/boardViewFilter";

// Sobe na árvore até achar o ancestral que realmente rola verticalmente
// (no layout atual é o <main class="overflow-auto"> do app). Usado pela
// virtualização de linhas dos grupos.
function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    const scrollable =
      overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay";
    if (scrollable && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  return (document.scrollingElement as HTMLElement | null) ?? null;
}

export function BoardTable({ board }: { board: BoardFull }) {
  const { addGroup, addItem, reorderGroup } = useBoardStore();
  const scrollRootRef = useRef<HTMLDivElement>(null);
  // Getter estável do contêiner de scroll, repassado aos grupos para a
  // virtualização (react-virtual precisa do elemento que rola de verdade).
  const getScrollElement = useCallback(
    () => findScrollParent(scrollRootRef.current),
    [],
  );

  // Reordena um grupo soltando-o sobre o cabeçalho de outro (índice na lista visível).
  function handleReorderGroup(srcGroupId: number, targetIndex: number) {
    const groups = board.groups ?? [];
    const srcIdx = groups.findIndex((g) => g.id === srcGroupId);
    if (srcIdx === -1 || srcIdx === targetIndex) return;
    // newPosition é o índice na lista já sem o grupo arrastado.
    const newPos = srcIdx < targetIndex ? targetIndex - 1 : targetIndex;
    void reorderGroup(srcGroupId, newPos);
  }
  const clearSelection = useSelectionStore((s) => s.clear);
  const canEdit = useCanEdit();
  const view = useBoardViewStore();
  const members = useMembersStore((s) => s.members);
  const [columnModal, setColumnModal] = useState(false);
  // Id do grupo recém-criado: entra em edição de nome automaticamente.
  const [newGroupId, setNewGroupId] = useState<number | null>(null);

  // Limpa a seleção ao trocar de board / sair. O reset do estado de view
  // (busca/filtros) é feito pela página do board — a barra agora é
  // compartilhada com Kanban/Calendário/Timeline e deve sobreviver à troca
  // de abas de view.
  useEffect(() => {
    return () => {
      clearSelection();
    };
  }, [board.id, clearSelection]);

  async function handleAddGroup() {
    const used = (board.groups ?? []).map((g) => g.color);
    const group = await addGroup("Novo grupo", nextGroupColor(used));
    if (group) setNewGroupId(group.id);
  }

  function handleCreateItem() {
    const first = board.groups?.[0];
    if (first) addItem(first.id, "Novo elemento");
  }

  const columns = useMemo(() => board.columns ?? [], [board.columns]);
  const items = useMemo(() => board.items ?? [], [board.items]);

  // Colunas visíveis (respeita "Ocultar").
  const visibleColumns = useMemo(
    () => columns.filter((c) => !view.hiddenColumnIds.includes(c.id)),
    [columns, view.hiddenColumnIds],
  );

  // Aplica busca + filtros + ordenação aos itens de nível superior.
  const processedItems = useMemo(() => {
    const top = items.filter(
      (i) =>
        i.parent_id === 0 &&
        itemMatchesView(i, columns, view.search, view.filters),
    );

    if (view.sortColumn != null) {
      const col =
        view.sortColumn === "name"
          ? null
          : columns.find((c) => c.id === view.sortColumn);
      const dir = view.sortDir === "asc" ? 1 : -1;
      top.sort((a, b) => {
        const ka = col ? cellSortKey(a, col) : a.name.toLowerCase();
        const kb = col ? cellSortKey(b, col) : b.name.toLowerCase();
        if (ka < kb) return -dir;
        if (ka > kb) return dir;
        return 0;
      });
    }

    const topIds = new Set(top.map((i) => i.id));
    const subs = items.filter((i) => i.parent_id !== 0 && topIds.has(i.parent_id));
    return [...top, ...subs];
  }, [items, columns, view.search, view.filters, view.sortColumn, view.sortDir]);

  // Monta grupos sintéticos quando "Agrupar por" está ativo.
  const groupByCol =
    view.groupByColumnId != null
      ? columns.find((c) => c.id === view.groupByColumnId)
      : undefined;

  const syntheticGroups = useMemo(() => {
    if (!groupByCol) return null;
    const order: string[] = [];
    const map = new Map<string, Item[]>();
    for (const it of processedItems) {
      if (it.parent_id !== 0) continue;
      for (const token of cellTokens(it, groupByCol)) {
        if (!map.has(token)) {
          map.set(token, []);
          order.push(token);
        }
        map.get(token)!.push(it);
      }
    }
    return order.map((token, idx) => {
      const top = map.get(token)!;
      const topIds = new Set(top.map((i) => i.id));
      const subs = processedItems.filter(
        (i) => i.parent_id !== 0 && topIds.has(i.parent_id),
      );
      const title =
        groupByCol.type === "person" && token !== "__empty__"
          ? (members.find((m) => String(m.id) === token)?.name ?? tokenLabel(token))
          : tokenLabel(token);
      const group: Group = {
        id: -(idx + 1),
        title,
        color: GROUP_COLORS[idx % GROUP_COLORS.length],
        position: idx,
        // Grupos sintéticos não persistem colapso — sempre montam expandidos.
        collapsed: false,
      };
      return { group, items: [...top, ...subs] };
    });
  }, [groupByCol, processedItems, members]);

  return (
    <div ref={scrollRootRef}>
      <BoardToolbar
        board={board}
        onCreateItem={handleCreateItem}
        onCreateGroup={handleAddGroup}
      />

      {syntheticGroups ? (
        syntheticGroups.length === 0 ? (
          <div className="rounded-md border border-dashed border-border/80 bg-card py-12 text-center text-[13px] text-ink-muted">
            Nenhum elemento corresponde aos filtros.
          </div>
        ) : (
          syntheticGroups.map(({ group, items: gItems }) => (
            <GroupSection
              key={group.id}
              group={group}
              columns={visibleColumns}
              items={gItems}
              readOnly
              getScrollElement={getScrollElement}
            />
          ))
        )
      ) : (
        <>
          {(board.groups ?? []).map((group, idx) => (
            <GroupSection
              key={group.id}
              group={group}
              columns={visibleColumns}
              items={processedItems.filter((i) => i.group_id === group.id)}
              onAddColumn={() => setColumnModal(true)}
              autoEdit={group.id === newGroupId}
              index={idx}
              onReorder={handleReorderGroup}
              getScrollElement={getScrollElement}
            />
          ))}

          {(board.groups ?? []).length === 0 && (
            <div className="rounded-md border border-dashed border-border/80 bg-card py-12 text-center text-[13px] text-ink-muted">
              Nenhum grupo ainda. Clique em{" "}
              <strong className="font-medium text-ink-soft">Adicionar novo grupo</strong>{" "}
              para começar.
            </div>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={handleAddGroup}
              className="mt-2 flex items-center gap-2 rounded-md border border-border px-4 py-2.5 text-[14px] font-medium text-ink-soft transition-colors hover:border-primary hover:bg-surface hover:text-ink"
            >
              <Plus size={18} strokeWidth={1.75} /> Adicionar novo grupo
            </button>
          )}
        </>
      )}

      <AddColumnModal open={columnModal} onClose={() => setColumnModal(false)} />
      <SelectionBar />
    </div>
  );
}
