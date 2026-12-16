package interfaces

import (
	"context"
	"time"

	"friday/internal/entities"
)

type UserRepositoryInterface interface {
	Create(ctx context.Context, user *entities.User) (*entities.User, error)
	GetByID(ctx context.Context, id int) (*entities.User, error)
	GetByEmail(ctx context.Context, email string) (*entities.User, error)
	Update(ctx context.Context, id int, user *entities.User) (*entities.User, error)
	Delete(ctx context.Context, id int) error

	// Cadastro de funcionários sob a mesma conta.
	ListByAccount(ctx context.Context, accountID int) ([]*entities.User, error)

	// Recuperação de senha.
	UpdateRecoverCode(ctx context.Context, userID int, recoverCode string, expiresAt time.Time) error
	ResetPasswordByRecoverCode(ctx context.Context, recoverCode string, hashedPassword string) error
}
