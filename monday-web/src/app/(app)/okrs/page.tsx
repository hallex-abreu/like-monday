"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderPlus,
  Pencil,
  Plus,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select, type SelectOption } from "@/components/ui/Select";
import { useOkrsStore } from "@/stores/okrsStore";
import { useMembersStore } from "@/stores/membersStore";
import { useUIStore } from "@/stores/uiStore";
import { useCan, PERM_OKRS_EDIT } from "@/lib/permissions";
import type { Objective } from "@/lib/types";

function progressColor(p: number): string {
  if (p >= 70) return "#00c875";
  if (p >= 40) return "#fdab3d";
  return "#e2445c";
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${value}%`, backgroundColor: progressColor(value) }}
        />
      </div>
      <span className="w-9 shrink-0 text-right text-[12px] font-semibold tabular-nums text-ink">
        {value}%
      </span>
    </div>
  );
}

function ObjectiveCard({ objective }: { objective: Objective }) {
  const canEdit = useCan(PERM_OKRS_EDIT);
  const members = useMembersStore((s) => s.members);
  const { addKeyResult, updateKeyResult, removeKeyResult, removeObjective } =
    useOkrsStore();
  const toast = useUIStore((s) => s.toast);
  const [newKr, setNewKr] = useState("");
  const [addingKr, setAddingKr] = useState(false);

  const owner = members.find((m) => m.id === objective.owner_id);

  async function handleAddKr() {
    const title = newKr.trim();
    if (!title) return;
    try {
      await addKeyResult(objective.id, title);
      setNewKr("");
    } catch {
      toast("Não foi possível criar o key result.", "error");
    }
  }

  async function handleDelete() {
    if (!confirm(`Excluir o objetivo "${objective.name}"?`)) return;
    try {
      await removeObjective(objective.id);
      toast("Objetivo excluído.");
    } catch {
      toast("Não foi possível excluir o objetivo.", "error");
    }
  }

  return (
    <Card className="p-4">
      <div className="mb-1 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Target size={16} className="shrink-0 text-primary" />
          <h3 className="truncate text-sm font-semibold text-ink">
            {objective.name}
          </h3>
          {objective.quarter && <Badge tone="primary">{objective.quarter}</Badge>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {owner && (
            <span title={`Dono: ${owner.name}`}>
              <Avatar name={owner.name} src={owner.photo_url} size="sm" />
            </span>
          )}
          {canEdit && (
            <button
              onClick={handleDelete}
              className="rounded p-1 text-ink-muted transition-colors hover:bg-surface hover:text-danger"
              title="Excluir objetivo"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {objective.description && (
        <p className="mb-2 text-[13px] text-ink-soft">{objective.description}</p>
      )}

      <div className="mb-3">
        <ProgressBar value={objective.progress} />
      </div>

      <div className="flex flex-col gap-2">
        {objective.key_results.map((kr) => (
          <div key={kr.id} className="group flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
              {kr.title}
            </span>
            {canEdit ? (
              <>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={kr.progress}
                  onChange={(e) =>
                    updateKeyResult(objective.id, kr.id, {
                      progress: Number(e.target.value),
                    })
                  }
                  className="w-28 accent-primary"
                />
                <span className="w-9 shrink-0 text-right text-[12px] tabular-nums text-ink-soft">
                  {kr.progress}%
                </span>
                <button
                  onClick={() => removeKeyResult(objective.id, kr.id)}
                  className="rounded p-0.5 text-ink-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                  title="Excluir key result"
                >
                  <X size={13} />
                </button>
              </>
            ) : (
              <span className="w-9 shrink-0 text-right text-[12px] tabular-nums text-ink-soft">
                {kr.progress}%
              </span>
            )}
          </div>
        ))}

        {canEdit &&
          (addingKr ? (
            <div className="flex items-center gap-2">
              <Input
                autoFocus
                value={newKr}
                onChange={(e) => setNewKr(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddKr();
                  if (e.key === "Escape") {
                    setAddingKr(false);
                    setNewKr("");
                  }
                }}
                placeholder="Novo key result…"
                className="h-8 flex-1 text-[13px]"
              />
              <Button size="sm" onClick={handleAddKr} disabled={!newKr.trim()}>
                Adicionar
              </Button>
            </div>
          ) : (
            <button
              onClick={() => setAddingKr(true)}
              className="flex w-fit items-center gap-1 text-[12px] font-medium text-primary hover:underline"
            >
              <Plus size={13} /> Key result
            </button>
          ))}
      </div>
    </Card>
  );
}

function FolderSection({
  folderId,
  name,
  objectives,
  onNewObjective,
}: {
  folderId: number;
  name: string;
  objectives: Objective[];
  onNewObjective: (folderId: number) => void;
}) {
  const canEdit = useCan(PERM_OKRS_EDIT);
  const { renameFolder, removeFolder } = useOkrsStore();
  const toast = useUIStore((s) => s.toast);
  const [open, setOpen] = useState(true);
  const isReal = folderId !== 0;

  async function handleRename() {
    const next = prompt("Novo nome da pasta:", name)?.trim();
    if (!next || next === name) return;
    try {
      await renameFolder(folderId, next);
    } catch {
      toast("Não foi possível renomear a pasta.", "error");
    }
  }

  async function handleDelete() {
    if (
      !confirm(
        `Excluir a pasta "${name}"? Os objetivos dela vão para "Sem pasta".`,
      )
    )
      return;
    try {
      await removeFolder(folderId);
      toast("Pasta excluída.");
    } catch {
      toast("Não foi possível excluir a pasta.", "error");
    }
  }

  return (
    <section className="mb-5">
      <div className="group mb-2 flex items-center gap-1.5">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-sm font-semibold text-ink transition-colors hover:bg-surface"
        >
          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          <Folder size={15} className="text-primary" />
          {name}
          <span className="text-[12px] font-normal text-ink-muted">
            {objectives.length}{" "}
            {objectives.length === 1 ? "objetivo" : "objetivos"}
          </span>
        </button>
        {canEdit && (
          <span className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              onClick={() => onNewObjective(folderId)}
              className="rounded p-1 text-ink-muted hover:bg-surface hover:text-primary"
              title="Novo objetivo nesta pasta"
            >
              <Plus size={14} />
            </button>
            {isReal && (
              <>
                <button
                  onClick={handleRename}
                  className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink"
                  title="Renomear pasta"
                >
                  <Pencil size={13} />
                </button>
                <button
                  onClick={handleDelete}
                  className="rounded p-1 text-ink-muted hover:bg-surface hover:text-danger"
                  title="Excluir pasta"
                >
                  <Trash2 size={13} />
                </button>
              </>
            )}
          </span>
        )}
      </div>

      {open &&
        (objectives.length === 0 ? (
          <p className="ml-6 text-[13px] text-ink-muted">
            Nenhum objetivo nesta pasta.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {objectives.map((o) => (
              <ObjectiveCard key={o.id} objective={o} />
            ))}
          </div>
        ))}
    </section>
  );
}

function NewObjectiveModal({
  open,
  initialFolderId,
  onClose,
}: {
  open: boolean;
  initialFolderId: number;
  onClose: () => void;
}) {
  const folders = useOkrsStore((s) => s.folders);
  const createObjective = useOkrsStore((s) => s.createObjective);
  const members = useMembersStore((s) => s.members);
  const toast = useUIStore((s) => s.toast);

  // O modal é montado a cada abertura (render condicional na página), então o
  // estado inicial já nasce com a pasta pré-selecionada.
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [folderId, setFolderId] = useState(initialFolderId);
  const [ownerId, setOwnerId] = useState(0);
  const [quarter, setQuarter] = useState("");
  const [saving, setSaving] = useState(false);

  const folderOptions: SelectOption<number>[] = [
    { value: 0, label: "Sem pasta" },
    ...folders.map((f) => ({ value: f.id, label: f.name })),
  ];
  const ownerOptions: SelectOption<number>[] = [
    { value: 0, label: "Sem dono" },
    ...members.map((m) => ({ value: m.id, label: m.name })),
  ];

  async function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await createObjective({
        folder_id: folderId,
        name: trimmed,
        description: description.trim(),
        owner_id: ownerId,
        quarter: quarter.trim(),
      });
      setName("");
      setDescription("");
      setQuarter("");
      setOwnerId(0);
      onClose();
    } catch {
      toast("Não foi possível criar o objetivo.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Novo Objetivo">
      <div className="flex flex-col gap-4">
        <Field label="Nome" htmlFor="okr-name">
          <Input
            id="okr-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Aumentar a receita recorrente"
          />
        </Field>
        <Field label="Descrição" htmlFor="okr-desc">
          <textarea
            id="okr-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-primary"
            placeholder="Contexto do objetivo (opcional)"
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Pasta (área)">
            <Select value={folderId} options={folderOptions} onChange={setFolderId} />
          </Field>
          <Field label="Dono">
            <Select value={ownerId} options={ownerOptions} onChange={setOwnerId} />
          </Field>
          <Field label="Período" htmlFor="okr-quarter">
            <Input
              id="okr-quarter"
              value={quarter}
              onChange={(e) => setQuarter(e.target.value)}
              placeholder="Ex.: Q3 2026"
              maxLength={32}
            />
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving || !name.trim()}>
            {saving ? "Criando…" : "Criar objetivo"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default function OkrsPage() {
  const { folders, objectives, loaded, fetch, createFolder } = useOkrsStore();
  const fetchMembers = useMembersStore((s) => s.fetch);
  const canEdit = useCan(PERM_OKRS_EDIT);
  const toast = useUIStore((s) => s.toast);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalFolderId, setModalFolderId] = useState(0);

  useEffect(() => {
    fetch().catch(() => toast("Não foi possível carregar os OKRs.", "error"));
    fetchMembers();
  }, [fetch, fetchMembers, toast]);

  const byFolder = useMemo(() => {
    const map = new Map<number, Objective[]>();
    for (const o of objectives) {
      if (!map.has(o.folder_id)) map.set(o.folder_id, []);
      map.get(o.folder_id)!.push(o);
    }
    return map;
  }, [objectives]);

  function openModal(folderId: number) {
    setModalFolderId(folderId);
    setModalOpen(true);
  }

  async function handleNewFolder() {
    const name = prompt("Nome da pasta (área):")?.trim();
    if (!name) return;
    try {
      await createFolder(name);
    } catch {
      toast("Não foi possível criar a pasta.", "error");
    }
  }

  const unfiled = byFolder.get(0) ?? [];
  const empty = loaded && folders.length === 0 && objectives.length === 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft">
            <Target size={18} className="text-primary" />
          </span>
          <h1 className="text-xl font-semibold text-ink">OKRs</h1>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={handleNewFolder}>
              <FolderPlus size={15} /> Nova pasta
            </Button>
            <Button onClick={() => openModal(0)}>
              <Plus size={15} /> Novo Objetivo
            </Button>
          </div>
        )}
      </div>

      {!loaded ? (
        <div className="py-16 text-center text-sm text-ink-soft">Carregando…</div>
      ) : empty ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-soft">
            <Target size={28} className="text-primary" />
          </span>
          <p className="text-sm font-medium text-ink">Nenhum objetivo cadastrado</p>
          <p className="text-[13px] text-ink-soft">
            Crie pastas por área e adicione seus OKRs para começar.
          </p>
          {canEdit && (
            <Button className="mt-1" onClick={() => openModal(0)}>
              <Plus size={15} /> Novo Objetivo
            </Button>
          )}
        </div>
      ) : (
        <>
          {folders.map((f) => (
            <FolderSection
              key={f.id}
              folderId={f.id}
              name={f.name}
              objectives={byFolder.get(f.id) ?? []}
              onNewObjective={openModal}
            />
          ))}
          {unfiled.length > 0 && (
            <FolderSection
              folderId={0}
              name="Sem pasta"
              objectives={unfiled}
              onNewObjective={openModal}
            />
          )}
        </>
      )}

      {modalOpen && (
        <NewObjectiveModal
          open
          initialFolderId={modalFolderId}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
