package usecases

import (
	"context"
	"testing"

	"friday/internal/entities"
)

func userWithRole(role string) *entities.User {
	return &entities.User{ID: 1, AccountID: 1, Role: role}
}

// TestCanManageBoards_AllRoles verifica a matriz RBAC padrão para operações
// estruturais (criar/renomear/excluir workspaces, boards). Sem resolver
// configurado, valem os defaults do catálogo.
func TestCanManageBoards_AllRoles(t *testing.T) {
	cases := []struct {
		role string
		want bool
		desc string
	}{
		{entities.RoleOwner, true, "owner pode gerenciar"},
		{entities.RoleAdmin, true, "admin pode gerenciar"},
		{entities.RoleMember, false, "member NÃO pode gerenciar"},
		{entities.RoleViewer, false, "viewer NÃO pode gerenciar"},
		{entities.RoleGuest, false, "guest NÃO pode gerenciar"},
		{"unknown", false, "role desconhecida negada"},
	}
	for _, c := range cases {
		t.Run(c.role+"_"+c.desc, func(t *testing.T) {
			got := canManageBoards(context.Background(), userWithRole(c.role))
			if got != c.want {
				t.Errorf("canManageBoards(%q) = %v, want %v", c.role, got, c.want)
			}
		})
	}
}

// TestCanEditContent_AllRoles verifica quem pode criar/editar conteúdo
// (itens, comentários, colunas, status options) pelos defaults.
func TestCanEditContent_AllRoles(t *testing.T) {
	cases := []struct {
		role string
		want bool
	}{
		{entities.RoleOwner, true},
		{entities.RoleAdmin, true},
		{entities.RoleMember, true},
		{entities.RoleViewer, false},
		{entities.RoleGuest, false},
		{"unknown", false},
	}
	for _, c := range cases {
		t.Run(c.role, func(t *testing.T) {
			if got := canEditContent(context.Background(), userWithRole(c.role)); got != c.want {
				t.Errorf("canEditContent(%q) = %v, want %v", c.role, got, c.want)
			}
		})
	}
}

// TestAllowed_NilActor garante que ator nulo nunca é autorizado.
func TestAllowed_NilActor(t *testing.T) {
	if allowed(context.Background(), nil, PermContentEdit) {
		t.Error("allowed(nil actor) deveria ser false")
	}
}

// fakeResolver simula overrides da conta (matriz configurada).
type fakeResolver struct {
	values map[string]map[string]bool // role -> key -> allowed
}

func (f *fakeResolver) Allowed(_ context.Context, _ int, role, key string) bool {
	if v, ok := f.values[role][key]; ok {
		return v
	}
	return defaultAllowed(role, key)
}

// TestAllowed_ResolverOverrides verifica que overrides do resolver valem para
// member/viewer/guest, mas nunca rebaixam owner/admin.
func TestAllowed_ResolverOverrides(t *testing.T) {
	SetPermissionResolver(&fakeResolver{values: map[string]map[string]bool{
		entities.RoleViewer: {PermContentEdit: true},
		entities.RoleMember: {PermContentEdit: false},
	}})
	defer SetPermissionResolver(nil)

	ctx := context.Background()
	if !allowed(ctx, userWithRole(entities.RoleViewer), PermContentEdit) {
		t.Error("viewer com override deveria poder editar conteúdo")
	}
	if allowed(ctx, userWithRole(entities.RoleMember), PermContentEdit) {
		t.Error("member com override negado NÃO deveria poder editar conteúdo")
	}
	if !allowed(ctx, userWithRole(entities.RoleAdmin), PermContentEdit) {
		t.Error("admin sempre pode, independente de override")
	}
}
