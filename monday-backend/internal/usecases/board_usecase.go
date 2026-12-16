package usecases

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"friday/internal/entities"
	"friday/internal/events"
	"friday/internal/interfaces"
	"friday/internal/utils"
)

type BoardUseCase struct {
	boardRepo      interfaces.BoardRepositoryInterface
	workspaceRepo  interfaces.WorkspaceRepositoryInterface
	userRepo       interfaces.UserRepositoryInterface
	automationRepo interfaces.AutomationRepositoryInterface
	updateRepo     interfaces.ItemUpdateRepositoryInterface
	activityRepo   interfaces.ItemActivityRepositoryInterface
	publisher      *events.Publisher
}

func NewBoardUseCase(
	boardRepo interfaces.BoardRepositoryInterface,
	workspaceRepo interfaces.WorkspaceRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
	automationRepo interfaces.AutomationRepositoryInterface,
	updateRepo interfaces.ItemUpdateRepositoryInterface,
	activityRepo interfaces.ItemActivityRepositoryInterface,
	publisher *events.Publisher,
) *BoardUseCase {
	return &BoardUseCase{
		boardRepo:      boardRepo,
		workspaceRepo:  workspaceRepo,
		userRepo:       userRepo,
		automationRepo: automationRepo,
		updateRepo:     updateRepo,
		activityRepo:   activityRepo,
		publisher:      publisher,
	}
}

// publishEvent emite um evento interno. Nil-safe (testes sem publisher).
func (uc *BoardUseCase) publishEvent(ctx context.Context, ev *entities.Event) {
	if uc.publisher == nil {
		return
	}
	uc.publisher.Publish(ctx, ev)
}

// eventPayload serializa o payload de um evento (best-effort).
func eventPayload(m map[string]interface{}) string {
	if b, err := json.Marshal(m); err == nil {
		return string(b)
	}
	return "{}"
}

// logActivity grava um evento no histórico do item. Best-effort: nunca falha a mutação.
func (uc *BoardUseCase) logActivity(ctx context.Context, a *entities.ItemActivity) {
	if uc.activityRepo == nil {
		return
	}
	a.CreatedAt = time.Now()
	_, _ = uc.activityRepo.Create(ctx, a)
}

// stringifyValue converte um valor de célula (interface{}) em string para o log.
// Strings ficam como estão; demais tipos (arrays/números/bool) viram JSON.
func stringifyValue(v interface{}) string {
	if v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	if b, err := json.Marshal(v); err == nil {
		return string(b)
	}
	return fmt.Sprintf("%v", v)
}

func (uc *BoardUseCase) accountID(ctx context.Context, actorID int) (int, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return 0, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return 0, errors.New("unauthorized")
	}
	return actor.AccountID, nil
}

// assertBoardAccess garante que o board pertence à conta do solicitante.
func (uc *BoardUseCase) assertBoardAccess(ctx context.Context, actorID, boardID int) (*entities.Board, error) {
	accountID, err := uc.accountID(ctx, actorID)
	if err != nil {
		return nil, err
	}
	board, err := uc.boardRepo.GetBoard(ctx, boardID)
	if err != nil {
		return nil, fmt.Errorf("failed to get board: %w", err)
	}
	if board == nil || board.AccountID != accountID {
		return nil, errors.New("not_found")
	}
	return board, nil
}

