package interfaces

import (
	"context"

	"friday/internal/entities"
)

type WorkspaceRepositoryInterface interface {
	Create(ctx context.Context, ws *entities.Workspace) (*entities.Workspace, error)
	GetByID(ctx context.Context, id int) (*entities.Workspace, error)
	ListByAccount(ctx context.Context, accountID int) ([]*entities.Workspace, error)
	Update(ctx context.Context, ws *entities.Workspace) (*entities.Workspace, error)
	Delete(ctx context.Context, id int) error
}
