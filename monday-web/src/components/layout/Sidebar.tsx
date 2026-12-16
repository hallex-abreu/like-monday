"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  LayoutGrid,
  BarChart3,
  Users,
  Clipboard,
  FileText,
  ClipboardList,
  Plus,
  Check,
  X,
  Shield,
  Sparkles,
  Target,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { CellPopover } from "@/components/board/cells/CellPopover";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher";
import { SidebarBoardActions } from "@/components/layout/SidebarBoardActions";
import { AiBoardModal } from "@/components/workspaces/AiBoardModal";
import { cn } from "@/lib/cn";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import { useCanManage, useIsOwner } from "@/lib/permissions";
import { api } from "@/lib/api";

const nav: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Início", icon: Home },
  { href: "/workspaces", label: "Áreas de trabalho", icon: LayoutGrid },
  { href: "/dashboards", label: "Dashboards", icon: BarChart3 },
  { href: "/okrs", label: "OKRs", icon: Target },
  { href: "/team", label: "Equipe", icon: Users },
];

// Edição inline reutilizável para nome de workspace/board.
function InlineName({
  value,
  onSave,
  onCancel,
}: {
  value: string;
  onSave: (v: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  function commit() {
    const t = text.trim();
    if (t) onSave(t);
    else onCancel();
  }
  return (
    <div className="flex flex-1 items-center gap-1">
      <input
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") onCancel();
        }}
        onClick={(e) => e.preventDefault()}
        className="min-w-0 flex-1 rounded border border-primary bg-card px-1 py-0.5 text-[13px] text-ink outline-none"
      />
      <button onClick={commit} className="shrink-0 rounded p-0.5 text-ink-muted hover:text-primary">
        <Check size={13} />
      </button>
      <button onClick={onCancel} className="shrink-0 rounded p-0.5 text-ink-muted hover:text-danger">
        <X size={13} />
      </button>
    </div>
  );
}

