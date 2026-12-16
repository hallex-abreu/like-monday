package usecases

import (
	"context"
	"errors"
	"fmt"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

type ItemActivityUseCase struct {
	activityRepo interfaces.ItemActivityRepositoryInterface
	boardRepo    interfaces.BoardRepositoryInterface
	userRepo     interfaces.UserRepositoryInterface
}

func NewItemActivityUseCase(
	activityRepo interfaces.ItemActivityRepositoryInterface,
	boardRepo interfaces.BoardRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
) *ItemActivityUseCase {
	return &ItemActivityUseCase{
		activityRepo: activityRepo,
		boardRepo:    boardRepo,
		userRepo:     userRepo,
	}
}

// assertItemAccess garante que o item pertence à conta do solicitante.
func (uc *ItemActivityUseCase) assertItemAccess(ctx context.Context, actorID, itemID int) error {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return errors.New("unauthorized")
	}
	item, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil {
		return fmt.Errorf("failed to get item: %w", err)
	}
	if item == nil {
		return errors.New("not_found")
	}
	board, err := uc.boardRepo.GetBoard(ctx, item.BoardID)
	if err != nil {
		return err
	}
	if board == nil || board.AccountID != actor.AccountID {
		return errors.New("not_found")
	}
	return nil
}

func (uc *ItemActivityUseCase) List(ctx context.Context, actorID, itemID int) ([]*entities.ItemActivityResponse, error) {
	if err := uc.assertItemAccess(ctx, actorID, itemID); err != nil {
		return nil, err
	}
	list, err := uc.activityRepo.ListByItem(ctx, itemID)
	if err != nil {
		return nil, fmt.Errorf("failed to list activities: %w", err)
	}

	// Resolve o nome do autor pelo user_id (não dependemos do join: o campo
	// AuthorName tem gorm:"-" e não é populado pelo Scan). Cache por usuário.
	names := map[int]string{}
	for _, a := range list {
		if a.UserID == 0 {
			continue
		}
		if _, ok := names[a.UserID]; ok {
			continue
		}
		if u, e := uc.userRepo.GetByID(ctx, a.UserID); e == nil && u != nil {
			names[a.UserID] = u.Name
		} else {
			names[a.UserID] = ""
		}
	}

	res := make([]*entities.ItemActivityResponse, 0, len(list))
	for _, a := range list {
		r := a.ToResponse()
		if r.AuthorName == "" {
			r.AuthorName = names[a.UserID]
		}
		res = append(res, r)
	}
	return res, nil
}
