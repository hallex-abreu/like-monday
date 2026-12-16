package interfaces

import (
	"context"

	"friday/internal/entities"
)

type SearchRepositoryInterface interface {
	// SearchItems busca itens por nome dentro da conta (opcionalmente
	// restrito a um board), excluindo arquivados.
	SearchItems(ctx context.Context, accountID, boardID int, q string, limit, offset int) ([]*entities.SearchItemHit, error)
	SearchBoards(ctx context.Context, accountID int, q string, limit int) ([]*entities.SearchBoardHit, error)
	SearchDocs(ctx context.Context, accountID int, q string, limit int) ([]*entities.SearchDocHit, error)
}
