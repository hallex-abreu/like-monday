package interfaces

import (
	"context"

	"friday/internal/entities"
)

type ItemActivityRepositoryInterface interface {
	Create(ctx context.Context, activity *entities.ItemActivity) (*entities.ItemActivity, error)
	ListByItem(ctx context.Context, itemID int) ([]*entities.ItemActivity, error)
}
