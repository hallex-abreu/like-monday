package usecases

import (
	"context"

	"friday/internal/entities"
)

// Controle de acesso baseado em role (RBAC) com matriz configurável.
//
// Defaults (alinhados ao Monday):
//   - owner / admin : tudo, sempre (não configurável).
//   - member        : cria/edita conteúdo (itens, grupos, colunas, docs,
//                     painéis, automações, comentários) e OKRs.
//   - viewer / guest: somente leitura.
//
// A conta pode sobrescrever os defaults de member/viewer/guest pela tela de
// permissões (tabela role_permissions); o catálogo abaixo define o que é
// configurável e o valor padrão de cada papel.

// Chaves de permissão realmente aplicadas pelo backend.
const (
	PermBoardsManage = "boards.manage" // criar/renomear/excluir workspaces, boards, docs e painéis
	PermContentEdit  = "content.edit"  // itens, grupos, colunas, status, automações, comentários, uploads
	PermUsersInvite  = "users.invite"  // cadastrar funcionários
	PermTeamsManage  = "teams.manage"  // criar/editar equipes e membros
	PermOkrsEdit     = "okrs.edit"     // criar/editar OKRs (pastas, objetivos, KRs)
)

// permissionCatalog descreve as permissões configuráveis (UI) e seus defaults.
var permissionCatalog = []struct {
	Def      entities.PermissionDef
	Defaults map[string]bool // role -> allowed (papéis configuráveis)
}{
	{
		Def:      entities.PermissionDef{Key: PermBoardsManage, Category: "Quadros", Label: "Criar e excluir quadros, docs e painéis"},
		Defaults: map[string]bool{entities.RoleMember: false, entities.RoleViewer: false, entities.RoleGuest: false},
	},
	{
		Def:      entities.PermissionDef{Key: PermContentEdit, Category: "Quadros", Label: "Criar e editar elementos, grupos e colunas"},
		Defaults: map[string]bool{entities.RoleMember: true, entities.RoleViewer: false, entities.RoleGuest: false},
	},
	{
		Def:      entities.PermissionDef{Key: PermUsersInvite, Category: "Gestão de usuários", Label: "Convidar usuários para a conta"},
		Defaults: map[string]bool{entities.RoleMember: false, entities.RoleViewer: false, entities.RoleGuest: false},
	},
	{
		Def:      entities.PermissionDef{Key: PermTeamsManage, Category: "Gestão de usuários", Label: "Criar e gerenciar equipes"},
		Defaults: map[string]bool{entities.RoleMember: false, entities.RoleViewer: false, entities.RoleGuest: false},
	},
	{
		Def:      entities.PermissionDef{Key: PermOkrsEdit, Category: "OKRs", Label: "Criar e editar OKRs"},
		Defaults: map[string]bool{entities.RoleMember: true, entities.RoleViewer: false, entities.RoleGuest: false},
	},
}

// configurableRoles são os papéis que a matriz pode alterar (owner/admin: tudo, sempre).
var configurableRoles = []string{entities.RoleMember, entities.RoleViewer, entities.RoleGuest}

func defaultAllowed(role, key string) bool {
	if role == entities.RoleOwner || role == entities.RoleAdmin {
		return true
	}
	for _, p := range permissionCatalog {
		if p.Def.Key == key {
			return p.Defaults[role]
		}
	}
	return false
}

// permissionResolver consulta os overrides da conta (implementado pelo
// PermissionUseCase). Nil = só defaults (ex.: testes).
type permissionResolver interface {
	Allowed(ctx context.Context, accountID int, role, key string) bool
}

var permResolver permissionResolver

// SetPermissionResolver injeta o resolver global (chamado uma vez no startup).
func SetPermissionResolver(r permissionResolver) { permResolver = r }

// allowed resolve uma permissão para o ator (owner/admin sempre podem).
func allowed(ctx context.Context, actor *entities.User, key string) bool {
	if actor == nil {
		return false
	}
	if actor.Role == entities.RoleOwner || actor.Role == entities.RoleAdmin {
		return true
	}
	if permResolver != nil {
		return permResolver.Allowed(ctx, actor.AccountID, actor.Role, key)
	}
	return defaultAllowed(actor.Role, key)
}

// canManageBoards autoriza criar/renomear/excluir workspaces, boards, docs e painéis.
func canManageBoards(ctx context.Context, actor *entities.User) bool {
	return allowed(ctx, actor, PermBoardsManage)
}

// canEditContent autoriza criar/editar conteúdo do board
// (itens, grupos, colunas, status options, automações e comentários).
func canEditContent(ctx context.Context, actor *entities.User) bool {
	return allowed(ctx, actor, PermContentEdit)
}
