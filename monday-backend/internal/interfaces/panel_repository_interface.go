package interfaces

import (
	"context"

	"friday/internal/entities"
)

type PanelRepositoryInterface interface {
	CreatePanel(ctx context.Context, panel *entities.Panel) (*entities.Panel, error)
	GetPanel(ctx context.Context, id int) (*entities.Panel, error)
	ListPanelsByWorkspace(ctx context.Context, workspaceID int) ([]*entities.Panel, error)
	ListPanelsByAccount(ctx context.Context, accountID int) ([]*entities.Panel, error)
	UpdatePanel(ctx context.Context, panel *entities.Panel) (*entities.Panel, error)
	DeletePanel(ctx context.Context, id int) error
}
