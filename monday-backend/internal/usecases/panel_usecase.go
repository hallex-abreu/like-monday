package usecases

import (
	"context"
	"errors"
	"fmt"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

type PanelUseCase struct {
	panelRepo     interfaces.PanelRepositoryInterface
	workspaceRepo interfaces.WorkspaceRepositoryInterface
	userRepo      interfaces.UserRepositoryInterface
}

func NewPanelUseCase(
	panelRepo interfaces.PanelRepositoryInterface,
	workspaceRepo interfaces.WorkspaceRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
) *PanelUseCase {
	return &PanelUseCase{panelRepo: panelRepo, workspaceRepo: workspaceRepo, userRepo: userRepo}
}

func (uc *PanelUseCase) actor(ctx context.Context, actorID int) (*entities.User, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	return actor, nil
}

// assertPanelWrite garante que o painel pertence à conta E que o role permite
// editar conteúdo (owner/admin/member). viewer/guest recebem "forbidden".
func (uc *PanelUseCase) assertPanelWrite(ctx context.Context, actorID, panelID int) (*entities.Panel, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if !canEditContent(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	panel, err := uc.panelRepo.GetPanel(ctx, panelID)
	if err != nil {
		return nil, fmt.Errorf("failed to get panel: %w", err)
	}
	if panel == nil || panel.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	return panel, nil
}

// CreatePanel cria um painel vazio dentro de um workspace. Requer owner/admin.
func (uc *PanelUseCase) CreatePanel(ctx context.Context, actorID int, req *entities.CreatePanelRequest) (*entities.PanelResponse, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if !canManageBoards(ctx, actor) {
		return nil, errors.New("forbidden")
	}

	ws, err := uc.workspaceRepo.GetByID(ctx, req.WorkspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to get workspace: %w", err)
	}
	if ws == nil || ws.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}

	name := req.Name
	if name == "" {
		name = "Painel sem título"
	}
	now := time.Now()
	panel, err := uc.panelRepo.CreatePanel(ctx, &entities.Panel{
		WorkspaceID: req.WorkspaceID,
		AccountID:   actor.AccountID,
		Name:        name,
		Config:      "[]",
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create panel: %w", err)
	}
	return panel.ToResponse(), nil
}

// GetPanel retorna o painel completo (com a config dos widgets).
func (uc *PanelUseCase) GetPanel(ctx context.Context, actorID, panelID int) (*entities.PanelFullResponse, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	panel, err := uc.panelRepo.GetPanel(ctx, panelID)
	if err != nil {
		return nil, fmt.Errorf("failed to get panel: %w", err)
	}
	if panel == nil || panel.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	return panel.ToFullResponse(), nil
}

// ListPanels retorna os painéis de um workspace (resumo).
func (uc *PanelUseCase) ListPanels(ctx context.Context, actorID, workspaceID int) ([]*entities.PanelResponse, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	ws, err := uc.workspaceRepo.GetByID(ctx, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to get workspace: %w", err)
	}
	if ws == nil || ws.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	list, err := uc.panelRepo.ListPanelsByWorkspace(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	res := make([]*entities.PanelResponse, 0, len(list))
	for _, p := range list {
		res = append(res, p.ToResponse())
	}
	return res, nil
}

// UpdatePanel atualiza nome e/ou config dos widgets (autosave). Merge parcial.
func (uc *PanelUseCase) UpdatePanel(ctx context.Context, actorID, panelID int, req *entities.UpdatePanelRequest) (*entities.PanelFullResponse, error) {
	panel, err := uc.assertPanelWrite(ctx, actorID, panelID)
	if err != nil {
		return nil, err
	}
	if req.Name != nil {
		panel.Name = *req.Name
	}
	if req.Config != nil {
		panel.Config = *req.Config
	}
	panel.UpdatedAt = time.Now()
	updated, err := uc.panelRepo.UpdatePanel(ctx, panel)
	if err != nil {
		return nil, fmt.Errorf("failed to update panel: %w", err)
	}
	return updated.ToFullResponse(), nil
}

// DeletePanel remove um painel. Requer owner/admin.
func (uc *PanelUseCase) DeletePanel(ctx context.Context, actorID, panelID int) error {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return err
	}
	if !canManageBoards(ctx, actor) {
		return errors.New("forbidden")
	}
	panel, err := uc.panelRepo.GetPanel(ctx, panelID)
	if err != nil {
		return fmt.Errorf("failed to get panel: %w", err)
	}
	if panel == nil || panel.AccountID != actor.AccountID {
		return errors.New("not_found")
	}
	return uc.panelRepo.DeletePanel(ctx, panelID)
}
