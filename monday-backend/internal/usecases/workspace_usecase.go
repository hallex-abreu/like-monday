package usecases

import (
	"context"
	"errors"
	"fmt"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

type WorkspaceUseCase struct {
	workspaceRepo interfaces.WorkspaceRepositoryInterface
	boardRepo     interfaces.BoardRepositoryInterface
	docRepo       interfaces.DocRepositoryInterface
	panelRepo     interfaces.PanelRepositoryInterface
	userRepo      interfaces.UserRepositoryInterface
}

func NewWorkspaceUseCase(
	workspaceRepo interfaces.WorkspaceRepositoryInterface,
	boardRepo interfaces.BoardRepositoryInterface,
	docRepo interfaces.DocRepositoryInterface,
	panelRepo interfaces.PanelRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
) *WorkspaceUseCase {
	return &WorkspaceUseCase{workspaceRepo: workspaceRepo, boardRepo: boardRepo, docRepo: docRepo, panelRepo: panelRepo, userRepo: userRepo}
}

func (uc *WorkspaceUseCase) accountID(ctx context.Context, actorID int) (int, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return 0, err
	}
	return actor.AccountID, nil
}

// actor carrega o usuário autenticado (para checagens de conta e de role).
func (uc *WorkspaceUseCase) actor(ctx context.Context, actorID int) (*entities.User, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	return actor, nil
}

