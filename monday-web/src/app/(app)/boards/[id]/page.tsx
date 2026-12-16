"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Zap, Share2, Download } from "lucide-react";
import { useBoardStore } from "@/stores/boardStore";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useMembersStore } from "@/stores/membersStore";
import { useBoardViewStore } from "@/stores/boardViewStore";
import { buildBoardCsv, downloadCsv } from "@/lib/exportBoardCsv";
import { BoardTable } from "@/components/board/BoardTable";
import { KanbanView } from "@/components/board/KanbanView";
import { CalendarView } from "@/components/board/CalendarView";
import { TimelineView } from "@/components/board/TimelineView";
import { FormView } from "@/components/board/FormView";
import { CardsView } from "@/components/board/CardsView";
import { FilesView } from "@/components/board/FilesView";
import { ChartView } from "@/components/board/ChartView";
import { WorkloadView } from "@/components/board/WorkloadView";
import { ViewTabs } from "@/components/board/ViewTabs";
import { ItemPanel } from "@/components/board/ItemPanel";
import { AutomationsModal } from "@/components/board/AutomationsModal";
import { ShareFormModal } from "@/components/board/ShareFormModal";
import { BoardActionsMenu } from "@/components/board/BoardActionsMenu";
import { BoardMembersButton } from "@/components/board/BoardMembersButton";
import { BoardToolbar } from "@/components/board/BoardToolbar";
import { Button } from "@/components/ui/Button";
import { BoardPageSkeleton } from "./BoardPageSkeleton";

function BoardPageInner() {
  const params = useParams<{ id: string }>();
  const boardId = Number(params.id);
  const searchParams = useSearchParams();
  // `?view=` abre o board direto numa view (por tipo, ex. "form", ou por id).
  const requestedView = searchParams.get("view");
  // `?item=` abre o painel do item (vindo da busca global / notificações).
  const requestedItem = searchParams.get("item");
  const { board, loading, load, openItem } = useBoardStore();
  const fetchStatusOptions = useStatusOptionsStore((s) => s.fetch);
  const getStatusOptions = useStatusOptionsStore((s) => s.getOptions);
  const members = useMembersStore((s) => s.members);
  const resetBoardView = useBoardViewStore((s) => s.reset);
  const [activeViewId, setActiveViewId] = useState<number | null>(null);
  const [autoModal, setAutoModal] = useState(false);
  const [shareModal, setShareModal] = useState(false);

  useEffect(() => {
    if (!Number.isNaN(boardId)) load(boardId);
    // Sem cleanup: `load` já substitui o board. Limpar antes causaria
    // `board=null` momentâneo que o fallback `!board` mostraria "Não tem boards"
    // mesmo para boards válidos durante a troca.
  }, [boardId, load]);

  // Busca/filtros não devem vazar de um quadro para outro (a barra agora
  // existe em todas as views, não só na Tabela).
  useEffect(() => {
    resetBoardView();
  }, [boardId, resetBoardView]);

  // Abre o painel do item pedido em `?item=` assim que o board certo carregar.
  // Depende só do id carregado (não do objeto board) para não reabrir o painel
  // a cada atualização de célula. (Ação de store externa em efeito — OK no lint.)
  const loadedBoardId = board?.id;
  useEffect(() => {
    if (!requestedItem) return;
    if (loadedBoardId !== boardId) return;
    const itemId = Number(requestedItem);
    if (!Number.isNaN(itemId)) openItem(itemId);
  }, [requestedItem, loadedBoardId, boardId, openItem]);

  // Carrega opções para colunas baseadas em opções (status, priority, dropdown).
  useEffect(() => {
    if (!board) return;
    for (const col of board.columns) {
      if (col.type === "status" || col.type === "priority" || col.type === "dropdown") {
        fetchStatusOptions(board.id, col.id);
      }
    }
  }, [board?.id, board?.columns, fetchStatusOptions]);

  if (loading && !board) {
    return <BoardPageSkeleton />;
  }
  if (!board) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-sm text-ink-soft">Não tem boards</p>
      </div>
    );
  }

  // View ativa válida (default = `?view=` da URL, senão a primeira;
  // reajusta sozinha se a selecionada sumir).
  const resolvedViewId =
    board.views.find((v) => v.id === activeViewId)?.id ??
    board.views.find(
      (v) => requestedView != null &&
        (v.type === requestedView || String(v.id) === requestedView),
    )?.id ??
    [...board.views].sort((a, b) => a.position - b.position)[0]?.id ??
    null;
  const activeView = board.views.find((v) => v.id === resolvedViewId) ?? null;

  function handleExport() {
    if (!board) return;
    const statusOptionsByColumn: Record<number, ReturnType<typeof getStatusOptions>> = {};
    for (const col of board.columns) {
      if (col.type === "status" || col.type === "priority" || col.type === "dropdown") {
        statusOptionsByColumn[col.id] = getStatusOptions(col.id);
      }
    }
    const csv = buildBoardCsv(board, { members, statusOptionsByColumn });
    downloadCsv(`${board.name}.csv`, csv);
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold text-ink">{board.name}</h1>
          <BoardActionsMenu boardId={board.id} boardName={board.name} />
        </div>
        <div className="flex items-center gap-2">
          {activeView?.type === "form" && (
            <Button variant="secondary" size="sm" onClick={() => setShareModal(true)}>
              <Share2 size={15} /> Compartilhar
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download size={15} /> Exportar
          </Button>
          <BoardMembersButton />
          <Button variant="secondary" size="sm" onClick={() => setAutoModal(true)}>
            <Zap size={15} /> Automações
          </Button>
        </div>
      </div>

      {/* Seletor de view (dinâmico, estilo monday) */}
      <ViewTabs
        views={board.views}
        activeId={resolvedViewId}
        onSelect={setActiveViewId}
      />

      {/* Barra de busca/filtros também fora da Tabela (a Tabela renderiza a
          sua própria versão completa, com ordenar/ocultar/agrupar). */}
      {activeView != null &&
        ["kanban", "cards", "calendar", "timeline", "chart", "workload"].includes(
          activeView.type,
        ) && <BoardToolbar board={board} tableControls={false} />}

      {activeView?.type === "table" && <BoardTable board={board} />}
      {activeView?.type === "kanban" && <KanbanView board={board} />}
      {activeView?.type === "cards" && <CardsView board={board} />}
      {activeView?.type === "calendar" && <CalendarView board={board} />}
      {activeView?.type === "timeline" && <TimelineView board={board} />}
      {activeView?.type === "files" && <FilesView board={board} />}
      {activeView?.type === "chart" && <ChartView board={board} />}
      {activeView?.type === "workload" && <WorkloadView board={board} />}
      {activeView?.type === "form" && <FormView board={board} />}

      <ItemPanel />
      <AutomationsModal open={autoModal} onClose={() => setAutoModal(false)} />
      <ShareFormModal
        viewId={resolvedViewId}
        open={shareModal}
        onClose={() => setShareModal(false)}
      />
    </div>
  );
}

export default function BoardPage() {
  return (
    <Suspense fallback={<BoardPageSkeleton />}>
      <BoardPageInner />
    </Suspense>
  );
}
