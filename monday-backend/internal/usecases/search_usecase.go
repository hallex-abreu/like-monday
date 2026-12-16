package usecases

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

// SearchUseCase implementa a busca global (P0): itens, boards e docs por
// título, sempre escopados à conta do solicitante.
type SearchUseCase struct {
	searchRepo interfaces.SearchRepositoryInterface
	userRepo   interfaces.UserRepositoryInterface
}

func NewSearchUseCase(
	searchRepo interfaces.SearchRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
) *SearchUseCase {
	return &SearchUseCase{searchRepo: searchRepo, userRepo: userRepo}
}

func (uc *SearchUseCase) Search(ctx context.Context, actorID int, q string, boardID, limit, offset int) (*entities.SearchResponse, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	q = strings.TrimSpace(q)
	res := &entities.SearchResponse{
		Items:  []*entities.SearchItemHit{},
		Boards: []*entities.SearchBoardHit{},
		Docs:   []*entities.SearchDocHit{},
	}
	if len(q) < 2 {
		return res, nil // exige ao menos 2 caracteres
	}

	items, err := uc.searchRepo.SearchItems(ctx, actor.AccountID, boardID, q, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to search items: %w", err)
	}
	res.Items = items

	// Boards e docs só na primeira página e quando não filtrado por board.
	if offset == 0 && boardID == 0 {
		boards, err := uc.searchRepo.SearchBoards(ctx, actor.AccountID, q, 10)
		if err != nil {
			return nil, fmt.Errorf("failed to search boards: %w", err)
		}
		res.Boards = boards

		docs, err := uc.searchRepo.SearchDocs(ctx, actor.AccountID, q, 10)
		if err != nil {
			return nil, fmt.Errorf("failed to search docs: %w", err)
		}
		res.Docs = docs
	}
	return res, nil
}
