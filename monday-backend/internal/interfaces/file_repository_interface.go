package interfaces

import (
	"context"

	"friday/internal/entities"
)

type FileRepositoryInterface interface {
	Create(ctx context.Context, file *entities.FileUpload) (*entities.FileUpload, error)
	GetByID(ctx context.Context, id int) (*entities.FileUpload, error)
	GetByIDs(ctx context.Context, ids []int) ([]*entities.FileUpload, error)
	ListByItem(ctx context.Context, itemID int) ([]*entities.FileUpload, error)
	// ListByBoard lista os anexos de todos os itens de um board (join em items).
	ListByBoard(ctx context.Context, boardID int) ([]*entities.FileUpload, error)
	Delete(ctx context.Context, id int) error
}
