package interfaces

import (
	"context"

	"friday/internal/entities"
)

type ItemUpdateRepositoryInterface interface {
	Create(ctx context.Context, update *entities.ItemUpdate) (*entities.ItemUpdate, error)
	ListByItem(ctx context.Context, itemID int) ([]*entities.ItemUpdate, error)
	CountByItem(ctx context.Context, itemID int) (int, error)
	CountByItems(ctx context.Context, itemIDs []int) (map[int]int, error)
}
