package interfaces

import (
	"context"

	"friday/internal/entities"
)

type OkrRepositoryInterface interface {
	// Pastas (áreas)
	CreateFolder(ctx context.Context, folder *entities.OkrFolder) (*entities.OkrFolder, error)
	GetFolder(ctx context.Context, id int) (*entities.OkrFolder, error)
	ListFoldersByAccount(ctx context.Context, accountID int) ([]*entities.OkrFolder, error)
	UpdateFolder(ctx context.Context, folder *entities.OkrFolder) (*entities.OkrFolder, error)
	DeleteFolder(ctx context.Context, id int) error

	// Objetivos
	CreateObjective(ctx context.Context, obj *entities.Objective) (*entities.Objective, error)
	GetObjective(ctx context.Context, id int) (*entities.Objective, error)
	ListObjectivesByAccount(ctx context.Context, accountID int) ([]*entities.Objective, error)
	UpdateObjective(ctx context.Context, obj *entities.Objective) (*entities.Objective, error)
	DeleteObjective(ctx context.Context, id int) error
	// ClearFolder desvincula os objetivos de uma pasta excluída (folder_id = 0).
	ClearFolder(ctx context.Context, folderID int) error

	// Key results
	CreateKeyResult(ctx context.Context, kr *entities.KeyResult) (*entities.KeyResult, error)
	GetKeyResult(ctx context.Context, id int) (*entities.KeyResult, error)
	ListKeyResultsByAccount(ctx context.Context, accountID int) ([]*entities.KeyResult, error)
	ListKeyResultsByObjective(ctx context.Context, objectiveID int) ([]*entities.KeyResult, error)
	UpdateKeyResult(ctx context.Context, kr *entities.KeyResult) (*entities.KeyResult, error)
	DeleteKeyResult(ctx context.Context, id int) error
	DeleteKeyResultsByObjective(ctx context.Context, objectiveID int) error
}