func (uc *WorkspaceUseCase) Create(ctx context.Context, actorID int, req *entities.CreateWorkspaceRequest) (*entities.WorkspaceResponse, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if !canManageBoards(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	now := time.Now()
	ws, err := uc.workspaceRepo.Create(ctx, &entities.Workspace{
		AccountID: actor.AccountID,
		Name:      req.Name,
		CreatedAt: now,
		UpdatedAt: now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create workspace: %w", err)
	}
	return ws.ToResponse(), nil
}

func (uc *WorkspaceUseCase) UpdateWorkspace(ctx context.Context, actorID, workspaceID int, req *entities.UpdateWorkspaceRequest) (*entities.WorkspaceResponse, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if !canManageBoards(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	ws, err := uc.workspaceRepo.GetByID(ctx, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to get workspace: %w", err)
	}
	if ws == nil || ws.AccountID != actor.AccountID {
		return nil, errors.New("workspace not found")
	}
	ws.Name = req.Name
	ws.UpdatedAt = time.Now()
	updated, err := uc.workspaceRepo.Update(ctx, ws)
	if err != nil {
		return nil, fmt.Errorf("failed to update workspace: %w", err)
	}
	return updated.ToResponse(), nil
}

func (uc *WorkspaceUseCase) DeleteWorkspace(ctx context.Context, actorID, workspaceID int) error {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return err
	}
	if !canManageBoards(ctx, actor) {
		return errors.New("forbidden")
	}
	ws, err := uc.workspaceRepo.GetByID(ctx, workspaceID)
	if err != nil {
		return fmt.Errorf("failed to get workspace: %w", err)
	}
	if ws == nil || ws.AccountID != actor.AccountID {
		return errors.New("workspace not found")
	}

	// Cascata: apaga os boards (com items/colunas/grupos) e os docs do workspace
	// antes de remover o próprio workspace, para não deixar registros órfãos.
	boards, err := uc.boardRepo.ListBoardsByWorkspace(ctx, workspaceID)
	if err != nil {
		return fmt.Errorf("failed to list boards: %w", err)
	}
	for _, b := range boards {
		if err := uc.boardRepo.DeleteBoard(ctx, b.ID); err != nil {
			return fmt.Errorf("failed to delete board: %w", err)
		}
	}
	docs, err := uc.docRepo.ListDocsByWorkspace(ctx, workspaceID)
	if err != nil {
		return fmt.Errorf("failed to list docs: %w", err)
	}
	for _, d := range docs {
		if err := uc.docRepo.DeleteDoc(ctx, d.ID); err != nil {
			return fmt.Errorf("failed to delete doc: %w", err)
		}
	}
	panels, err := uc.panelRepo.ListPanelsByWorkspace(ctx, workspaceID)
	if err != nil {
		return fmt.Errorf("failed to list panels: %w", err)
	}
	for _, p := range panels {
		if err := uc.panelRepo.DeletePanel(ctx, p.ID); err != nil {
			return fmt.Errorf("failed to delete panel: %w", err)
		}
	}

	return uc.workspaceRepo.Delete(ctx, workspaceID)
}

func (uc *WorkspaceUseCase) UpdateBoard(ctx context.Context, actorID, boardID int, req *entities.UpdateBoardRequest) (*entities.BoardResponse, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if !canManageBoards(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	board, err := uc.boardRepo.GetBoard(ctx, boardID)
	if err != nil {
		return nil, fmt.Errorf("failed to get board: %w", err)
	}
	if board == nil {
		return nil, errors.New("board not found")
	}
	ws, err := uc.workspaceRepo.GetByID(ctx, board.WorkspaceID)
	if err != nil || ws == nil || ws.AccountID != actor.AccountID {
		return nil, errors.New("board not found")
	}
	// Se workspace_id foi passado, valida e move.
	if req.WorkspaceID != 0 && req.WorkspaceID != board.WorkspaceID {
		dest, err := uc.workspaceRepo.GetByID(ctx, req.WorkspaceID)
		if err != nil || dest == nil || dest.AccountID != actor.AccountID {
			return nil, errors.New("workspace not found")
		}
		board.WorkspaceID = req.WorkspaceID
	}
	// Nome é opcional nesta rota (pode ser só mover).
	if req.Name != "" {
		board.Name = req.Name
	}
	board.UpdatedAt = time.Now()
	updated, err := uc.boardRepo.UpdateBoard(ctx, board)
	if err != nil {
		return nil, fmt.Errorf("failed to update board: %w", err)
	}
	return updated.ToResponse(), nil
}

func (uc *WorkspaceUseCase) DeleteBoard(ctx context.Context, actorID, boardID int) error {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return err
	}
	if !canManageBoards(ctx, actor) {
		return errors.New("forbidden")
	}
	board, err := uc.boardRepo.GetBoard(ctx, boardID)
	if err != nil {
		return fmt.Errorf("failed to get board: %w", err)
	}
	if board == nil {
		return errors.New("board not found")
	}
	ws, err := uc.workspaceRepo.GetByID(ctx, board.WorkspaceID)
	if err != nil || ws == nil || ws.AccountID != actor.AccountID {
		return errors.New("board not found")
	}
	return uc.boardRepo.DeleteBoard(ctx, boardID)
}

// DuplicateBoard cria uma cópia da estrutura de um board (grupos, colunas, views)
// no MESMO workspace, sem itens nem atualizações. O novo board vira "- cópia".
func (uc *WorkspaceUseCase) DuplicateBoard(ctx context.Context, actorID, boardID int) (*entities.BoardResponse, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if !canManageBoards(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	orig, err := uc.boardRepo.GetBoard(ctx, boardID)
	if err != nil || orig == nil {
		return nil, errors.New("board not found")
	}
	ws, err := uc.workspaceRepo.GetByID(ctx, orig.WorkspaceID)
	if err != nil || ws == nil || ws.AccountID != actor.AccountID {
		return nil, errors.New("board not found")
	}

	// Cria o novo board.
	dup := &entities.Board{
		AccountID:   orig.AccountID,
		WorkspaceID: orig.WorkspaceID,
		Name:        orig.Name + " (cópia)",
	}
	created, err := uc.boardRepo.CreateBoard(ctx, dup)
	if err != nil {
		return nil, fmt.Errorf("failed to create board copy: %w", err)
	}

	// Copia colunas.
	cols, _ := uc.boardRepo.ListColumns(ctx, orig.ID)
	colIDMap := map[int]int{} // orig → novo
	for _, c := range cols {
		newCol := &entities.Column{
			BoardID:  created.ID,
			Title:    c.Title,
			Type:     c.Type,
			Settings: c.Settings,
			Position: c.Position,
		}
		nc, err := uc.boardRepo.CreateColumn(ctx, newCol)
		if err == nil && nc != nil {
			colIDMap[c.ID] = nc.ID
		}
	}

	// Copia grupos (vazios — itens não).
	grps, _ := uc.boardRepo.ListGroups(ctx, orig.ID)
	for _, g := range grps {
		_, _ = uc.boardRepo.CreateGroup(ctx, &entities.Group{
			BoardID:  created.ID,
			Title:    g.Title,
			Color:    g.Color,
			Position: g.Position,
		})
	}

	// Copia status options das colunas copiadas.
	for oldID, newID := range colIDMap {
		opts, _ := uc.boardRepo.ListStatusOptions(ctx, oldID)
		for _, o := range opts {
			_, _ = uc.boardRepo.CreateStatusOption(ctx, &entities.StatusOption{
				ColumnID: newID,
				Label:    o.Label,
				Color:    o.Color,
				Position: o.Position,
			})
		}
	}

	// Copia views (com share_token resetado para evitar duplicar o link).
	views, _ := uc.boardRepo.ListViews(ctx, orig.ID)
	for _, v := range views {
		_, _ = uc.boardRepo.CreateView(ctx, &entities.BoardView{
			BoardID:  created.ID,
			Type:     v.Type,
			Name:     v.Name,
			Position: v.Position,
			// share_token fica vazio; é regenerado quando o usuário compartilhar.
		})
	}

	return created.ToResponse(), nil
}

// List retorna os workspaces da conta, cada um com seus boards.
func (uc *WorkspaceUseCase) List(ctx context.Context, actorID int) ([]*entities.WorkspaceResponse, error) {
	accountID, err := uc.accountID(ctx, actorID)
	if err != nil {
		return nil, err
	}
	workspaces, err := uc.workspaceRepo.ListByAccount(ctx, accountID)
	if err != nil {
		return nil, fmt.Errorf("failed to list workspaces: %w", err)
	}

	res := make([]*entities.WorkspaceResponse, 0, len(workspaces))
	for _, ws := range workspaces {
		wsRes := ws.ToResponse()
		boards, err := uc.boardRepo.ListBoardsByWorkspace(ctx, ws.ID)
		if err != nil {
			return nil, fmt.Errorf("failed to list boards: %w", err)
		}
		for _, b := range boards {
			wsRes.Boards = append(wsRes.Boards, b.ToResponse())
		}
		docs, err := uc.docRepo.ListDocsByWorkspace(ctx, ws.ID)
		if err != nil {
			return nil, fmt.Errorf("failed to list docs: %w", err)
		}
		for _, d := range docs {
			wsRes.Docs = append(wsRes.Docs, d.ToResponse())
		}
		panels, err := uc.panelRepo.ListPanelsByWorkspace(ctx, ws.ID)
		if err != nil {
			return nil, fmt.Errorf("failed to list panels: %w", err)
		}
		for _, p := range panels {
			wsRes.Panels = append(wsRes.Panels, p.ToResponse())
		}
		res = append(res, wsRes)
	}
	return res, nil
}
