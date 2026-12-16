package interfaces

import (
	"context"

	"friday/internal/entities"
)

// AISettingsRepositoryInterface persiste a configuração de IA por conta.
type AISettingsRepositoryInterface interface {
	// GetByAccount devolve a config da conta, ou (nil, nil) se ainda não existir.
	GetByAccount(ctx context.Context, accountID int) (*entities.AISettings, error)
	// Upsert cria ou atualiza a config da conta (1 linha por conta).
	Upsert(ctx context.Context, settings *entities.AISettings) (*entities.AISettings, error)
}