// assertBoardWrite garante que o board pertence à conta do solicitante E que
// o role dele permite editar conteúdo (owner/admin/member). Usado nas operações
// mutáveis; viewer/guest recebem "forbidden".
func (uc *BoardUseCase) assertBoardWrite(ctx context.Context, actorID, boardID int) (*entities.Board, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	if !canEditContent(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	board, err := uc.boardRepo.GetBoard(ctx, boardID)
	if err != nil {
		return nil, fmt.Errorf("failed to get board: %w", err)
	}
	if board == nil || board.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	return board, nil
}

// CreateBoard cria um board já populado com colunas e um grupo padrão (como na monday).
func (uc *BoardUseCase) CreateBoard(ctx context.Context, actorID int, req *entities.CreateBoardRequest) (*entities.BoardResponse, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	if !canManageBoards(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	accountID := actor.AccountID

	ws, err := uc.workspaceRepo.GetByID(ctx, req.WorkspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to get workspace: %w", err)
	}
	if ws == nil || ws.AccountID != accountID {
		return nil, errors.New("not_found")
	}

	now := time.Now()
	board, err := uc.boardRepo.CreateBoard(ctx, &entities.Board{
		WorkspaceID: req.WorkspaceID,
		AccountID:   accountID,
		Name:        req.Name,
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create board: %w", err)
	}

	// Colunas padrão.
	defaultColumns := []entities.Column{
		{BoardID: board.ID, Title: "Status", Type: entities.ColumnStatus, Position: 0},
		{BoardID: board.ID, Title: "Responsável", Type: entities.ColumnPerson, Position: 1},
		{BoardID: board.ID, Title: "Prazo", Type: entities.ColumnDate, Position: 2},
	}
	for i := range defaultColumns {
		col, err := uc.boardRepo.CreateColumn(ctx, &defaultColumns[i])
		if err != nil {
			return nil, fmt.Errorf("failed to seed column: %w", err)
		}
		// Semeia opções padrão de status para a coluna do tipo status.
		if col.Type == entities.ColumnStatus {
			for _, opt := range defaultStatusOptions {
				_, _ = uc.boardRepo.CreateStatusOption(ctx, &entities.StatusOption{
					ColumnID: col.ID,
					Label:    opt.Label,
					Color:    opt.Color,
					Position: opt.Position,
				})
			}
		}
	}

	// Grupo padrão.
	if _, err := uc.boardRepo.CreateGroup(ctx, &entities.Group{
		BoardID:   board.ID,
		Title:     "Novo grupo",
		Color:     groupColorPalette[0],
		Position:  0,
		CreatedAt: now,
	}); err != nil {
		return nil, fmt.Errorf("failed to seed group: %w", err)
	}

	// View padrão: o board nasce só com a Tabela (como na monday).
	if _, err := uc.boardRepo.CreateView(ctx, &entities.BoardView{
		BoardID:   board.ID,
		Type:      entities.ViewTable,
		Name:      entities.ViewDefaultLabel(entities.ViewTable),
		Settings:  "{}",
		Position:  0,
		CreatedAt: now,
	}); err != nil {
		return nil, fmt.Errorf("failed to seed view: %w", err)
	}

	return board.ToResponse(), nil
}

// GetBoardFull retorna o board completo: grupos, colunas e itens.
func (uc *BoardUseCase) GetBoardFull(ctx context.Context, actorID, boardID int) (*entities.BoardFullResponse, error) {
	board, err := uc.assertBoardAccess(ctx, actorID, boardID)
	if err != nil {
		return nil, err
	}

	groups, err := uc.boardRepo.ListGroups(ctx, boardID)
	if err != nil {
		return nil, err
	}
	columns, err := uc.boardRepo.ListColumns(ctx, boardID)
	if err != nil {
		return nil, err
	}
	items, err := uc.boardRepo.ListItems(ctx, boardID)
	if err != nil {
		return nil, err
	}

	// Busca contagem de comentários para todos os itens de uma vez.
	itemIDs := make([]int, 0, len(items))
	for _, it := range items {
		itemIDs = append(itemIDs, it.ID)
	}
	updateCounts, _ := uc.updateRepo.CountByItems(ctx, itemIDs)

	views, err := uc.boardRepo.ListViews(ctx, boardID)
	if err != nil {
		return nil, err
	}
	// Backfill: boards criados antes das views ganham a Tabela padrão na hora.
	if len(views) == 0 {
		def, err := uc.boardRepo.CreateView(ctx, &entities.BoardView{
			BoardID:   boardID,
			Type:      entities.ViewTable,
			Name:      entities.ViewDefaultLabel(entities.ViewTable),
			Settings:  "{}",
			Position:  0,
			CreatedAt: time.Now(),
		})
		if err != nil {
			return nil, fmt.Errorf("failed to backfill view: %w", err)
		}
		views = []*entities.BoardView{def}
	}

	res := &entities.BoardFullResponse{
		ID:          board.ID,
		WorkspaceID: board.WorkspaceID,
		Name:        board.Name,
		// Inicializa como arrays vazios para nunca serializar null no JSON.
		Groups:  []*entities.GroupResponse{},
		Columns: []*entities.ColumnResponse{},
		Items:   []*entities.ItemResponse{},
		Views:   []*entities.BoardViewResponse{},
	}
	for _, g := range groups {
		res.Groups = append(res.Groups, g.ToResponse())
	}
	for _, c := range columns {
		res.Columns = append(res.Columns, c.ToResponse())
	}
	for _, it := range items {
		res.Items = append(res.Items, it.ToResponseWithCount(updateCounts[it.ID]))
	}
	for _, v := range views {
		res.Views = append(res.Views, v.ToResponse())
	}
	return res, nil
}

func (uc *BoardUseCase) CreateGroup(ctx context.Context, actorID, boardID int, req *entities.CreateGroupRequest) (*entities.GroupResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	existing, err := uc.boardRepo.ListGroups(ctx, boardID)
	if err != nil {
		return nil, err
	}
	color := req.Color
	if color == "" {
		color = nextGroupColor(existing)
	}
	group, err := uc.boardRepo.CreateGroup(ctx, &entities.Group{
		BoardID:   boardID,
		Title:     req.Title,
		Color:     color,
		Position:  len(existing),
		CreatedAt: time.Now(),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create group: %w", err)
	}
	return group.ToResponse(), nil
}

func (uc *BoardUseCase) UpdateGroup(ctx context.Context, actorID, boardID, groupID int, req *entities.UpdateGroupRequest) (*entities.GroupResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	group, err := uc.boardRepo.GetGroup(ctx, groupID)
	if err != nil {
		return nil, fmt.Errorf("group not found: %w", err)
	}
	if group.BoardID != boardID {
		return nil, fmt.Errorf("forbidden")
	}
	if req.Title != nil {
		group.Title = *req.Title
	}
	if req.Color != nil {
		group.Color = *req.Color
	}
	if req.Collapsed != nil {
		group.Collapsed = *req.Collapsed
	}
	updated, err := uc.boardRepo.UpdateGroup(ctx, group)
	if err != nil {
		return nil, fmt.Errorf("failed to update group: %w", err)
	}
	// Reordenação: renumera todos os grupos do board para refletir a nova posição.
	if req.Position != nil {
		if err := uc.reorderGroup(ctx, boardID, groupID, *req.Position); err != nil {
			return nil, err
		}
		moved, err := uc.boardRepo.GetGroup(ctx, groupID)
		if err != nil {
			return nil, fmt.Errorf("group not found: %w", err)
		}
		return moved.ToResponse(), nil
	}
	return updated.ToResponse(), nil
}

// reorderGroup move o grupo para newPos (índice 0-based) dentro do board e
// renumera a posição de todos os irmãos cujo valor mudou.
func (uc *BoardUseCase) reorderGroup(ctx context.Context, boardID, groupID, newPos int) error {
	groups, err := uc.boardRepo.ListGroups(ctx, boardID)
	if err != nil {
		return err
	}
	// Remove o grupo alvo da lista ordenada.
	ordered := make([]*entities.Group, 0, len(groups))
	var target *entities.Group
	for _, g := range groups {
		if g.ID == groupID {
			target = g
			continue
		}
		ordered = append(ordered, g)
	}
	if target == nil {
		return fmt.Errorf("group not found")
	}
	// Clamp do índice de destino e reinserção.
	if newPos < 0 {
		newPos = 0
	}
	if newPos > len(ordered) {
		newPos = len(ordered)
	}
	ordered = append(ordered, nil)
	copy(ordered[newPos+1:], ordered[newPos:])
	ordered[newPos] = target
	// Persiste apenas os grupos cuja posição mudou.
	for i, g := range ordered {
		if g.Position != i {
			g.Position = i
			if _, err := uc.boardRepo.UpdateGroup(ctx, g); err != nil {
				return fmt.Errorf("failed to reorder group: %w", err)
			}
		}
	}
	return nil
}

var defaultStatusOptions = []struct {
	Label    string
	Color    string
	Position int
}{
	{"Trabalhando nisso", "#fdab3d", 0},
	{"Pronto", "#00c875", 1},
	{"Travado", "#e2445c", 2},
	{"Em revisão", "#579bfc", 3},
}

var defaultPriorityOptions = []struct {
	Label    string
	Color    string
	Position int
}{
	{"Crítica", "#e2445c", 0},
	{"Alta", "#fdab3d", 1},
	{"Média", "#579bfc", 2},
	{"Baixa", "#00c875", 3},
}

func (uc *BoardUseCase) CreateColumn(ctx context.Context, actorID, boardID int, req *entities.CreateColumnRequest) (*entities.ColumnResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	existing, err := uc.boardRepo.ListColumns(ctx, boardID)
	if err != nil {
		return nil, err
	}
	settings := "{}"
	if len(req.Settings) > 0 {
		settings = string(req.Settings)
	}
	column, err := uc.boardRepo.CreateColumn(ctx, &entities.Column{
		BoardID:  boardID,
		Title:    req.Title,
		Type:     req.Type,
		Settings: settings,
		Position: len(existing),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create column: %w", err)
	}

	// Semeia opções padrão para colunas do tipo status.
	if req.Type == entities.ColumnStatus {
		for _, opt := range defaultStatusOptions {
			_, _ = uc.boardRepo.CreateStatusOption(ctx, &entities.StatusOption{
				ColumnID: column.ID,
				Label:    opt.Label,
				Color:    opt.Color,
				Position: opt.Position,
			})
		}
	}

	// Semeia opções padrão para colunas do tipo priority.
	if req.Type == entities.ColumnPriority {
		for _, opt := range defaultPriorityOptions {
			_, _ = uc.boardRepo.CreateStatusOption(ctx, &entities.StatusOption{
				ColumnID: column.ID,
				Label:    opt.Label,
				Color:    opt.Color,
				Position: opt.Position,
			})
		}
	}

	return column.ToResponse(), nil
}

func (uc *BoardUseCase) DeleteColumn(ctx context.Context, actorID, boardID, columnID int) error {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return err
	}
	col, err := uc.boardRepo.GetColumn(ctx, columnID)
	if err != nil || col == nil {
		return errors.New("not_found")
	}
	if col.BoardID != boardID {
		return errors.New("forbidden")
	}
	return uc.boardRepo.DeleteColumn(ctx, columnID)
}

func (uc *BoardUseCase) UpdateColumn(ctx context.Context, actorID, boardID, columnID int, req *entities.UpdateColumnRequest) (*entities.ColumnResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	col, err := uc.boardRepo.GetColumn(ctx, columnID)
	if err != nil || col == nil {
		return nil, errors.New("not_found")
	}
	if col.BoardID != boardID {
		return nil, errors.New("forbidden")
	}
	if req.Title != nil {
		col.Title = *req.Title
	}
	if req.Position != nil {
		col.Position = *req.Position
	}
	if len(req.Settings) > 0 {
		col.Settings = string(req.Settings)
	}
	updated, err := uc.boardRepo.UpdateColumn(ctx, col)
	if err != nil {
		return nil, fmt.Errorf("failed to update column: %w", err)
	}
	return updated.ToResponse(), nil
}

// PressButton executa a ação configurada numa coluna do tipo button sobre um
// item (gatilho manual das mesmas ações da engine de automações).
func (uc *BoardUseCase) PressButton(ctx context.Context, actorID, boardID, columnID, itemID int) (*entities.ItemResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	col, err := uc.boardRepo.GetColumn(ctx, columnID)
	if err != nil || col == nil {
		return nil, errors.New("not_found")
	}
	if col.BoardID != boardID || col.Type != entities.ColumnButton {
		return nil, errors.New("forbidden")
	}
	item, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil || item == nil {
		return nil, errors.New("not_found")
	}
	if item.BoardID != boardID {
		return nil, errors.New("forbidden")
	}

	var cfg entities.ButtonSettings
	if col.Settings != "" {
		_ = json.Unmarshal([]byte(col.Settings), &cfg)
	}

	dirty := false
	switch cfg.Action {
	case entities.ActionMoveToGroup:
		if cfg.GroupID > 0 && item.GroupID != cfg.GroupID {
			// Grupo alvo precisa pertencer ao mesmo board.
			if g, _ := uc.boardRepo.GetGroup(ctx, cfg.GroupID); g == nil || g.BoardID != boardID {
				return nil, errors.New("invalid_action_group")
			}
			item.GroupID = cfg.GroupID
			dirty = true
		}
	case entities.ActionSetStatus:
		if cfg.ColumnID > 0 && cfg.Value != "" {
			values := map[string]interface{}{}
			if item.Values != "" {
				_ = json.Unmarshal([]byte(item.Values), &values)
			}
			values[fmt.Sprintf("%d", cfg.ColumnID)] = cfg.Value
			if b, err := json.Marshal(values); err == nil {
				item.Values = string(b)
				dirty = true
			}
		}
	default:
		return nil, errors.New("button_not_configured")
	}

	if !dirty {
		return item.ToResponse(), nil
	}
	item.UpdatedAt = time.Now()
	updated, err := uc.boardRepo.UpdateItem(ctx, item)
	if err != nil {
		return nil, fmt.Errorf("failed to press button: %w", err)
	}
	return updated.ToResponse(), nil
}

// ----- Views -----

func (uc *BoardUseCase) CreateView(ctx context.Context, actorID, boardID int, req *entities.CreateBoardViewRequest) (*entities.BoardViewResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	existing, err := uc.boardRepo.ListViews(ctx, boardID)
	if err != nil {
		return nil, err
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		name = entities.ViewDefaultLabel(req.Type)
	}
	// Formulários nascem ativos e com um token de link público.
	settings := "{}"
	var shareToken *string // NULL para views que não são formulário (evita colisão no índice único)
	if req.Type == entities.ViewForm {
		settings = entities.DefaultFormSettings().Marshal()
		if token, err := utils.GenerateShareToken(); err == nil {
			shareToken = &token
		}
	}
	view, err := uc.boardRepo.CreateView(ctx, &entities.BoardView{
		BoardID:    boardID,
		Type:       req.Type,
		Name:       name,
		Settings:   settings,
		ShareToken: shareToken,
		Position:   len(existing),
		CreatedAt:  time.Now(),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create view: %w", err)
	}
	return view.ToResponse(), nil
}

func (uc *BoardUseCase) UpdateView(ctx context.Context, actorID, boardID, viewID int, req *entities.UpdateBoardViewRequest) (*entities.BoardViewResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	view, err := uc.boardRepo.GetView(ctx, viewID)
	if err != nil || view == nil {
		return nil, errors.New("not_found")
	}
	if view.BoardID != boardID {
		return nil, errors.New("forbidden")
	}
	if req.Name != nil {
		view.Name = *req.Name
	}

	if view.Type == entities.ViewForm {
		// Mescla as configs preservando sempre o hash da senha (que o cliente nunca envia).
		fs := entities.ParseFormSettings(view.Settings)
		if req.Settings != nil {
			incoming := entities.ParseFormSettings(string(*req.Settings))
			incoming.PasswordHash = fs.PasswordHash // ignora qualquer hash vindo do cliente
			fs = incoming
		}
		if req.Password != nil {
			hash, herr := utils.HashPassword(*req.Password)
			if herr != nil {
				return nil, fmt.Errorf("failed to hash password: %w", herr)
			}
			fs.PasswordHash = hash // "" limpa a senha (HashPassword devolve "" para entrada vazia)
		}
		view.Settings = fs.Marshal()
		// Backfill: views de formulário antigas podem não ter token ainda.
		if view.ShareToken == nil || *view.ShareToken == "" {
			if token, terr := utils.GenerateShareToken(); terr == nil {
				view.ShareToken = &token
			}
		}
	} else if req.Settings != nil {
		view.Settings = string(*req.Settings)
	}

	updated, err := uc.boardRepo.UpdateView(ctx, view)
	if err != nil {
		return nil, fmt.Errorf("failed to update view: %w", err)
	}
	return updated.ToResponse(), nil
}

func (uc *BoardUseCase) DeleteView(ctx context.Context, actorID, boardID, viewID int) error {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return err
	}
	view, err := uc.boardRepo.GetView(ctx, viewID)
	if err != nil || view == nil {
		return errors.New("not_found")
	}
	if view.BoardID != boardID {
		return errors.New("forbidden")
	}
	// O board precisa manter ao menos uma view.
	existing, err := uc.boardRepo.ListViews(ctx, boardID)
	if err != nil {
		return err
	}
	if len(existing) <= 1 {
		return errors.New("last_view")
	}
	return uc.boardRepo.DeleteView(ctx, viewID)
}

// ===== Formulário público (sem autenticação) =====

// GetPublicForm devolve a definição do formulário associado a um token de link público.
func (uc *BoardUseCase) GetPublicForm(ctx context.Context, token string) (*entities.PublicFormResponse, error) {
	view, err := uc.boardRepo.GetViewByToken(ctx, token)
	if err != nil {
		return nil, err
	}
	if view == nil || view.Type != entities.ViewForm {
		return nil, errors.New("not_found")
	}
	fs := entities.ParseFormSettings(view.Settings)
	if !fs.IsActive {
		return nil, errors.New("form_inactive")
	}
	board, err := uc.boardRepo.GetBoard(ctx, view.BoardID)
	if err != nil || board == nil {
		return nil, errors.New("not_found")
	}
	columns, err := uc.boardRepo.ListColumns(ctx, board.ID)
	if err != nil {
		return nil, err
	}
	groups, err := uc.boardRepo.ListGroups(ctx, board.ID)
	if err != nil {
		return nil, err
	}

	res := &entities.PublicFormResponse{
		BoardName:    board.Name,
		Title:        fs.Title,
		Description:  fs.Description,
		HasPassword:  fs.PasswordHash != "",
		RequireLogin: fs.RequireLogin,
		IsActive:     true,
		Fields:       []*entities.PublicFormFieldResponse{},
		Groups:       []*entities.PublicFormGroupResponse{},
	}
	// Se a view tem `visible_columns` setado, filtra; senão, mostra todas suportadas.
	visibleSet := map[int]struct{}{}
	hasExplicit := len(fs.VisibleColumns) > 0
	for _, id := range fs.VisibleColumns {
		visibleSet[id] = struct{}{}
	}
	for _, c := range columns {
		if hasExplicit {
			if _, ok := visibleSet[c.ID]; !ok {
				continue
			}
		}
		field := &entities.PublicFormFieldResponse{ColumnID: c.ID, Title: c.Title, Type: c.Type}
		if c.Type == entities.ColumnStatus || c.Type == entities.ColumnPriority || c.Type == entities.ColumnDropdown {
			opts, _ := uc.boardRepo.ListStatusOptions(ctx, c.ID)
			for _, o := range opts {
				if o.Disabled {
					continue
				}
				field.Options = append(field.Options, o.ToResponse())
			}
		}
		res.Fields = append(res.Fields, field)
	}
	for _, g := range groups {
		res.Groups = append(res.Groups, &entities.PublicFormGroupResponse{ID: g.ID, Title: g.Title})
	}
	return res, nil
}

// SubmitPublicForm cria um item a partir de um envio do link público.
// actorID é 0 quando o visitante não está logado (auth opcional na rota).
func (uc *BoardUseCase) SubmitPublicForm(ctx context.Context, actorID int, token string, req *entities.PublicFormSubmitRequest) (*entities.ItemResponse, error) {
	view, err := uc.boardRepo.GetViewByToken(ctx, token)
	if err != nil {
		return nil, err
	}
	if view == nil || view.Type != entities.ViewForm {
		return nil, errors.New("not_found")
	}
	fs := entities.ParseFormSettings(view.Settings)
	if !fs.IsActive {
		return nil, errors.New("form_inactive")
	}
	if fs.PasswordHash != "" {
		if utils.CheckPasswordHash(fs.PasswordHash, req.Password) != nil {
			return nil, errors.New("invalid_password")
		}
	}
	// "Exigir login": só usuários logados pertencentes à conta do board podem enviar.
	if fs.RequireLogin {
		if actorID == 0 {
			return nil, errors.New("login_required")
		}
		acc, accErr := uc.accountID(ctx, actorID)
		if accErr != nil {
			return nil, errors.New("login_required")
		}
		board, bErr := uc.boardRepo.GetBoard(ctx, view.BoardID)
		if bErr != nil || board == nil || board.AccountID != acc {
			return nil, errors.New("login_required")
		}
	}
	// O grupo de destino precisa pertencer ao board deste formulário.
	group, err := uc.boardRepo.GetGroup(ctx, req.GroupID)
	if err != nil || group == nil || group.BoardID != view.BoardID {
		return nil, errors.New("invalid_group")
	}

	// Só aceita valores de colunas suportadas, pertencentes ao board, e visíveis no form.
	values := map[string]interface{}{}
	visibleSet := map[int]struct{}{}
	hasExplicit := len(fs.VisibleColumns) > 0
	for _, id := range fs.VisibleColumns {
		visibleSet[id] = struct{}{}
	}
	for k, v := range req.Values {
		if v == nil {
			continue
		}
		colID, convErr := strconv.Atoi(k)
		if convErr != nil {
			continue
		}
		col, _ := uc.boardRepo.GetColumn(ctx, colID)
		if col == nil || col.BoardID != view.BoardID {
			continue
		}
		if hasExplicit {
			if _, ok := visibleSet[colID]; !ok {
				continue
			}
		}
		values[k] = v
	}
	// Valida os valores por tipo de coluna (mesma regra do app autenticado).
	if len(values) > 0 {
		normalized, vErr := uc.validateValues(ctx, view.BoardID, values)
		if vErr != nil {
			return nil, vErr
		}
		values = normalized
	}
	valuesJSON := "{}"
	if len(values) > 0 {
		if b, mErr := json.Marshal(values); mErr == nil {
			valuesJSON = string(b)
		}
	}

	count, err := uc.boardRepo.CountItemsInGroup(ctx, req.GroupID)
	if err != nil {
		return nil, err
	}
	now := time.Now()
	item, err := uc.boardRepo.CreateItem(ctx, &entities.Item{
		BoardID:   view.BoardID,
		GroupID:   req.GroupID,
		Name:      strings.TrimSpace(req.Name),
		Values:    valuesJSON,
		Position:  int(count),
		CreatedAt: now,
		UpdatedAt: now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create item: %w", err)
	}

	// Eventos: submissão de formulário + item criado.
	if board, bErr := uc.boardRepo.GetBoard(ctx, view.BoardID); bErr == nil && board != nil {
		uc.publishEvent(ctx, &entities.Event{
			AccountID:  board.AccountID,
			BoardID:    view.BoardID,
			ItemID:     item.ID,
			ActorID:    actorID,
			Type:       entities.EventFormSubmitted,
			EntityType: "item",
			EntityID:   item.ID,
			Payload:    eventPayload(map[string]interface{}{"view_id": view.ID, "name": item.Name}),
		})
		uc.publishEvent(ctx, &entities.Event{
			AccountID:  board.AccountID,
			BoardID:    view.BoardID,
			ItemID:     item.ID,
			ActorID:    actorID,
			Type:       entities.EventItemCreated,
			EntityType: "item",
			EntityID:   item.ID,
			Payload:    eventPayload(map[string]interface{}{"name": item.Name, "group_id": item.GroupID, "via": "form"}),
		})
	}

	// As automações reagem aos eventos form_submitted/item_created publicados
	// acima, de forma assíncrona via fila (ver AutomationEngine).
	return item.ToResponse(), nil
}

func (uc *BoardUseCase) DuplicateItem(ctx context.Context, actorID, boardID, itemID int) (*entities.ItemResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	orig, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil || orig == nil {
		return nil, errors.New("not_found")
	}
	if orig.BoardID != boardID {
		return nil, errors.New("forbidden")
	}
	count, err := uc.boardRepo.CountItemsInGroup(ctx, orig.GroupID)
	if err != nil {
		return nil, err
	}
	now := time.Now()
	dup, err := uc.boardRepo.CreateItem(ctx, &entities.Item{
		BoardID:   orig.BoardID,
		GroupID:   orig.GroupID,
		ParentID:  orig.ParentID,
		Name:      orig.Name + " (cópia)",
		Values:    orig.Values,
		Position:  int(count),
		CreatedAt: now,
		UpdatedAt: now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to duplicate item: %w", err)
	}

	uc.logActivity(ctx, &entities.ItemActivity{
		ItemID:   dup.ID,
		BoardID:  dup.BoardID,
		UserID:   actorID,
		Action:   entities.ActivityCreated,
		NewValue: "duplicado de " + orig.Name,
	})

	return dup.ToResponse(), nil
}

// ----- StatusOption CRUD -----

// assertColumnInBoard garante que a coluna existe e pertence ao board informado.
func (uc *BoardUseCase) assertColumnInBoard(ctx context.Context, boardID, columnID int) error {
	col, err := uc.boardRepo.GetColumn(ctx, columnID)
	if err != nil || col == nil {
		return errors.New("not_found")
	}
	if col.BoardID != boardID {
		return errors.New("forbidden")
	}
	return nil
}

func (uc *BoardUseCase) ListStatusOptions(ctx context.Context, actorID, boardID, columnID int) ([]*entities.StatusOptionResponse, error) {
	if _, err := uc.assertBoardAccess(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	if err := uc.assertColumnInBoard(ctx, boardID, columnID); err != nil {
		return nil, err
	}
	list, err := uc.boardRepo.ListStatusOptions(ctx, columnID)
	if err != nil {
		return nil, err
	}
	res := make([]*entities.StatusOptionResponse, 0, len(list))
	for _, o := range list {
		res = append(res, o.ToResponse())
	}
	return res, nil
}

func (uc *BoardUseCase) CreateStatusOption(ctx context.Context, actorID, boardID, columnID int, req *entities.CreateStatusOptionRequest) (*entities.StatusOptionResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	if err := uc.assertColumnInBoard(ctx, boardID, columnID); err != nil {
		return nil, err
	}
	existing, err := uc.boardRepo.ListStatusOptions(ctx, columnID)
	if err != nil {
		return nil, err
	}
	color := req.Color
	if color == "" {
		color = "#c5c7d0"
	}
	pos := len(existing)
	if req.Position != nil {
		pos = *req.Position
	}
	opt, err := uc.boardRepo.CreateStatusOption(ctx, &entities.StatusOption{
		ColumnID: columnID,
		Label:    req.Label,
		Color:    color,
		Position: pos,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create status option: %w", err)
	}
	return opt.ToResponse(), nil
}

func (uc *BoardUseCase) UpdateStatusOption(ctx context.Context, actorID, boardID, columnID, optID int, req *entities.UpdateStatusOptionRequest) (*entities.StatusOptionResponse, error) {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	if err := uc.assertColumnInBoard(ctx, boardID, columnID); err != nil {
		return nil, err
	}
	opt, err := uc.boardRepo.GetStatusOption(ctx, optID)
	if err != nil || opt == nil {
		return nil, errors.New("not_found")
	}
	if opt.ColumnID != columnID {
		return nil, errors.New("forbidden")
	}
	if req.Label != nil {
		opt.Label = *req.Label
	}
	if req.Color != nil {
		opt.Color = *req.Color
	}
	if req.Position != nil {
		opt.Position = *req.Position
	}
	if req.Disabled != nil {
		opt.Disabled = *req.Disabled
	}
	updated, err := uc.boardRepo.UpdateStatusOption(ctx, opt)
	if err != nil {
		return nil, fmt.Errorf("failed to update status option: %w", err)
	}
	return updated.ToResponse(), nil
}

func (uc *BoardUseCase) DeleteStatusOption(ctx context.Context, actorID, boardID, columnID, optID int) error {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return err
	}
	if err := uc.assertColumnInBoard(ctx, boardID, columnID); err != nil {
		return err
	}
	opt, err := uc.boardRepo.GetStatusOption(ctx, optID)
	if err != nil || opt == nil {
		return errors.New("not_found")
	}
	if opt.ColumnID != columnID {
		return errors.New("forbidden")
	}
	return uc.boardRepo.DeleteStatusOption(ctx, optID)
}

func (uc *BoardUseCase) CreateItem(ctx context.Context, actorID, boardID int, req *entities.CreateItemRequest) (*entities.ItemResponse, error) {
	board, err := uc.assertBoardWrite(ctx, actorID, boardID)
	if err != nil {
		return nil, err
	}
	// O grupo de destino precisa pertencer a este board.
	if g, gErr := uc.boardRepo.GetGroup(ctx, req.GroupID); gErr != nil || g == nil || g.BoardID != boardID {
		return nil, errors.New("invalid_group")
	}
	if req.ParentID != 0 {
		parent, err := uc.boardRepo.GetItem(ctx, req.ParentID)
		if err != nil {
			return nil, fmt.Errorf("failed to get parent item: %w", err)
		}
		if parent == nil {
			return nil, fmt.Errorf("parent item not found")
		}
		if parent.BoardID != boardID {
			return nil, errors.New("invalid_parent")
		}
		if parent.ParentID != 0 {
			return nil, fmt.Errorf("não é possível criar subitens de subitens")
		}
	}
	count, err := uc.boardRepo.CountItemsInGroup(ctx, req.GroupID)
	if err != nil {
		return nil, err
	}
	now := time.Now()
	item, err := uc.boardRepo.CreateItem(ctx, &entities.Item{
		BoardID:   boardID,
		GroupID:   req.GroupID,
		ParentID:  req.ParentID,
		Name:      req.Name,
		Values:    "{}",
		Position:  int(count),
		CreatedAt: now,
		UpdatedAt: now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create item: %w", err)
	}

	uc.logActivity(ctx, &entities.ItemActivity{
		ItemID:   item.ID,
		BoardID:  item.BoardID,
		UserID:   actorID,
		Action:   entities.ActivityCreated,
		NewValue: item.Name,
	})

	uc.publishEvent(ctx, &entities.Event{
		AccountID:  board.AccountID,
		BoardID:    boardID,
		ItemID:     item.ID,
		ActorID:    actorID,
		Type:       entities.EventItemCreated,
		EntityType: "item",
		EntityID:   item.ID,
		Payload:    eventPayload(map[string]interface{}{"name": item.Name, "group_id": item.GroupID, "parent_id": item.ParentID}),
	})

	return item.ToResponse(), nil
}

// UpdateItem atualiza o nome e/ou os valores das colunas (merge no JSON existente).
func (uc *BoardUseCase) UpdateItem(ctx context.Context, actorID, itemID int, req *entities.UpdateItemRequest) (*entities.ItemResponse, error) {
	item, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil {
		return nil, fmt.Errorf("failed to get item: %w", err)
	}
	if item == nil {
		return nil, errors.New("not_found")
	}
	board, err := uc.assertBoardWrite(ctx, actorID, item.BoardID)
	if err != nil {
		return nil, err
	}

	// Valida os valores por tipo de coluna antes de gravar.
	if req.Values != nil {
		normalized, vErr := uc.validateValues(ctx, item.BoardID, req.Values)
		if vErr != nil {
			return nil, vErr
		}
		req.Values = normalized
	}

	// Estado anterior (para o histórico).
	oldName := item.Name
	oldValues := map[string]interface{}{}
	if item.Values != "" {
		_ = json.Unmarshal([]byte(item.Values), &oldValues)
	}

	if req.Name != nil {
		item.Name = *req.Name
	}
	if req.Values != nil {
		merged := map[string]interface{}{}
		if item.Values != "" {
			_ = json.Unmarshal([]byte(item.Values), &merged)
		}
		for k, v := range req.Values {
			merged[k] = v
		}
		b, err := json.Marshal(merged)
		if err != nil {
			return nil, fmt.Errorf("failed to marshal values: %w", err)
		}
		item.Values = string(b)
	}
	item.UpdatedAt = time.Now()

	updated, err := uc.boardRepo.UpdateItem(ctx, item)
	if err != nil {
		return nil, fmt.Errorf("failed to update item: %w", err)
	}

	// Histórico: renome do item.
	if req.Name != nil && *req.Name != oldName {
		uc.logActivity(ctx, &entities.ItemActivity{
			ItemID:   updated.ID,
			BoardID:  updated.BoardID,
			UserID:   actorID,
			Action:   entities.ActivityNameChanged,
			Field:    "Nome",
			OldValue: oldName,
			NewValue: *req.Name,
		})
		uc.publishEvent(ctx, &entities.Event{
			AccountID:  board.AccountID,
			BoardID:    updated.BoardID,
			ItemID:     updated.ID,
			ActorID:    actorID,
			Type:       entities.EventItemUpdated,
			EntityType: "item",
			EntityID:   updated.ID,
			Payload:    eventPayload(map[string]interface{}{"field": "name", "old": oldName, "new": *req.Name}),
		})
	}

	// Histórico + evento tipado: uma entrada por coluna efetivamente alterada.
	for k, newVal := range req.Values {
		oldStr := stringifyValue(oldValues[k])
		newStr := stringifyValue(newVal)
		if oldStr == newStr {
			continue
		}
		field := k
		colType := ""
		colID, _ := strconv.Atoi(k)
		if colID > 0 {
			if col, _ := uc.boardRepo.GetColumn(ctx, colID); col != nil {
				field = col.Title
				colType = col.Type
			}
		}
		uc.logActivity(ctx, &entities.ItemActivity{
			ItemID:     updated.ID,
			BoardID:    updated.BoardID,
			UserID:     actorID,
			Action:     entities.ActivityValueChanged,
			Field:      field,
			ColumnType: colType,
			OldValue:   oldStr,
			NewValue:   newStr,
		})

		// Evento semântico por tipo de coluna (base de automações/dashboards).
		evType := entities.EventColumnChanged
		switch colType {
		case entities.ColumnStatus:
			evType = entities.EventStatusChanged
		case entities.ColumnPerson:
			evType = entities.EventAssigneeChanged
		case entities.ColumnDate:
			evType = entities.EventDueDateChanged
		}
		uc.publishEvent(ctx, &entities.Event{
			AccountID:  board.AccountID,
			BoardID:    updated.BoardID,
			ItemID:     updated.ID,
			ActorID:    actorID,
			Type:       evType,
			EntityType: "item",
			EntityID:   updated.ID,
			Payload: eventPayload(map[string]interface{}{
				"column_id": colID, "column_type": colType, "column_title": field,
				"old": oldStr, "new": newStr,
			}),
		})
	}

	// As automações reagem aos eventos publicados acima, de forma assíncrona
	// via fila (ver AutomationEngine).
	return updated.ToResponse(), nil
}

// MoveItem altera grupo e posição de um item (drag-and-drop).
func (uc *BoardUseCase) MoveItem(ctx context.Context, actorID, itemID int, req *entities.MoveItemRequest) (*entities.ItemResponse, error) {
	item, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil {
		return nil, fmt.Errorf("failed to get item: %w", err)
	}
	if item == nil {
		return nil, errors.New("not_found")
	}
	board, err := uc.assertBoardWrite(ctx, actorID, item.BoardID)
	if err != nil {
		return nil, err
	}
	// O grupo de destino precisa pertencer ao board do item.
	if g, gErr := uc.boardRepo.GetGroup(ctx, req.GroupID); gErr != nil || g == nil || g.BoardID != item.BoardID {
		return nil, errors.New("invalid_group")
	}
	oldGroupID := item.GroupID
	item.GroupID = req.GroupID
	item.Position = req.Position
	item.UpdatedAt = time.Now()
	updated, err := uc.boardRepo.UpdateItem(ctx, item)
	if err != nil {
		return nil, fmt.Errorf("failed to move item: %w", err)
	}

	// Histórico: mover de grupo (ignora reordenação dentro do mesmo grupo).
	if req.GroupID != oldGroupID {
		uc.logActivity(ctx, &entities.ItemActivity{
			ItemID:   updated.ID,
			BoardID:  updated.BoardID,
			UserID:   actorID,
			Action:   entities.ActivityMoved,
			Field:    "Grupo",
			OldValue: uc.groupTitle(ctx, oldGroupID),
			NewValue: uc.groupTitle(ctx, req.GroupID),
		})
		uc.publishEvent(ctx, &entities.Event{
			AccountID:  board.AccountID,
			BoardID:    updated.BoardID,
			ItemID:     updated.ID,
			ActorID:    actorID,
			Type:       entities.EventItemMovedGroup,
			EntityType: "item",
			EntityID:   updated.ID,
			Payload:    eventPayload(map[string]interface{}{"old_group_id": oldGroupID, "new_group_id": req.GroupID}),
		})
	}

	return updated.ToResponse(), nil
}

// groupTitle resolve o título de um grupo para o histórico (string vazia se não achar).
func (uc *BoardUseCase) groupTitle(ctx context.Context, groupID int) string {
	if g, _ := uc.boardRepo.GetGroup(ctx, groupID); g != nil {
		return g.Title
	}
	return ""
}

// ----- Automations CRUD -----

// validateAutomationRefs garante que toda referência da regra (colunas,
// grupos, usuários, boards) existe e pertence ao board/conta.
func (uc *BoardUseCase) validateAutomationRefs(
	ctx context.Context,
	board *entities.Board,
	triggerType string,
	tc *entities.TriggerConfigData,
	actionType string,
	ac *entities.ActionConfigData,
) error {
	// --- gatilho ---
	switch triggerType {
	case entities.TriggerStatusChanged, entities.TriggerColumnChanged,
		entities.TriggerDateArrived, entities.TriggerDateOverdue:
		if tc.ColumnID <= 0 {
			return errors.New("invalid_trigger_column")
		}
	}
	if tc.ColumnID > 0 {
		if err := uc.assertColumnInBoard(ctx, board.ID, tc.ColumnID); err != nil {
			return errors.New("invalid_trigger_column")
		}
	}
	if tc.GroupID > 0 {
		if g, err := uc.boardRepo.GetGroup(ctx, tc.GroupID); err != nil || g == nil || g.BoardID != board.ID {
			return errors.New("invalid_trigger_group")
		}
	}

	// --- ação ---
	switch actionType {
	case entities.ActionMoveToGroup:
		if ac.GroupID <= 0 {
			return errors.New("invalid_action_group")
		}
		if g, err := uc.boardRepo.GetGroup(ctx, ac.GroupID); err != nil || g == nil || g.BoardID != board.ID {
			return errors.New("invalid_action_group")
		}
	case entities.ActionSetStatus:
		if ac.ColumnID <= 0 || ac.Value == "" {
			return errors.New("invalid_action_value")
		}
		if err := uc.assertColumnInBoard(ctx, board.ID, ac.ColumnID); err != nil {
			return errors.New("invalid_action_column")
		}
		// O rótulo precisa existir entre as opções da coluna.
		opts, err := uc.boardRepo.ListStatusOptions(ctx, ac.ColumnID)
		if err != nil {
			return err
		}
		found := false
		for _, o := range opts {
			if o.Label == ac.Value {
				found = true
				break
			}
		}
		if !found {
			return errors.New("invalid_action_value")
		}
	case entities.ActionAssignPerson:
		if ac.ColumnID <= 0 || ac.UserID <= 0 {
			return errors.New("invalid_action_value")
		}
		if err := uc.assertColumnInBoard(ctx, board.ID, ac.ColumnID); err != nil {
			return errors.New("invalid_action_column")
		}
		if u, err := uc.userRepo.GetByID(ctx, ac.UserID); err != nil || u == nil || u.AccountID != board.AccountID {
			return errors.New("invalid_action_user")
		}
	case entities.ActionSetDate:
		if ac.ColumnID <= 0 {
			return errors.New("invalid_action_column")
		}
		if err := uc.assertColumnInBoard(ctx, board.ID, ac.ColumnID); err != nil {
			return errors.New("invalid_action_column")
		}
	case entities.ActionNotifyUser:
		if ac.UserID <= 0 && !ac.NotifyAssignee {
			return errors.New("invalid_action_user")
		}
		if ac.UserID > 0 {
			if u, err := uc.userRepo.GetByID(ctx, ac.UserID); err != nil || u == nil || u.AccountID != board.AccountID {
				return errors.New("invalid_action_user")
			}
		}
	case entities.ActionCreateItemBoard:
		if ac.BoardID <= 0 {
			return errors.New("invalid_action_board")
		}
		dst, err := uc.boardRepo.GetBoard(ctx, ac.BoardID)
		if err != nil || dst == nil || dst.AccountID != board.AccountID {
			return errors.New("invalid_action_board")
		}
		if ac.GroupID > 0 {
			if g, gErr := uc.boardRepo.GetGroup(ctx, ac.GroupID); gErr != nil || g == nil || g.BoardID != dst.ID {
				return errors.New("invalid_action_group")
			}
		}
	}
	return nil
}

func marshalConfig(v interface{}) string {
	if v == nil {
		return "{}"
	}
	if b, err := json.Marshal(v); err == nil {
		return string(b)
	}
	return "{}"
}

func (uc *BoardUseCase) CreateAutomation(ctx context.Context, actorID, boardID int, req *entities.CreateAutomationRequest) (*entities.AutomationResponse, error) {
	board, err := uc.assertBoardWrite(ctx, actorID, boardID)
	if err != nil {
		return nil, err
	}
	// Guardrail: limite de automações por board.
	count, err := uc.automationRepo.CountByBoard(ctx, boardID)
	if err != nil {
		return nil, err
	}
	if count >= entities.MaxAutomationsPerBoard {
		return nil, errors.New("automation_limit")
	}

	tc := req.TriggerConfig
	if tc == nil {
		tc = &entities.TriggerConfigData{}
	}
	ac := req.ActionConfig
	if ac == nil {
		ac = &entities.ActionConfigData{}
	}
	if err := uc.validateAutomationRefs(ctx, board, req.TriggerType, tc, req.ActionType, ac); err != nil {
		return nil, err
	}

	now := time.Now()
	a, err := uc.automationRepo.Create(ctx, &entities.Automation{
		BoardID:       boardID,
		Name:          strings.TrimSpace(req.Name),
		Enabled:       true,
		TriggerType:   req.TriggerType,
		TriggerConfig: marshalConfig(tc),
		ActionType:    req.ActionType,
		ActionConfig:  marshalConfig(ac),
		CreatedBy:     actorID,
		CreatedAt:     now,
		UpdatedAt:     now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create automation: %w", err)
	}
	return a.ToResponse(), nil
}

// UpdateAutomation edita a regra (inclui ligar/desligar via Enabled).
func (uc *BoardUseCase) UpdateAutomation(ctx context.Context, actorID, boardID, automationID int, req *entities.UpdateAutomationRequest) (*entities.AutomationResponse, error) {
	board, err := uc.assertBoardWrite(ctx, actorID, boardID)
	if err != nil {
		return nil, err
	}
	a, err := uc.automationRepo.GetByID(ctx, automationID)
	if err != nil || a == nil {
		return nil, errors.New("not_found")
	}
	if a.BoardID != boardID {
		return nil, errors.New("forbidden")
	}

	if req.Name != nil {
		a.Name = strings.TrimSpace(*req.Name)
	}
	if req.Enabled != nil {
		a.Enabled = *req.Enabled
	}
	if req.TriggerType != nil {
		a.TriggerType = *req.TriggerType
	}
	if req.TriggerConfig != nil {
		a.TriggerConfig = marshalConfig(req.TriggerConfig)
	}
	if req.ActionType != nil {
		a.ActionType = *req.ActionType
	}
	if req.ActionConfig != nil {
		a.ActionConfig = marshalConfig(req.ActionConfig)
	}

	// Revalida o conjunto final (gatilho + ação) após o merge.
	var tc entities.TriggerConfigData
	_ = json.Unmarshal([]byte(a.TriggerConfig), &tc)
	var ac entities.ActionConfigData
	_ = json.Unmarshal([]byte(a.ActionConfig), &ac)
	if err := uc.validateAutomationRefs(ctx, board, a.TriggerType, &tc, a.ActionType, &ac); err != nil {
		return nil, err
	}

	updated, err := uc.automationRepo.Update(ctx, a)
	if err != nil {
		return nil, fmt.Errorf("failed to update automation: %w", err)
	}
	return updated.ToResponse(), nil
}

// ListAutomationRuns devolve o log de execuções de uma automação.
func (uc *BoardUseCase) ListAutomationRuns(ctx context.Context, actorID, boardID, automationID, limit int) ([]*entities.AutomationRunResponse, error) {
	if _, err := uc.assertBoardAccess(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	a, err := uc.automationRepo.GetByID(ctx, automationID)
	if err != nil || a == nil {
		return nil, errors.New("not_found")
	}
	if a.BoardID != boardID {
		return nil, errors.New("forbidden")
	}
	runs, err := uc.automationRepo.ListRuns(ctx, automationID, limit)
	if err != nil {
		return nil, err
	}
	res := make([]*entities.AutomationRunResponse, 0, len(runs))
	for _, r := range runs {
		res = append(res, r.ToResponse())
	}
	return res, nil
}

func (uc *BoardUseCase) ListAutomations(ctx context.Context, actorID, boardID int) ([]*entities.AutomationResponse, error) {
	if _, err := uc.assertBoardAccess(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	list, err := uc.automationRepo.ListByBoard(ctx, boardID)
	if err != nil {
		return nil, err
	}
	res := make([]*entities.AutomationResponse, 0, len(list))
	for _, a := range list {
		res = append(res, a.ToResponse())
	}
	return res, nil
}

func (uc *BoardUseCase) DeleteAutomation(ctx context.Context, actorID, boardID, automationID int) error {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return err
	}
	a, err := uc.automationRepo.GetByID(ctx, automationID)
	if err != nil || a == nil {
		return errors.New("not_found")
	}
	if a.BoardID != boardID {
		return errors.New("forbidden")
	}
	return uc.automationRepo.Delete(ctx, automationID)
}

func (uc *BoardUseCase) DeleteItem(ctx context.Context, actorID, itemID int) error {
	item, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil {
		return fmt.Errorf("failed to get item: %w", err)
	}
	if item == nil {
		return errors.New("not_found")
	}
	board, err := uc.assertBoardWrite(ctx, actorID, item.BoardID)
	if err != nil {
		return err
	}
	if err := uc.boardRepo.DeleteItem(ctx, itemID); err != nil {
		return err
	}
	uc.publishEvent(ctx, &entities.Event{
		AccountID:  board.AccountID,
		BoardID:    item.BoardID,
		ItemID:     item.ID,
		ActorID:    actorID,
		Type:       entities.EventItemDeleted,
		EntityType: "item",
		EntityID:   item.ID,
		Payload:    eventPayload(map[string]interface{}{"name": item.Name, "group_id": item.GroupID}),
	})
	return nil
}

// SetItemArchived arquiva/restaura um item (soft delete).
func (uc *BoardUseCase) SetItemArchived(ctx context.Context, actorID, boardID, itemID int, archived bool) error {
	board, err := uc.assertBoardWrite(ctx, actorID, boardID)
	if err != nil {
		return err
	}
	item, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil || item == nil {
		return errors.New("not_found")
	}
	if item.BoardID != boardID {
		return errors.New("forbidden")
	}
	if archived {
		now := time.Now()
		item.ArchivedAt = &now
	} else {
		item.ArchivedAt = nil
	}
	item.UpdatedAt = time.Now()
	if _, err := uc.boardRepo.UpdateItem(ctx, item); err != nil {
		return fmt.Errorf("failed to archive item: %w", err)
	}
	action := "item arquivado"
	if !archived {
		action = "item restaurado"
	}
	uc.logActivity(ctx, &entities.ItemActivity{
		ItemID:   item.ID,
		BoardID:  item.BoardID,
		UserID:   actorID,
		Action:   entities.ActivityValueChanged,
		Field:    "Arquivamento",
		NewValue: action,
	})
	uc.publishEvent(ctx, &entities.Event{
		AccountID:  board.AccountID,
		BoardID:    boardID,
		ItemID:     item.ID,
		ActorID:    actorID,
		Type:       entities.EventItemUpdated,
		EntityType: "item",
		EntityID:   item.ID,
		Payload:    eventPayload(map[string]interface{}{"field": "archived", "new": archived}),
	})
	return nil
}

// ListArchivedItems lista os itens arquivados de um board.
func (uc *BoardUseCase) ListArchivedItems(ctx context.Context, actorID, boardID int) ([]*entities.ItemResponse, error) {
	if _, err := uc.assertBoardAccess(ctx, actorID, boardID); err != nil {
		return nil, err
	}
	items, err := uc.boardRepo.ListArchivedItems(ctx, boardID)
	if err != nil {
		return nil, err
	}
	res := make([]*entities.ItemResponse, 0, len(items))
	for _, it := range items {
		res = append(res, it.ToResponse())
	}
	return res, nil
}

// SetBoardArchived arquiva/restaura um board. Requer papel de gestão.
func (uc *BoardUseCase) SetBoardArchived(ctx context.Context, actorID, boardID int, archived bool) error {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil || actor == nil {
		return errors.New("unauthorized")
	}
	if !canManageBoards(ctx, actor) {
		return errors.New("forbidden")
	}
	board, err := uc.boardRepo.GetBoard(ctx, boardID)
	if err != nil || board == nil || board.AccountID != actor.AccountID {
		return errors.New("not_found")
	}
	if archived {
		now := time.Now()
		board.ArchivedAt = &now
	} else {
		board.ArchivedAt = nil
	}
	board.UpdatedAt = time.Now()
	if _, err := uc.boardRepo.UpdateBoard(ctx, board); err != nil {
		return fmt.Errorf("failed to archive board: %w", err)
	}
	return nil
}

// ListArchivedBoards lista os boards arquivados da conta.
func (uc *BoardUseCase) ListArchivedBoards(ctx context.Context, actorID int) ([]*entities.BoardResponse, error) {
	accountID, err := uc.accountID(ctx, actorID)
	if err != nil {
		return nil, err
	}
	boards, err := uc.boardRepo.ListArchivedBoardsByAccount(ctx, accountID)
	if err != nil {
		return nil, err
	}
	res := make([]*entities.BoardResponse, 0, len(boards))
	for _, b := range boards {
		res = append(res, b.ToResponse())
	}
	return res, nil
}

func (uc *BoardUseCase) DeleteGroup(ctx context.Context, actorID, boardID, groupID int) error {
	if _, err := uc.assertBoardWrite(ctx, actorID, boardID); err != nil {
		return err
	}
	group, err := uc.boardRepo.GetGroup(ctx, groupID)
	if err != nil || group == nil {
		return errors.New("not_found")
	}
	if group.BoardID != boardID {
		return errors.New("forbidden")
	}
	return uc.boardRepo.DeleteGroup(ctx, groupID)
}
