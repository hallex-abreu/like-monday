import { useAuthStore } from "@/stores/authStore";
import type { Role } from "@/lib/types";

// Chaves de permissão (espelham o catálogo do backend em usecases/authz.go).
export const PERM_BOARDS_MANAGE = "boards.manage"; // criar/renomear/excluir quadros, docs, painéis
export const PERM_CONTENT_EDIT = "content.edit"; // elementos, grupos, colunas, automações
export const PERM_USERS_INVITE = "users.invite";
export const PERM_TEAMS_MANAGE = "teams.manage";
export const PERM_OKRS_EDIT = "okrs.edit";

// Defaults por papel enquanto a matriz da conta não carregou
// (mesmos valores do catálogo do backend).
const roleDefaults: Record<string, Partial<Record<Role, boolean>>> = {
  [PERM_BOARDS_MANAGE]: {},
  [PERM_CONTENT_EDIT]: { member: true },
  [PERM_USERS_INVITE]: {},
  [PERM_TEAMS_MANAGE]: {},
  [PERM_OKRS_EDIT]: { member: true },
};

// useCan resolve uma permissão do usuário atual: owner/admin sempre podem;
// os demais seguem a matriz da conta (GET /me/permissions) ou o default do papel.
export function useCan(key: string): boolean {
  return useAuthStore((s) => {
    const role = s.user?.role;
    if (!role) return false;
    if (role === "owner" || role === "admin") return true;
    if (s.permissions && key in s.permissions) return !!s.permissions[key];
    return roleDefaults[key]?.[role] ?? false;
  });
}

// Edição de conteúdo (itens, grupos, colunas, docs, painéis).
export function useCanEdit(): boolean {
  return useCan(PERM_CONTENT_EDIT);
}

// Estrutura: criar/renomear/excluir workspaces, quadros, docs e painéis.
export function useCanManage(): boolean {
  return useCan(PERM_BOARDS_MANAGE);
}

// Apenas o dono da conta vê páginas sensíveis (Central da Conta,
// transferência de propriedade, encerramento).
export function useIsOwner(): boolean {
  return useAuthStore((s) => s.user?.role === "owner");
}
