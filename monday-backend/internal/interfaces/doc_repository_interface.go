package interfaces

import (
	"context"

	"friday/internal/entities"
)

type DocRepositoryInterface interface {
	CreateDoc(ctx context.Context, doc *entities.Doc) (*entities.Doc, error)
	GetDoc(ctx context.Context, id int) (*entities.Doc, error)
	ListDocsByWorkspace(ctx context.Context, workspaceID int) ([]*entities.Doc, error)
	ListDocsByAccount(ctx context.Context, accountID int) ([]*entities.Doc, error)
	UpdateDoc(ctx context.Context, doc *entities.Doc) (*entities.Doc, error)
	DeleteDoc(ctx context.Context, id int) error
}
