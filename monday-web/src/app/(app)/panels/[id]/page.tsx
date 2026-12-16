"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Check, Loader2, Plus, BarChart3 } from "lucide-react";
import { usePanelsStore } from "@/stores/panelsStore";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { useStatusOptionsStore } from "@/stores/statusOptionsStore";
import { useMembersStore } from "@/stores/membersStore";
import { api } from "@/lib/api";
import { useCanEdit } from "@/lib/permissions";
import { Button } from "@/components/ui/Button";
import { PanelWidget } from "@/components/panels/PanelWidget";
import { WidgetModal } from "@/components/panels/WidgetModal";
import type { BoardFull, Widget } from "@/lib/types";

function SaveIndicator({ state }: { state: "idle" | "saving" | "saved" }) {
  if (state === "saving")
    return (
      <span className="flex items-center gap-1.5 text-xs text-ink-muted">
        <Loader2 size={13} className="animate-spin" /> Salvando…
      </span>
    );
  if (state === "saved")
    return (
      <span className="flex items-center gap-1.5 text-xs text-ink-muted">
        <Check size={13} /> Salvo
      </span>
    );
  return null;
}

export default function PanelPage() {
  const params = useParams<{ id: string }>();
  const panelId = Number(params.id);

  const { panel, loading, saving, load, reset, updateName, updateConfig } =
    usePanelsStore();
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const fetchStatusOptions = useStatusOptionsStore((s) => s.fetch);
  const fetchMembers = useMembersStore((s) => s.fetch);
  const members = useMembersStore((s) => s.members);
  const canEdit = useCanEdit();

  const [boards, setBoards] = useState<Record<number, BoardFull>>({});
  const inflight = useRef<Set<number>>(new Set());
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Widget | null>(null);

  const widgets = useMemo<Widget[]>(() => {
    if (!panel) return [];
    try {
      const parsed = JSON.parse(panel.config || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [panel]);

  // Carrega um board (com colunas) e as opções das suas colunas de status.
  const ensureBoard = useCallback(
    (boardId: number) => {
      if (!boardId || boards[boardId] || inflight.current.has(boardId)) return;
      inflight.current.add(boardId);
      api
        .get<BoardFull>(`/boards/${boardId}`)
        .then((b) => {
          setBoards((prev) => ({ ...prev, [boardId]: b }));
          for (const c of b.columns) {
            if (["status", "priority", "dropdown"].includes(c.type)) {
              fetchStatusOptions(b.id, c.id);
            }
          }
        })
        .catch(() => {})
        .finally(() => inflight.current.delete(boardId));
    },
    [boards, fetchStatusOptions],
  );

  useEffect(() => {
    if (!Number.isNaN(panelId)) load(panelId);
    return () => reset();
  }, [panelId, load, reset]);

  useEffect(() => {
    if (members.length === 0) fetchMembers();
  }, [members.length, fetchMembers]);

  // Garante todos os boards conectados pelos widgets.
  useEffect(() => {
    const ids = new Set(
      widgets.flatMap((w) => w.board_ids ?? (w.board_id ? [w.board_id] : [])),
    );
    for (const id of ids) ensureBoard(id);
  }, [widgets, ensureBoard]);

  if (loading && !panel) {
    return <p className="text-sm text-ink-soft">Carregando painel…</p>;
  }
  if (!panel) {
    return <p className="text-sm text-ink-soft">Painel não encontrado.</p>;
  }

  const workspaceBoards =
    workspaces.find((w) => w.id === panel.workspace_id)?.boards ?? [];

  function saveWidget(widget: Widget) {
    const exists = widgets.some((w) => w.id === widget.id);
    updateConfig(
      exists ? widgets.map((w) => (w.id === widget.id ? widget : w)) : [...widgets, widget],
    );
    setModalOpen(false);
    setEditing(null);
  }

  function removeWidget(id: string) {
    updateConfig(widgets.filter((w) => w.id !== id));
  }

  return (
    <div>
      <div className="mb-5 flex items-center justify-between gap-4">
        <input
          key={panel.id}
          defaultValue={panel.name}
          disabled={!canEdit}
          onBlur={(e) => {
            const t = e.target.value.trim();
            if (t && t !== panel.name) updateName(t);
            else e.target.value = panel.name;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="min-w-0 flex-1 bg-transparent text-xl font-semibold text-ink outline-none placeholder:text-ink-muted"
        />
        <div className="flex items-center gap-3">
          <SaveIndicator state={saving} />
          {canEdit && (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Plus size={15} /> Adicionar widget
            </Button>
          )}
        </div>
      </div>

      {widgets.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-border bg-card py-16 text-center">
          <BarChart3 size={28} className="text-ink-muted/50" />
          <p className="text-sm text-ink-soft">
            Este painel ainda não tem widgets.
          </p>
          {canEdit && (
            <Button size="sm" variant="secondary" onClick={() => setModalOpen(true)}>
              <Plus size={15} /> Adicionar seu primeiro widget
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {widgets.map((w) => {
            const ids = w.board_ids ?? (w.board_id ? [w.board_id] : []);
            const loaded = ids.map((id) => boards[id]).filter(Boolean);
            return (
              <PanelWidget
                key={w.id}
                widget={w}
                boards={loaded}
                canEdit={canEdit}
                onEdit={() => {
                  setEditing(w);
                  setModalOpen(true);
                }}
                onRemove={() => removeWidget(w.id)}
              />
            );
          })}
        </div>
      )}

      <WidgetModal
        open={modalOpen}
        initial={editing}
        boards={workspaceBoards}
        boardsCache={boards}
        ensureBoard={ensureBoard}
        onSave={saveWidget}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
      />
    </div>
  );
}
