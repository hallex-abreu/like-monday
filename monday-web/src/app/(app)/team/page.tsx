"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Search, Trash2, UserPlus, X } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select, type SelectOption } from "@/components/ui/Select";
import { AddEmployeeModal } from "@/components/team/AddEmployeeModal";
import { useMembersStore } from "@/stores/membersStore";
import { useTeamsStore } from "@/stores/teamsStore";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { ApiError } from "@/lib/api";
import { useCan, PERM_TEAMS_MANAGE, PERM_USERS_INVITE } from "@/lib/permissions";
import { cn } from "@/lib/cn";
import type { Employee, Role, Team } from "@/lib/types";

const roleLabels: Record<string, string> = {
  owner: "Dono",
  admin: "Admin",
  member: "Membro",
  viewer: "Visualizador",
  guest: "Convidado",
};

// Papéis atribuíveis (owner não é atribuível — só via transferência de propriedade).
const roleOptions: SelectOption<Role>[] = [
  { value: "admin", label: "Admin" },
  { value: "member", label: "Membro" },
  { value: "viewer", label: "Visualizador" },
  { value: "guest", label: "Convidado" },
];

const roleFilterOptions: SelectOption<string>[] = [
  { value: "all", label: "Todos os papéis" },
  { value: "owner", label: "Dono" },
  ...roleOptions.map((o) => ({ value: o.value as string, label: o.label })),
];

const statusFilterOptions: SelectOption<string>[] = [
  { value: "all", label: "Todos os status" },
  { value: "active", label: "Ativo" },
  { value: "pending", label: "Pendente" },
];

function formatDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// ---------------- Aba Usuários ----------------

