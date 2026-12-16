package usecases

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

type DashboardUseCase struct {
	workspaceRepo interfaces.WorkspaceRepositoryInterface
	boardRepo     interfaces.BoardRepositoryInterface
	userRepo      interfaces.UserRepositoryInterface
}

func NewDashboardUseCase(
	workspaceRepo interfaces.WorkspaceRepositoryInterface,
	boardRepo interfaces.BoardRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
) *DashboardUseCase {
	return &DashboardUseCase{workspaceRepo: workspaceRepo, boardRepo: boardRepo, userRepo: userRepo}
}

// Get monta as estatísticas consolidadas da conta do solicitante.
func (uc *DashboardUseCase) Get(ctx context.Context, actorID int) (*entities.DashboardResponse, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	accountID := actor.AccountID

	workspaces, err := uc.workspaceRepo.ListByAccount(ctx, accountID)
	if err != nil {
		return nil, err
	}
	members, err := uc.userRepo.ListByAccount(ctx, accountID)
	if err != nil {
		return nil, err
	}
	boards, err := uc.boardRepo.ListBoardsByAccount(ctx, accountID)
	if err != nil {
		return nil, err
	}

	res := &entities.DashboardResponse{
		TotalWorkspaces: len(workspaces),
		TotalBoards:     len(boards),
		TotalMembers:    len(members),
	}

	statusCounts := map[string]int{}
	statusColors := map[string]string{}
	for _, b := range boards {
		columns, err := uc.boardRepo.ListColumns(ctx, b.ID)
		if err != nil {
			return nil, err
		}
		statusColIDs := map[string]bool{}
		for _, c := range columns {
			if c.Type == entities.ColumnStatus {
				statusColIDs[strconv.Itoa(c.ID)] = true
				opts, _ := uc.boardRepo.ListStatusOptions(ctx, c.ID)
				for _, o := range opts {
					if _, exists := statusColors[o.Label]; !exists {
						statusColors[o.Label] = o.Color
					}
				}
			}
		}

		items, err := uc.boardRepo.ListItems(ctx, b.ID)
		if err != nil {
			return nil, err
		}
		topLevel := 0
		for _, it := range items {
			if it.ParentID == 0 {
				topLevel++
			}
			res.TotalItems++

			if it.Values == "" {
				continue
			}
			values := map[string]interface{}{}
			if json.Unmarshal([]byte(it.Values), &values) != nil {
				continue
			}
			for colID := range statusColIDs {
				if v, ok := values[colID]; ok {
					if label, _ := v.(string); label != "" {
						statusCounts[label]++
					}
				}
			}
		}
		res.PerBoard = append(res.PerBoard, &entities.BoardCount{
			BoardID: b.ID, Name: b.Name, Items: topLevel,
		})
	}

	for label, count := range statusCounts {
		color := statusColors[label]
		if color == "" {
			color = "#808080"
		}
		res.StatusDist = append(res.StatusDist, &entities.StatusCount{Label: label, Color: color, Count: count})
	}
	return res, nil
}
