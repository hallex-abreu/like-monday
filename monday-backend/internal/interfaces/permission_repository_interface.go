package interfaces

import (
	"context"

	"friday/internal/entities"
)

type PermissionRepositoryInterface interface {
	ListByAccount(ctx context.Context, accountID int) ([]*entities.RolePermission, error)
	Upsert(ctx context.Context, accountID int, role, permKey string, allowed bool) error
}