function UsersTab({ onInvite }: { onInvite: () => void }) {
  const { members, loading, remove, updateRole } = useMembersStore();
  const teams = useTeamsStore((s) => s.teams);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canInvite = useCan(PERM_USERS_INVITE);
  const currentUserId = useAuthStore((s) => s.user?.id);
  const toast = useUIStore((s) => s.toast);

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const teamsByUser = useMemo(() => {
    const map = new Map<number, Team[]>();
    for (const t of teams) {
      for (const uid of t.member_ids) {
        if (!map.has(uid)) map.set(uid, []);
        map.get(uid)!.push(t);
      }
    }
    return map;
  }, [teams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (q && !`${m.name} ${m.email}`.toLowerCase().includes(q)) return false;
      if (roleFilter !== "all" && m.role !== roleFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      return true;
    });
  }, [members, query, roleFilter, statusFilter]);

  async function handleRemove(m: Employee) {
    if (!confirm(`Remover ${m.name} da conta?`)) return;
    try {
      await remove(m.id);
      toast(`${m.name} foi removido.`);
    } catch {
      toast("Não foi possível remover.", "error");
    }
  }

  async function handleChangeRole(m: Employee, role: Role) {
    try {
      await updateRole(m.id, role);
      toast(`Papel de ${m.name} atualizado.`);
    } catch (e) {
      toast(
        e instanceof ApiError && e.status === 403
          ? "Sem permissão para alterar este papel."
          : "Não foi possível alterar o papel.",
        "error",
      );
    }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex h-9 w-64 items-center gap-2 rounded-md border border-border bg-card px-2.5 focus-within:border-primary">
          <Search size={15} className="shrink-0 text-ink-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pesquisar nome ou e-mail…"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-muted"
          />
          {query && (
            <button onClick={() => setQuery("")} className="text-ink-muted hover:text-ink">
              <X size={14} />
            </button>
          )}
        </div>
        <Select
          value={roleFilter}
          options={roleFilterOptions}
          onChange={setRoleFilter}
          className="w-44"
        />
        <Select
          value={statusFilter}
          options={statusFilterOptions}
          onChange={setStatusFilter}
          className="w-40"
        />
        <span className="ml-auto text-[12px] text-ink-muted">
          Mostrando {filtered.length} de {members.length}
        </span>
      </div>

      <Card className="overflow-x-auto p-0">
        {loading ? (
          <div className="p-8 text-center text-sm text-ink-soft">Carregando…</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-soft">
            Nenhum usuário encontrado.
          </div>
        ) : (
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                <th className="px-4 py-2.5">Nome</th>
                <th className="px-4 py-2.5">Papel</th>
                <th className="px-4 py-2.5">Equipes</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Entrada</th>
                <th className="px-4 py-2.5">Convidado por</th>
                <th className="px-4 py-2.5 text-right" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((m) => {
                const roleEditable =
                  isAdmin && m.role !== "owner" && m.id !== currentUserId;
                const userTeams = teamsByUser.get(m.id) ?? [];
                return (
                  <tr
                    key={m.id}
                    className="border-b border-border text-[13px] last:border-b-0"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={m.name} src={m.photo_url} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{m.name}</p>
                          <p className="truncate text-[11px] text-ink-muted">
                            {m.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {roleEditable ? (
                        <div className="w-36">
                          <Select
                            value={m.role}
                            options={roleOptions}
                            onChange={(role) => {
                              if (role !== m.role) handleChangeRole(m, role);
                            }}
                          />
                        </div>
                      ) : (
                        <Badge tone={m.role === "owner" ? "primary" : "neutral"}>
                          {roleLabels[m.role] ?? m.role}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {userTeams.length === 0 ? (
                        <span className="text-ink-muted">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {userTeams.map((t) => (
                            <Badge key={t.id} tone="primary">
                              {t.name}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={m.status === "active" ? "success" : "warning"}>
                        {m.status === "active" ? "Ativo" : "Pendente"}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-ink-soft">
                      {formatDate(m.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-ink-soft">
                      {m.invited_by || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {isAdmin && m.role !== "owner" && (
                        <Button size="sm" variant="ghost" onClick={() => handleRemove(m)}>
                          Remover
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {canInvite && (
        <div className="mt-3">
          <Button variant="secondary" size="sm" onClick={onInvite}>
            <UserPlus size={14} /> Convidar usuário
          </Button>
        </div>
      )}
    </>
  );
}

// ---------------- Aba Equipes ----------------

function TeamCard({ team }: { team: Team }) {
  const members = useMembersStore((s) => s.members);
  const { rename, remove, addMember, removeMember } = useTeamsStore();
  const isAdmin = useCan(PERM_TEAMS_MANAGE);
  const toast = useUIStore((s) => s.toast);
  const [adding, setAdding] = useState(false);

  const teamMembers = members.filter((m) => team.member_ids.includes(m.id));
  const available = members.filter((m) => !team.member_ids.includes(m.id));

  async function handleRename() {
    const name = prompt("Novo nome da equipe:", team.name)?.trim();
    if (!name || name === team.name) return;
    try {
      await rename(team.id, name);
    } catch {
      toast("Não foi possível renomear a equipe.", "error");
    }
  }

  async function handleDelete() {
    if (!confirm(`Excluir a equipe "${team.name}"?`)) return;
    try {
      await remove(team.id);
      toast(`Equipe "${team.name}" excluída.`);
    } catch {
      toast("Não foi possível excluir a equipe.", "error");
    }
  }

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          className={cn(
            "truncate text-sm font-semibold text-ink",
            isAdmin && "hover:underline",
          )}
          onClick={isAdmin ? handleRename : undefined}
          title={isAdmin ? "Renomear equipe" : undefined}
        >
          {team.name}
        </button>
        {isAdmin && (
          <button
            onClick={handleDelete}
            className="shrink-0 rounded p-1 text-ink-muted transition-colors hover:bg-surface hover:text-danger"
            title="Excluir equipe"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>

      {teamMembers.length === 0 ? (
        <p className="mb-3 text-[13px] text-ink-muted">Nenhum membro ainda.</p>
      ) : (
        <div className="mb-3 flex flex-col gap-1.5">
          {teamMembers.map((m) => (
            <div key={m.id} className="group flex items-center gap-2">
              <Avatar name={m.name} src={m.photo_url} size="sm" />
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                {m.name}
              </span>
              {isAdmin && (
                <button
                  onClick={() => removeMember(team.id, m.id)}
                  className="rounded p-0.5 text-ink-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                  title="Remover da equipe"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {isAdmin &&
        (adding ? (
          <Select
            value={0}
            placeholder="Escolher usuário…"
            options={available.map((m) => ({ value: m.id, label: m.name }))}
            onChange={async (userId) => {
              setAdding(false);
              if (!userId) return;
              try {
                await addMember(team.id, userId);
              } catch {
                toast("Não foi possível adicionar o membro.", "error");
              }
            }}
          />
        ) : (
          <button
            onClick={() => setAdding(true)}
            disabled={available.length === 0}
            className="flex items-center gap-1 text-[12px] font-medium text-primary hover:underline disabled:opacity-50"
          >
            <Plus size={13} /> Adicionar membro
          </button>
        ))}
    </Card>
  );
}

function TeamsTab() {
  const { teams, loading, create } = useTeamsStore();
  const isAdmin = useCan(PERM_TEAMS_MANAGE);
  const toast = useUIStore((s) => s.toast);

  async function handleCreate() {
    const name = prompt("Nome da nova equipe:")?.trim();
    if (!name) return;
    try {
      await create(name);
    } catch {
      toast("Não foi possível criar a equipe.", "error");
    }
  }

  return (
    <>
      {isAdmin && (
        <div className="mb-3">
          <Button size="sm" onClick={handleCreate}>
            <Plus size={14} /> Nova equipe
          </Button>
        </div>
      )}
      {loading ? (
        <Card className="p-8 text-center text-sm text-ink-soft">Carregando…</Card>
      ) : teams.length === 0 ? (
        <Card className="p-8 text-center text-sm text-ink-soft">
          Nenhuma equipe criada ainda.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((t) => (
            <TeamCard key={t.id} team={t} />
          ))}
        </div>
      )}
    </>
  );
}

// ---------------- Página ----------------

function TeamPageInner() {
  const fetchMembers = useMembersStore((s) => s.fetch);
  const fetchTeams = useTeamsStore((s) => s.fetch);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const router = useRouter();
  const params = useSearchParams();
  const invite = params.get("invite") === "1";
  const [tab, setTab] = useState<"users" | "teams">("users");
  const [manualOpen, setManualOpen] = useState(false);
  const modalOpen = manualOpen || (invite && isAdmin);

  useEffect(() => {
    fetchMembers();
    fetchTeams();
  }, [fetchMembers, fetchTeams]);

  function closeModal() {
    setManualOpen(false);
    if (invite) router.replace("/team");
  }

  const tabClass = (active: boolean) =>
    cn(
      "border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
      active
        ? "border-primary text-primary"
        : "border-transparent text-ink-soft hover:text-ink",
    );

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Gestão de usuários</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {isAdmin
              ? "Usuários da conta, papéis e equipes."
              : "Membros e equipes da sua conta."}
          </p>
        </div>
        {isAdmin && (
          <Button onClick={() => setManualOpen(true)}>+ Cadastrar funcionário</Button>
        )}
      </div>

      <div className="mb-4 flex gap-5 border-b border-border">
        <button className={tabClass(tab === "users")} onClick={() => setTab("users")}>
          Usuários
        </button>
        <button className={tabClass(tab === "teams")} onClick={() => setTab("teams")}>
          Equipes
        </button>
      </div>

      {tab === "users" ? (
        <UsersTab onInvite={() => setManualOpen(true)} />
      ) : (
        <TeamsTab />
      )}

      <AddEmployeeModal open={modalOpen} onClose={closeModal} />
    </div>
  );
}

export default function TeamPage() {
  return (
    <Suspense fallback={null}>
      <TeamPageInner />
    </Suspense>
  );
}
