package usecases

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

// PermissionUseCase serve a matriz de permissões (tela de administração) e
// resolve permissões em runtime com um cache curto por conta (a checagem
// acontece em toda operação de escrita).
type PermissionUseCase struct {
	permRepo interfaces.PermissionRepositoryInterface
	userRepo interfaces.UserRepositoryInterface

	mu    sync.Mutex
	cache map[int]cachedPerms // accountID -> overrides
}

type cachedPerms struct {
	values    map[string]map[string]bool // role -> key -> allowed
	expiresAt time.Time
}

const permCacheTTL = 30 * time.Second

func NewPermissionUseCase(permRepo interfaces.PermissionRepositoryInterface, userRepo interfaces.UserRepositoryInterface) *PermissionUseCase {
	return &PermissionUseCase{
		permRepo: permRepo,
		userRepo: userRepo,
		cache:    make(map[int]cachedPerms),
	}
}

// overrides carrega (com cache) os overrides da conta.
func (uc *PermissionUseCase) overrides(ctx context.Context, accountID int) map[string]map[string]bool {
	uc.mu.Lock()
	if c, ok := uc.cache[accountID]; ok && time.Now().Before(c.expiresAt) {
		uc.mu.Unlock()
		return c.values
	}
	uc.mu.Unlock()

	rows, err := uc.permRepo.ListByAccount(ctx, accountID)
	if err != nil {
		// Falha de leitura não pode derrubar a operação: cai nos defaults.
		return nil
	}
	values := make(map[string]map[string]bool)
	for _, r := range rows {
		if values[r.Role] == nil {
			values[r.Role] = make(map[string]bool)
		}
		values[r.Role][r.PermKey] = r.Allowed
	}
	uc.mu.Lock()
	uc.cache[accountID] = cachedPerms{values: values, expiresAt: time.Now().Add(permCacheTTL)}
	uc.mu.Unlock()
	return values
}

func (uc *PermissionUseCase) invalidate(accountID int) {
	uc.mu.Lock()
	delete(uc.cache, accountID)
	uc.mu.Unlock()
}

// Allowed implementa o resolver usado pelo authz (owner/admin já retornam
// true antes de chegar aqui).
func (uc *PermissionUseCase) Allowed(ctx context.Context, accountID int, role, key string) bool {
	if v, ok := uc.overrides(ctx, accountID)[role][key]; ok {
		return v
	}
	return defaultAllowed(role, key)
}

// Matrix devolve catálogo + valores efetivos por papel configurável (para a UI).
func (uc *PermissionUseCase) Matrix(ctx context.Context, actorID int) (*entities.PermissionMatrixResponse, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	if actor.Role != entities.RoleOwner && actor.Role != entities.RoleAdmin {
		return nil, errors.New("forbidden")
	}

	res := &entities.PermissionMatrixResponse{
		Catalog: make([]entities.PermissionDef, 0, len(permissionCatalog)),
		Roles:   configurableRoles,
		Values:  make(map[string]map[string]bool, len(configurableRoles)),
	}
	for _, p := range permissionCatalog {
		res.Catalog = append(res.Catalog, p.Def)
	}
	for _, role := range configurableRoles {
		res.Values[role] = make(map[string]bool, len(permissionCatalog))
		for _, p := range permissionCatalog {
			res.Values[role][p.Def.Key] = uc.Allowed(ctx, actor.AccountID, role, p.Def.Key)
		}
	}
	return res, nil
}

// Mine devolve as permissões efetivas do próprio usuário (para o frontend
// esconder/mostrar ações de acordo com a matriz da conta).
func (uc *PermissionUseCase) Mine(ctx context.Context, actorID int) (map[string]bool, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	res := make(map[string]bool, len(permissionCatalog))
	for _, p := range permissionCatalog {
		res[p.Def.Key] = allowed(ctx, actor, p.Def.Key)
	}
	return res, nil
}

// Set grava um override (owner/admin apenas; papéis owner/admin não são configuráveis).
func (uc *PermissionUseCase) Set(ctx context.Context, actorID int, req *entities.SetPermissionRequest) error {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return errors.New("unauthorized")
	}
	if actor.Role != entities.RoleOwner && actor.Role != entities.RoleAdmin {
		return errors.New("forbidden")
	}
	validKey := false
	for _, p := range permissionCatalog {
		if p.Def.Key == req.Key {
			validKey = true
			break
		}
	}
	if !validKey {
		return errors.New("invalid_permission_key")
	}
	if err := uc.permRepo.Upsert(ctx, actor.AccountID, req.Role, req.Key, *req.Allowed); err != nil {
		return fmt.Errorf("failed to save permission: %w", err)
	}
	uc.invalidate(actor.AccountID)
	return nil
}
