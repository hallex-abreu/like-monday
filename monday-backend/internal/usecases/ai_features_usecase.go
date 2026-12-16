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
	"friday/internal/interfaces"
)

// AIFeaturesUseCase implementa as features de IA do MVP:
//   - criar board por prompt (gera grupos, colunas e status);
//   - resumo executivo de board (riscos, atrasos, próximos passos);
//   - rascunho de automação por linguagem natural;
//   - triagem de formulários (preenche colunas de IA na submissão, via fila).
type AIFeaturesUseCase struct {
	aiUC       *AIUseCase
	aiSettings *AISettingsUseCase
	provider   interfaces.AIProviderInterface
	userRepo   interfaces.UserRepositoryInterface
	boardRepo  interfaces.BoardRepositoryInterface
	wsRepo     interfaces.WorkspaceRepositoryInterface
	jobRepo    interfaces.JobRepositoryInterface
	logger     interfaces.LoggerInterface
}

func NewAIFeaturesUseCase(
	aiUC *AIUseCase,
	aiSettings *AISettingsUseCase,
	provider interfaces.AIProviderInterface,
	userRepo interfaces.UserRepositoryInterface,
	boardRepo interfaces.BoardRepositoryInterface,
	wsRepo interfaces.WorkspaceRepositoryInterface,
	jobRepo interfaces.JobRepositoryInterface,
	logger interfaces.LoggerInterface,
) *AIFeaturesUseCase {
	return &AIFeaturesUseCase{
		aiUC:       aiUC,
		aiSettings: aiSettings,
		provider:   provider,
		userRepo:   userRepo,
		boardRepo:  boardRepo,
		wsRepo:     wsRepo,
		jobRepo:    jobRepo,
		logger:     logger,
	}
}

// stripJSONFences remove cercas de markdown que os LLMs costumam devolver.
func stripJSONFences(s string) string {
	s = strings.TrimSpace(s)
	s = strings.TrimPrefix(s, "```json")
	s = strings.TrimPrefix(s, "```")
	s = strings.TrimSuffix(s, "```")
	s = strings.TrimSpace(s)
	// Recorta do primeiro { ao último } (tolerância a texto em volta).
	if i := strings.Index(s, "{"); i >= 0 {
		if j := strings.LastIndex(s, "}"); j > i {
			s = s[i : j+1]
		}
	}
	return s
}

// ----- 1) Criar board por prompt -----

type aiBoardSpec struct {
	Name    string   `json:"name"`
	Groups  []string `json:"groups"`
	Columns []struct {
		Title   string `json:"title"`
		Type    string `json:"type"`
		Options []struct {
			Label string `json:"label"`
			Color string `json:"color"`
		} `json:"options"`
	} `json:"columns"`
}

// tipos que a IA pode gerar (subset seguro dos tipos suportados).
var aiAllowedColumnTypes = map[string]bool{
	entities.ColumnStatus: true, entities.ColumnPerson: true, entities.ColumnDate: true,
	entities.ColumnText: true, entities.ColumnLongText: true, entities.ColumnNumber: true,
	entities.ColumnDropdown: true, entities.ColumnTimeline: true, entities.ColumnLink: true,
	entities.ColumnEmail: true, entities.ColumnPhone: true, entities.ColumnPriority: true,
	entities.ColumnConfirmation: true,
}

const aiBoardPromptTemplate = `Você monta estruturas de quadros (boards) de gestão de trabalho.
A partir do pedido do usuário, responda APENAS com JSON válido (sem markdown, sem comentários) neste formato:
{"name":"nome do board","groups":["grupo 1","grupo 2"],"columns":[{"title":"Status","type":"status","options":[{"label":"Novo","color":"#579bfc"}]},{"title":"Responsável","type":"person"},{"title":"Prazo","type":"date"}]}

Regras:
- tipos permitidos: status, person, date, text, long_text, number, dropdown, timeline, link, email, phone, priority, confirmation
- no máximo 10 colunas e 6 grupos; inclua sempre ao menos uma coluna status, uma person e uma date
- "options" só para colunas status/priority/dropdown (3 a 6 opções, cores hex)
- nomes em português

Pedido do usuário: %s`

