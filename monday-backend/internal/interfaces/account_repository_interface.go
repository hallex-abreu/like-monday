package interfaces

import (
	"context"

	"friday/internal/entities"
)

type AccountRepositoryInterface interface {
	Create(ctx context.Context, account *entities.Account) (*entities.Account, error)
	GetByID(ctx context.Context, id int) (*entities.Account, error)
	UpdateOwner(ctx context.Context, accountID int, ownerID int) error
}