// Botão "+" do workspace: abre um menu para escolher o que criar
// (board, documento, painel ou formulário), como no monday.
function AddMenu({
  onBoard,
  onAiBoard,
  onDoc,
  onPanel,
  onForm,
}: {
  onBoard: () => void;
  onAiBoard: () => void;
  onDoc: () => void;
  onPanel: () => void;
  onForm: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const itemClass =
    "flex w-full items-center gap-2 px-3 py-2 text-[13px] text-ink-soft transition-colors hover:bg-surface hover:text-ink";

  return (
    <>
      <button
        ref={ref}
        onClick={() => setOpen((v) => !v)}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-white transition-colors hover:bg-primary-hover"
        title="Adicionar"
        aria-label="Adicionar board, documento, painel ou formulário"
      >
        <Plus size={15} />
      </button>
      <CellPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={ref}
        className="z-50 w-48 overflow-hidden rounded-lg border border-border bg-card py-1 shadow-lg"
      >
        <button
          className={itemClass}
          onClick={() => {
            setOpen(false);
            onBoard();
          }}
        >
          <Clipboard size={15} /> Novo board
        </button>
        <button
          className={itemClass}
          onClick={() => {
            setOpen(false);
            onAiBoard();
          }}
        >
          <Sparkles size={15} className="text-primary" /> Board com IA
        </button>
        <button
          className={itemClass}
          onClick={() => {
            setOpen(false);
            onDoc();
          }}
        >
          <FileText size={15} /> Novo documento
        </button>
        <button
          className={itemClass}
          onClick={() => {
            setOpen(false);
            onPanel();
          }}
        >
          <BarChart3 size={15} /> Novo painel
        </button>
        <div className="my-1 border-t border-border" />
        <button
          className={itemClass}
          onClick={() => {
            setOpen(false);
            onForm();
          }}
        >
          <ClipboardList size={15} /> Novo formulário
        </button>
      </CellPopover>
    </>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { workspaces, activeWorkspaceId, fetch, createBoard, createDoc, createPanel } =
    useWorkspaceStore();
  const canEdit = useCanManage();
  const isOwner = useIsOwner();

  const activeWs =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  const [addingBoardWsId, setAddingBoardWsId] = useState<number | null>(null);
  const [addingDocWsId, setAddingDocWsId] = useState<number | null>(null);
  const [addingPanelWsId, setAddingPanelWsId] = useState<number | null>(null);
  const [addingFormWsId, setAddingFormWsId] = useState<number | null>(null);
  const [aiBoardWsId, setAiBoardWsId] = useState<number | null>(null);

  useEffect(() => {
    // Re-fetch ao montar E ao trocar de rota — garante que o switcher
    // sempre vê boards atualizados (a Sidebar é persistente, então um
    // fetch só no mount ficaria obsoleto após o usuário criar boards
    // em outra aba/janela ou após o board ser excluído).
    fetch();
  }, [fetch, pathname]);

  async function handleCreateBoard(wsId: number, name: string) {
    setAddingBoardWsId(null);
    const board = await createBoard(wsId, name);
    if (board) router.push(`/boards/${board.id}`);
  }

  async function handleCreateDoc(wsId: number, title: string) {
    setAddingDocWsId(null);
    const doc = await createDoc(wsId, title);
    if (doc) router.push(`/docs/${doc.id}`);
  }

  async function handleCreatePanel(wsId: number, name: string) {
    setAddingPanelWsId(null);
    const panel = await createPanel(wsId, name);
    if (panel) router.push(`/panels/${panel.id}`);
  }

  // Cria um board já com a view "form" (formulário) habilitada.
  // Reaproveita o endpoint POST /boards/{id}/views do backend para criar
  // a view após o board existir. O usuário já cai no board com o formulário
  // pronto para ser compartilhado/configurado.
  async function handleCreateForm(wsId: number, name: string) {
    setAddingFormWsId(null);
    const board = await createBoard(wsId, name);
    if (!board) return;
    let created = false;
    try {
      await api.post(`/boards/${board.id}/views`, { type: "form" });
      created = true;
    } catch {
      // Se a view "form" falhar (ex.: board recém-criado ainda não está
      // totalmente disponível), segue só com a Tabela padrão. O usuário
      // pode adicionar o formulário manualmente pela aba de views.
    }
    // `?view=form` faz o board abrir direto na aba do formulário.
    router.push(created ? `/boards/${board.id}?view=form` : `/boards/${board.id}`);
  }

  return (
    <aside className="flex w-[240px] shrink-0 flex-col border-r border-border bg-card">
      <div className="flex h-[52px] items-center border-b border-border px-4">
        <Logo />
      </div>

      <nav className="flex flex-col gap-0.5 px-2 py-3">
        {nav.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex items-center gap-2.5 rounded-md px-3 py-2 text-[14px] font-medium transition-colors duration-150",
                active
                  ? "bg-primary-soft text-primary"
                  : "text-ink-soft hover:bg-surface hover:text-ink",
              )}
            >
              {active && (
                <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-primary" />
              )}
              <Icon size={16} strokeWidth={1.75} />
              {item.label}
            </Link>
          );
        })}

        {isOwner && (
          <Link
            href="/account"
            className={cn(
              "relative flex items-center gap-2.5 rounded-md px-3 py-2 text-[14px] font-medium transition-colors duration-150",
              pathname === "/account"
                ? "bg-primary-soft text-primary"
                : "text-ink-soft hover:bg-surface hover:text-ink",
            )}
          >
            {pathname === "/account" && (
              <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-primary" />
            )}
            <Shield size={16} strokeWidth={1.75} />
            Conta
          </Link>
        )}

        {isOwner && (
          <Link
            href="/integrations"
            className={cn(
              "relative flex items-center gap-2.5 rounded-md px-3 py-2 text-[14px] font-medium transition-colors duration-150",
              pathname === "/integrations"
                ? "bg-primary-soft text-primary"
                : "text-ink-soft hover:bg-surface hover:text-ink",
            )}
          >
            {pathname === "/integrations" && (
              <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-primary" />
            )}
            <Sparkles size={16} strokeWidth={1.75} />
            IA
          </Link>
        )}
      </nav>

      <div className="mx-3 border-t border-border" />

      {/* Seletor de workspace (fora da área de rolagem para o dropdown não cortar). */}
      {activeWs && (
        <div className="px-3 pt-3">
          <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Área de trabalho
          </span>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <WorkspaceSwitcher />
            </div>
            {canEdit && (
              <AddMenu
                onBoard={() => setAddingBoardWsId(activeWs.id)}
                onAiBoard={() => setAiBoardWsId(activeWs.id)}
                onDoc={() => setAddingDocWsId(activeWs.id)}
                onPanel={() => setAddingPanelWsId(activeWs.id)}
                onForm={() => setAddingFormWsId(activeWs.id)}
              />
            )}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto px-2 py-3">
        {activeWs && (
          <div className="mb-4">
            {addingBoardWsId === activeWs.id && (
              <div className="mb-1 px-3">
                <InlineName
                  value=""
                  onSave={(name) => handleCreateBoard(activeWs.id, name)}
                  onCancel={() => setAddingBoardWsId(null)}
                />
              </div>
            )}

            {addingDocWsId === activeWs.id && (
              <div className="mb-1 px-3">
                <InlineName
                  value=""
                  onSave={(title) => handleCreateDoc(activeWs.id, title)}
                  onCancel={() => setAddingDocWsId(null)}
                />
              </div>
            )}

            {addingPanelWsId === activeWs.id && (
              <div className="mb-1 px-3">
                <InlineName
                  value=""
                  onSave={(name) => handleCreatePanel(activeWs.id, name)}
                  onCancel={() => setAddingPanelWsId(null)}
                />
              </div>
            )}

            {addingFormWsId === activeWs.id && (
              <div className="mb-1 px-3">
                <InlineName
                  value=""
                  onSave={(name) => handleCreateForm(activeWs.id, name)}
                  onCancel={() => setAddingFormWsId(null)}
                />
              </div>
            )}

            {(activeWs.boards ?? []).map((b) => {
              const href = `/boards/${b.id}`;
              const active = pathname === href;
              return (
                <div
                  key={b.id}
                  className={cn(
                    "group/board relative flex items-center gap-2 rounded-md px-3 py-1.5 text-[13.5px] transition-colors duration-150",
                    active
                      ? "bg-primary-soft font-medium text-primary"
                      : "text-ink-soft hover:bg-surface hover:text-ink",
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r bg-primary" />
                  )}
                  <Link href={href} className="flex min-w-0 flex-1 items-center gap-2">
                    <Clipboard
                      size={14}
                      className={cn("shrink-0", !active && "text-ink-muted")}
                    />
                    <span className="truncate">{b.name}</span>
                  </Link>
                  <SidebarBoardActions boardId={b.id} boardName={b.name} />
                </div>
              );
            })}

            {(activeWs.docs ?? []).map((d) => {
              const href = `/docs/${d.id}`;
              const active = pathname === href;
              return (
                <Link
                  key={`doc-${d.id}`}
                  href={href}
                  className={cn(
                    "relative flex items-center gap-2 rounded-md px-3 py-1.5 text-[13.5px] transition-colors duration-150",
                    active
                      ? "bg-primary-soft font-medium text-primary"
                      : "text-ink-soft hover:bg-surface hover:text-ink",
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r bg-primary" />
                  )}
                  <FileText
                    size={14}
                    className={cn("shrink-0", !active && "text-ink-muted")}
                  />
                  <span className="truncate">{d.title}</span>
                </Link>
              );
            })}

            {(activeWs.panels ?? []).map((p) => {
              const href = `/panels/${p.id}`;
              const active = pathname === href;
              return (
                <Link
                  key={`panel-${p.id}`}
                  href={href}
                  className={cn(
                    "relative flex items-center gap-2 rounded-md px-3 py-1.5 text-[13.5px] transition-colors duration-150",
                    active
                      ? "bg-primary-soft font-medium text-primary"
                      : "text-ink-soft hover:bg-surface hover:text-ink",
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r bg-primary" />
                  )}
                  <BarChart3
                    size={14}
                    className={cn("shrink-0", !active && "text-ink-muted")}
                  />
                  <span className="truncate">{p.name}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Criar board com IA (a partir do menu "+" do workspace) */}
      <AiBoardModal
        open={aiBoardWsId !== null}
        workspaceId={aiBoardWsId ?? 0}
        onClose={() => setAiBoardWsId(null)}
      />
    </aside>
  );
}