// GenerateBoard cria um board completo a partir de um prompt.
func (uc *AIFeaturesUseCase) GenerateBoard(ctx context.Context, actorID, workspaceID int, prompt string) (*entities.BoardResponse, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil || actor == nil {
		return nil, errors.New("unauthorized")
	}
	if !canManageBoards(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	ws, err := uc.wsRepo.GetByID(ctx, workspaceID)
	if err != nil || ws == nil || ws.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}

	raw, err := uc.aiUC.Generate(ctx, actorID, fmt.Sprintf(aiBoardPromptTemplate, prompt))
	if err != nil {
		return nil, err
	}
	var spec aiBoardSpec
	if err := json.Unmarshal([]byte(stripJSONFences(raw)), &spec); err != nil {
		return nil, errors.New("a IA devolveu um formato inesperado; tente reformular o pedido")
	}
	if strings.TrimSpace(spec.Name) == "" || len(spec.Columns) == 0 {
		return nil, errors.New("a IA não gerou uma estrutura válida; tente reformular o pedido")
	}

	// Sanitiza a spec: tipos permitidos e limites.
	if len(spec.Columns) > 10 {
		spec.Columns = spec.Columns[:10]
	}
	if len(spec.Groups) > 6 {
		spec.Groups = spec.Groups[:6]
	}
	if len(spec.Groups) == 0 {
		spec.Groups = []string{"Novo grupo"}
	}

	now := time.Now()
	board, err := uc.boardRepo.CreateBoard(ctx, &entities.Board{
		WorkspaceID: workspaceID,
		AccountID:   actor.AccountID,
		Name:        strings.TrimSpace(spec.Name),
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create board: %w", err)
	}

	pos := 0
	for _, c := range spec.Columns {
		colType := strings.TrimSpace(c.Type)
		if !aiAllowedColumnTypes[colType] || strings.TrimSpace(c.Title) == "" {
			continue
		}
		col, cErr := uc.boardRepo.CreateColumn(ctx, &entities.Column{
			BoardID:  board.ID,
			Title:    strings.TrimSpace(c.Title),
			Type:     colType,
			Settings: "{}",
			Position: pos,
		})
		if cErr != nil {
			continue
		}
		pos++
		if colType == entities.ColumnStatus || colType == entities.ColumnPriority || colType == entities.ColumnDropdown {
			opts := c.Options
			for i, o := range opts {
				if i >= 8 || strings.TrimSpace(o.Label) == "" {
					break
				}
				color := o.Color
				if !strings.HasPrefix(color, "#") || len(color) != 7 {
					color = "#579bfc"
				}
				_, _ = uc.boardRepo.CreateStatusOption(ctx, &entities.StatusOption{
					ColumnID: col.ID,
					Label:    strings.TrimSpace(o.Label),
					Color:    color,
					Position: i,
				})
			}
		}
	}

	for i, g := range spec.Groups {
		title := strings.TrimSpace(g)
		if title == "" {
			continue
		}
		_, _ = uc.boardRepo.CreateGroup(ctx, &entities.Group{
			BoardID:   board.ID,
			Title:     title,
			Color:     "#6161ff",
			Position:  i,
			CreatedAt: now,
		})
	}

	_, _ = uc.boardRepo.CreateView(ctx, &entities.BoardView{
		BoardID:   board.ID,
		Type:      entities.ViewTable,
		Name:      entities.ViewDefaultLabel(entities.ViewTable),
		Settings:  "{}",
		Position:  0,
		CreatedAt: now,
	})

	return board.ToResponse(), nil
}

// ----- 2) Resumo executivo de board -----

// SummarizeBoard agrega os dados do board e pede à IA um resumo com riscos,
// atrasos e próximos passos. Não altera dados.
func (uc *AIFeaturesUseCase) SummarizeBoard(ctx context.Context, actorID, boardID int) (string, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil || actor == nil {
		return "", errors.New("unauthorized")
	}
	board, err := uc.boardRepo.GetBoard(ctx, boardID)
	if err != nil || board == nil || board.AccountID != actor.AccountID {
		return "", errors.New("not_found")
	}
	columns, err := uc.boardRepo.ListColumns(ctx, boardID)
	if err != nil {
		return "", err
	}
	items, err := uc.boardRepo.ListItems(ctx, boardID)
	if err != nil {
		return "", err
	}
	groups, _ := uc.boardRepo.ListGroups(ctx, boardID)

	// Agregação local (a IA recebe números, não os dados brutos — menos PII).
	var statusCol, dateCol, personCol *entities.Column
	for _, c := range columns {
		switch c.Type {
		case entities.ColumnStatus:
			if statusCol == nil {
				statusCol = c
			}
		case entities.ColumnDate:
			if dateCol == nil {
				dateCol = c
			}
		case entities.ColumnPerson:
			if personCol == nil {
				personCol = c
			}
		}
	}

	statusCount := map[string]int{}
	assigneeCount := map[string]int{}
	overdue := 0
	dueSoon := 0
	noStatus := 0
	today := time.Now().Truncate(24 * time.Hour)

	memberNames := map[string]string{}
	if members, mErr := uc.userRepo.ListByAccount(ctx, actor.AccountID); mErr == nil {
		for _, m := range members {
			memberNames[strconv.Itoa(m.ID)] = m.Name
		}
	}

	for _, it := range items {
		if it.ParentID != 0 {
			continue // subitens fora do resumo
		}
		values := map[string]interface{}{}
		if it.Values != "" {
			_ = json.Unmarshal([]byte(it.Values), &values)
		}
		if statusCol != nil {
			if s, ok := values[strconv.Itoa(statusCol.ID)].(string); ok && s != "" {
				statusCount[s]++
			} else {
				noStatus++
			}
		}
		if dateCol != nil {
			if s, ok := values[strconv.Itoa(dateCol.ID)].(string); ok && s != "" {
				if d, dErr := time.ParseInLocation("2006-01-02", s, time.Local); dErr == nil {
					if d.Before(today) {
						overdue++
					} else if d.Before(today.AddDate(0, 0, 8)) {
						dueSoon++
					}
				}
			}
		}
		if personCol != nil {
			raw := values[strconv.Itoa(personCol.ID)]
			switch v := raw.(type) {
			case string:
				if name, ok := memberNames[v]; ok {
					assigneeCount[name]++
				}
			case []interface{}:
				for _, p := range v {
					if s, ok := p.(string); ok {
						if name, exists := memberNames[s]; exists {
							assigneeCount[name]++
						}
					}
				}
			}
		}
	}

	stats := map[string]interface{}{
		"board":               board.Name,
		"total_itens":         len(items),
		"grupos":              len(groups),
		"itens_por_status":    statusCount,
		"itens_sem_status":    noStatus,
		"itens_atrasados":     overdue,
		"vencem_em_7_dias":    dueSoon,
		"itens_por_pessoa":    assigneeCount,
	}
	statsJSON, _ := json.Marshal(stats)

	prompt := fmt.Sprintf(`Você é um analista de gestão. Com base nas métricas agregadas do quadro abaixo, escreva um resumo executivo curto em português (máx. 200 palavras) com 3 seções: **Situação geral**, **Riscos e atrasos**, **Próximos passos sugeridos**. Seja direto e acionável.

Métricas: %s`, string(statsJSON))

	return uc.aiUC.Generate(ctx, actorID, prompt)
}

// ----- 3) Rascunho de automação por linguagem natural -----

const aiAutomationPromptTemplate = `Você converte pedidos em regras de automação de um board.
Responda APENAS com JSON válido neste formato:
{"name":"nome curto da regra","trigger_type":"...","trigger_config":{...},"action_type":"...","action_config":{...}}

trigger_type permitidos e suas configs:
- status_changed: {"column_id":N,"label":"opcional"}
- item_created: {}
- assignee_changed: {}
- column_changed: {"column_id":N}
- form_submitted: {}
- item_moved_group: {"group_id":N opcional}
- date_arrived: {"column_id":N,"days_before":N}
- date_overdue: {"column_id":N}

action_type permitidos e suas configs:
- move_to_group: {"group_id":N}
- set_status: {"column_id":N,"value":"rótulo existente"}
- notify_user: {"user_id":N} ou {"notify_assignee":true} (+ "message" opcional)
- assign_person: {"column_id":N,"user_id":N}
- set_date: {"column_id":N,"days_from_now":N}
- archive_item: {}
- create_subitem: {"name":"..."}
- add_comment: {"message":"..."}

Contexto do board (use apenas estes IDs):
%s

Pedido do usuário: %s`

// AutomationDraft é o rascunho devolvido ao front (o usuário confirma antes de criar).
type AutomationDraft struct {
	Name          string                        `json:"name"`
	TriggerType   string                        `json:"trigger_type"`
	TriggerConfig *entities.TriggerConfigData   `json:"trigger_config"`
	ActionType    string                        `json:"action_type"`
	ActionConfig  *entities.ActionConfigData    `json:"action_config"`
}

var aiAllowedTriggers = map[string]bool{
	entities.TriggerStatusChanged: true, entities.TriggerItemCreated: true,
	entities.TriggerAssigneeChanged: true, entities.TriggerColumnChanged: true,
	entities.TriggerFormSubmitted: true, entities.TriggerItemMovedGroup: true,
	entities.TriggerDateArrived: true, entities.TriggerDateOverdue: true,
}

var aiAllowedActions = map[string]bool{
	entities.ActionMoveToGroup: true, entities.ActionSetStatus: true,
	entities.ActionNotifyUser: true, entities.ActionAssignPerson: true,
	entities.ActionSetDate: true, entities.ActionArchiveItem: true,
	entities.ActionCreateSubitem: true, entities.ActionAddComment: true,
}

// ----- 4) Triagem de formulários -----

// OnEvent é registrado como listener do publisher: quando um formulário é
// enviado e o board tem colunas de IA, enfileira a triagem.
func (uc *AIFeaturesUseCase) OnEvent(ctx context.Context, ev *entities.Event) {
	if ev.Type != entities.EventFormSubmitted || uc.jobRepo == nil {
		return
	}
	columns, err := uc.boardRepo.ListColumns(ctx, ev.BoardID)
	if err != nil {
		return
	}
	hasAI := false
	for _, c := range columns {
		if c.Type == entities.ColumnAI {
			hasAI = true
			break
		}
	}
	if !hasAI {
		return
	}
	payload, err := json.Marshal(map[string]int{
		"item_id": ev.ItemID, "board_id": ev.BoardID, "account_id": ev.AccountID,
	})
	if err != nil {
		return
	}
	_, _ = uc.jobRepo.Enqueue(ctx, &entities.Job{Type: entities.JobAITriage, Payload: string(payload)})
}

// HandleAITriage preenche as colunas de IA de um item recém-chegado via
// formulário (classificação, prioridade, sentimento...).
func (uc *AIFeaturesUseCase) HandleAITriage(ctx context.Context, payload string) error {
	var p struct {
		ItemID    int `json:"item_id"`
		BoardID   int `json:"board_id"`
		AccountID int `json:"account_id"`
	}
	if err := json.Unmarshal([]byte(payload), &p); err != nil {
		return fmt.Errorf("invalid ai_triage payload: %w", err)
	}
	providerName, apiKey, model, err := uc.aiSettings.ResolveActiveKey(ctx, p.AccountID)
	if err != nil || providerName == "" || apiKey == "" {
		return nil // conta sem IA configurada: triagem silenciosamente desativada
	}
	item, err := uc.boardRepo.GetItem(ctx, p.ItemID)
	if err != nil {
		return err
	}
	if item == nil || item.BoardID != p.BoardID {
		return nil
	}
	columns, err := uc.boardRepo.ListColumns(ctx, p.BoardID)
	if err != nil {
		return err
	}

	values := map[string]interface{}{}
	if item.Values != "" {
		_ = json.Unmarshal([]byte(item.Values), &values)
	}

	// Contexto textual do item para a IA (nome + campos de texto).
	var itemCtx strings.Builder
	fmt.Fprintf(&itemCtx, "Título: %s\n", item.Name)
	for _, c := range columns {
		if c.Type != entities.ColumnText && c.Type != entities.ColumnLongText && c.Type != entities.ColumnEmail {
			continue
		}
		if s, ok := values[strconv.Itoa(c.ID)].(string); ok && s != "" {
			fmt.Fprintf(&itemCtx, "%s: %s\n", c.Title, s)
		}
	}

	dirty := false
	for _, c := range columns {
		if c.Type != entities.ColumnAI {
			continue
		}
		// Só preenche colunas de IA ainda vazias.
		if s, ok := values[strconv.Itoa(c.ID)].(string); ok && s != "" {
			continue
		}
		var settings struct {
			Action string `json:"action"`
			Prompt string `json:"prompt"`
		}
		if c.Settings != "" {
			_ = json.Unmarshal([]byte(c.Settings), &settings)
		}
		var ask string
		switch settings.Action {
		case "prioritize":
			ask = "Classifique a prioridade desta solicitação. Responda com UMA palavra: Alta, Média ou Baixa."
		case "assign_labels":
			ask = "Classifique esta solicitação em UMA categoria curta (1 a 3 palavras)."
		case "sentiment":
			ask = "Qual o sentimento desta solicitação? Responda com UMA palavra: Positivo, Neutro ou Negativo."
		case "summarize":
			ask = "Resuma esta solicitação em uma frase."
		case "custom_prompt", "write", "extract_info":
			if settings.Prompt == "" {
				continue
			}
			ask = settings.Prompt
		default:
			continue
		}
		prompt := fmt.Sprintf("%s\n\nDados da solicitação:\n%s\nResponda de forma direta, sem explicações.", ask, itemCtx.String())
		out, gErr := uc.provider.Generate(ctx, providerName, apiKey, model, prompt)
		if gErr != nil {
			uc.logger.Error("ai triage generation failed", map[string]interface{}{"column_id": c.ID, "error": gErr.Error()})
			continue
		}
		values[strconv.Itoa(c.ID)] = strings.TrimSpace(out)
		dirty = true
	}

	if !dirty {
		return nil
	}
	b, err := json.Marshal(values)
	if err != nil {
		return err
	}
	item.Values = string(b)
	item.UpdatedAt = time.Now()
	_, err = uc.boardRepo.UpdateItem(ctx, item)
	return err
}

// AutomationFromPrompt gera um rascunho de automação a partir do pedido em
// linguagem natural. NÃO cria a regra — o front confirma e usa o endpoint normal.
func (uc *AIFeaturesUseCase) AutomationFromPrompt(ctx context.Context, actorID, boardID int, prompt string) (*AutomationDraft, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil || actor == nil {
		return nil, errors.New("unauthorized")
	}
	board, err := uc.boardRepo.GetBoard(ctx, boardID)
	if err != nil || board == nil || board.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}

	// Contexto: colunas (com opções de status), grupos e membros.
	columns, _ := uc.boardRepo.ListColumns(ctx, boardID)
	groups, _ := uc.boardRepo.ListGroups(ctx, boardID)
	members, _ := uc.userRepo.ListByAccount(ctx, actor.AccountID)

	var b strings.Builder
	b.WriteString("Colunas:\n")
	for _, c := range columns {
		fmt.Fprintf(&b, "- id=%d título=%q tipo=%s", c.ID, c.Title, c.Type)
		if c.Type == entities.ColumnStatus || c.Type == entities.ColumnPriority {
			if opts, oErr := uc.boardRepo.ListStatusOptions(ctx, c.ID); oErr == nil {
				labels := make([]string, 0, len(opts))
				for _, o := range opts {
					labels = append(labels, o.Label)
				}
				fmt.Fprintf(&b, " opções=%s", strings.Join(labels, ", "))
			}
		}
		b.WriteString("\n")
	}
	b.WriteString("Grupos:\n")
	for _, g := range groups {
		fmt.Fprintf(&b, "- id=%d título=%q\n", g.ID, g.Title)
	}
	b.WriteString("Pessoas:\n")
	for _, m := range members {
		fmt.Fprintf(&b, "- id=%d nome=%q\n", m.ID, m.Name)
	}

	raw, err := uc.aiUC.Generate(ctx, actorID, fmt.Sprintf(aiAutomationPromptTemplate, b.String(), prompt))
	if err != nil {
		return nil, err
	}
	var draft AutomationDraft
	if err := json.Unmarshal([]byte(stripJSONFences(raw)), &draft); err != nil {
		return nil, errors.New("a IA devolveu um formato inesperado; tente reformular o pedido")
	}
	if !aiAllowedTriggers[draft.TriggerType] || !aiAllowedActions[draft.ActionType] {
		return nil, errors.New("a IA sugeriu uma regra não suportada; tente reformular o pedido")
	}
	return &draft, nil
}
