package usecases

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

// AutomationEngine liga eventos a automações:
//
//	evento → OnEvent (listener do publisher) → job automation_run → HandleAutomationRun
//	scheduler (ticker) → gatilhos de data → job automation_run
//
// Regras de segurança (guardrails do PRD):
//   - mudanças feitas por automação NÃO publicam novos eventos de automação
//     (sem encadeamento => sem loop infinito);
//   - toda execução grava um AutomationRun (sucesso ou falha);
//   - erros de execução não derrubam a mutação que originou o evento.
type AutomationEngine struct {
	automationRepo   interfaces.AutomationRepositoryInterface
	boardRepo        interfaces.BoardRepositoryInterface
	userRepo         interfaces.UserRepositoryInterface
	notificationRepo interfaces.NotificationRepositoryInterface
	updateRepo       interfaces.ItemUpdateRepositoryInterface
	activityRepo     interfaces.ItemActivityRepositoryInterface
	jobRepo          interfaces.JobRepositoryInterface
	logger           interfaces.LoggerInterface
}

func NewAutomationEngine(
	automationRepo interfaces.AutomationRepositoryInterface,
	boardRepo interfaces.BoardRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
	notificationRepo interfaces.NotificationRepositoryInterface,
	updateRepo interfaces.ItemUpdateRepositoryInterface,
	activityRepo interfaces.ItemActivityRepositoryInterface,
	jobRepo interfaces.JobRepositoryInterface,
	logger interfaces.LoggerInterface,
) *AutomationEngine {
	return &AutomationEngine{
		automationRepo:   automationRepo,
		boardRepo:        boardRepo,
		userRepo:         userRepo,
		notificationRepo: notificationRepo,
		updateRepo:       updateRepo,
		activityRepo:     activityRepo,
		jobRepo:          jobRepo,
		logger:           logger,
	}
}

// automationRunPayload é o payload do job automation_run.
type automationRunPayload struct {
	AutomationID int    `json:"automation_id"`
	EventID      int    `json:"event_id"`
	ItemID       int    `json:"item_id"`
	BoardID      int    `json:"board_id"`
	ActorID      int    `json:"actor_id"`
	TriggerType  string `json:"trigger_type"`
}

// eventValuePayload é o shape comum dos payloads de eventos de valor.
type eventValuePayload struct {
	ColumnID   int    `json:"column_id"`
	ColumnType string `json:"column_type"`
	Old        string `json:"old"`
	New        string `json:"new"`
	OldGroupID int    `json:"old_group_id"`
	NewGroupID int    `json:"new_group_id"`
	Via        string `json:"via"`
}

// OnEvent é registrado como listener do publisher de eventos. Encontra as
// automações compatíveis com o evento e enfileira uma execução para cada.
func (e *AutomationEngine) OnEvent(ctx context.Context, ev *entities.Event) {
	triggers := triggersForEvent(ev.Type)
	if len(triggers) == 0 || ev.BoardID == 0 {
		return
	}
	var evPayload eventValuePayload
	if ev.Payload != "" {
		_ = json.Unmarshal([]byte(ev.Payload), &evPayload)
	}

	for _, triggerType := range triggers {
		automations, err := e.automationRepo.ListEnabled(ctx, ev.BoardID, triggerType)
		if err != nil {
			e.logger.Error("automation: list enabled failed", map[string]interface{}{"error": err.Error()})
			continue
		}
		for _, a := range automations {
			if !e.triggerMatches(a, ev, &evPayload) {
				continue
			}
			e.enqueueRun(ctx, a, ev.ID, ev.ItemID, ev.BoardID, ev.ActorID)
		}
	}
}

// triggersForEvent mapeia tipo de evento → tipos de gatilho candidatos.
func triggersForEvent(eventType string) []string {
	switch eventType {
	case entities.EventStatusChanged:
		return []string{entities.TriggerStatusChanged, entities.TriggerColumnChanged}
	case entities.EventAssigneeChanged:
		return []string{entities.TriggerAssigneeChanged, entities.TriggerColumnChanged}
	case entities.EventDueDateChanged, entities.EventColumnChanged:
		return []string{entities.TriggerColumnChanged}
	case entities.EventItemCreated:
		return []string{entities.TriggerItemCreated}
	case entities.EventFormSubmitted:
		return []string{entities.TriggerFormSubmitted}
	case entities.EventItemMovedGroup:
		return []string{entities.TriggerItemMovedGroup}
	default:
		return nil
	}
}

// triggerMatches verifica a config do gatilho contra o payload do evento.
func (e *AutomationEngine) triggerMatches(a *entities.Automation, ev *entities.Event, p *eventValuePayload) bool {
	var tc entities.TriggerConfigData
	if a.TriggerConfig != "" {
		if err := json.Unmarshal([]byte(a.TriggerConfig), &tc); err != nil {
			return false
		}
	}
	switch a.TriggerType {
	case entities.TriggerStatusChanged:
		if ev.Type != entities.EventStatusChanged {
			return false
		}
		if tc.ColumnID > 0 && tc.ColumnID != p.ColumnID {
			return false
		}
		if tc.Label != "" && tc.Label != p.New {
			return false
		}
		return true
	case entities.TriggerAssigneeChanged:
		if ev.Type != entities.EventAssigneeChanged {
			return false
		}
		return tc.ColumnID == 0 || tc.ColumnID == p.ColumnID
	case entities.TriggerColumnChanged:
		if tc.ColumnID > 0 && tc.ColumnID != p.ColumnID {
			return false
		}
		if tc.Value != "" && tc.Value != p.New {
			return false
		}
		return tc.ColumnID > 0 // exige coluna configurada (evita regra "qualquer coisa mudou")
	case entities.TriggerItemCreated, entities.TriggerFormSubmitted:
		return true
	case entities.TriggerItemMovedGroup:
		return tc.GroupID == 0 || tc.GroupID == p.NewGroupID
	default:
		return false
	}
}

func (e *AutomationEngine) enqueueRun(ctx context.Context, a *entities.Automation, eventID, itemID, boardID, actorID int) {
	payload, err := json.Marshal(automationRunPayload{
		AutomationID: a.ID,
		EventID:      eventID,
		ItemID:       itemID,
		BoardID:      boardID,
		ActorID:      actorID,
		TriggerType:  a.TriggerType,
	})
	if err != nil {
		return
	}
	if _, err := e.jobRepo.Enqueue(ctx, &entities.Job{
		Type:    entities.JobAutomationRun,
		Payload: string(payload),
	}); err != nil {
		e.logger.Error("automation: enqueue run failed", map[string]interface{}{
			"automation_id": a.ID, "error": err.Error(),
		})
	}
}

// HandleAutomationRun é o handler do job automation_run (executado pelo worker).
func (e *AutomationEngine) HandleAutomationRun(ctx context.Context, payload string) error {
	var p automationRunPayload
	if err := json.Unmarshal([]byte(payload), &p); err != nil {
		return fmt.Errorf("invalid automation_run payload: %w", err)
	}
	a, err := e.automationRepo.GetByID(ctx, p.AutomationID)
	if err != nil {
		return fmt.Errorf("failed to get automation: %w", err)
	}
	if a == nil || !a.Enabled {
		return nil // automação removida/desabilitada entre o enqueue e a execução
	}

	started := time.Now()
	execErr := e.execute(ctx, a, &p)

	run := &entities.AutomationRun{
		AutomationID: a.ID,
		BoardID:      a.BoardID,
		ItemID:       p.ItemID,
		EventID:      p.EventID,
		Status:       entities.RunStatusSuccess,
		Attempt:      1,
		StartedAt:    started,
		FinishedAt:   time.Now(),
	}
	if execErr != nil {
		run.Status = entities.RunStatusFailed
		run.ErrorMessage = execErr.Error()
	}
	if rErr := e.automationRepo.CreateRun(ctx, run); rErr != nil {
		e.logger.Error("automation: persist run failed", map[string]interface{}{"error": rErr.Error()})
	}
	// Erros de referência (item/grupo sumiu) não devem ir para retry — já
	// ficaram registrados no run. Erros transitórios (banco) retornam erro
	// para o worker reagendar.
	if execErr != nil && !errors.Is(execErr, errSkipRetry) {
		return execErr
	}
	return nil
}

// errSkipRetry marca falhas definitivas (não adianta reexecutar).
var errSkipRetry = errors.New("skip_retry")

func skipRetry(msg string) error {
	return fmt.Errorf("%s: %w", msg, errSkipRetry)
}

// execute aplica a ação da automação sobre o item.
func (e *AutomationEngine) execute(ctx context.Context, a *entities.Automation, p *automationRunPayload) error {
	var ac entities.ActionConfigData
	if a.ActionConfig != "" {
		if err := json.Unmarshal([]byte(a.ActionConfig), &ac); err != nil {
			return skipRetry("action_config inválido")
		}
	}

	item, err := e.boardRepo.GetItem(ctx, p.ItemID)
	if err != nil {
		return fmt.Errorf("failed to get item: %w", err)
	}
	if item == nil {
		return skipRetry("item não existe mais")
	}
	if item.BoardID != a.BoardID && a.ActionType != entities.ActionCreateItemBoard {
		return skipRetry("item não pertence ao board da automação")
	}

	switch a.ActionType {

	case entities.ActionMoveToGroup:
		if ac.GroupID <= 0 {
			return skipRetry("grupo da ação não configurado")
		}
		g, gErr := e.boardRepo.GetGroup(ctx, ac.GroupID)
		if gErr != nil || g == nil || g.BoardID != a.BoardID {
			return skipRetry("grupo da ação não existe neste board")
		}
		if item.GroupID == ac.GroupID {
			return nil
		}
		item.GroupID = ac.GroupID
		return e.saveItem(ctx, item, a, "movido para o grupo "+g.Title)

	case entities.ActionSetStatus:
		if ac.ColumnID <= 0 {
			return skipRetry("coluna da ação não configurada")
		}
		return e.setItemValue(ctx, item, a, ac.ColumnID, ac.Value, "status alterado para "+ac.Value)

	case entities.ActionAssignPerson:
		if ac.ColumnID <= 0 || ac.UserID <= 0 {
			return skipRetry("coluna/pessoa da ação não configurada")
		}
		return e.setItemValue(ctx, item, a, ac.ColumnID, []string{strconv.Itoa(ac.UserID)}, "responsável atribuído")

	case entities.ActionSetDate:
		if ac.ColumnID <= 0 {
			return skipRetry("coluna da ação não configurada")
		}
		value := ac.Value
		if value == "" {
			value = time.Now().AddDate(0, 0, ac.DaysFromNow).Format("2006-01-02")
		}
		return e.setItemValue(ctx, item, a, ac.ColumnID, value, "data definida para "+value)

	case entities.ActionArchiveItem:
		now := time.Now()
		item.ArchivedAt = &now
		return e.saveItem(ctx, item, a, "item arquivado")

	case entities.ActionCreateSubitem:
		name := ac.Name
		if name == "" {
			name = "Checklist"
		}
		if item.ParentID != 0 {
			return skipRetry("não é possível criar subitem de subitem")
		}
		count, cErr := e.boardRepo.CountItemsInGroup(ctx, item.GroupID)
		if cErr != nil {
			return cErr
		}
		now := time.Now()
		_, err := e.boardRepo.CreateItem(ctx, &entities.Item{
			BoardID:   item.BoardID,
			GroupID:   item.GroupID,
			ParentID:  item.ID,
			Name:      name,
			Values:    "{}",
			Position:  int(count),
			CreatedAt: now,
			UpdatedAt: now,
		})
		if err != nil {
			return err
		}
		e.logItemActivity(ctx, item, a, "subitem criado: "+name)
		return nil

	case entities.ActionAddComment:
		msg := ac.Message
		if msg == "" {
			msg = "Atualização automática."
		}
		_, err := e.updateRepo.Create(ctx, &entities.ItemUpdate{
			ItemID:    item.ID,
			UserID:    a.CreatedBy,
			Body:      msg,
			CreatedAt: time.Now(),
		})
		return err

	case entities.ActionNotifyUser:
		return e.notify(ctx, a, &ac, item, p.ActorID)

	case entities.ActionCreateItemBoard:
		if ac.BoardID <= 0 {
			return skipRetry("board de destino não configurado")
		}
		src, sErr := e.boardRepo.GetBoard(ctx, a.BoardID)
		dst, dErr := e.boardRepo.GetBoard(ctx, ac.BoardID)
		if sErr != nil || dErr != nil || src == nil || dst == nil || src.AccountID != dst.AccountID {
			return skipRetry("board de destino inválido")
		}
		groupID := ac.GroupID
		if groupID <= 0 {
			groups, gErr := e.boardRepo.ListGroups(ctx, dst.ID)
			if gErr != nil || len(groups) == 0 {
				return skipRetry("board de destino sem grupos")
			}
			groupID = groups[0].ID
		} else if g, gErr := e.boardRepo.GetGroup(ctx, groupID); gErr != nil || g == nil || g.BoardID != dst.ID {
			return skipRetry("grupo de destino inválido")
		}
		count, cErr := e.boardRepo.CountItemsInGroup(ctx, groupID)
		if cErr != nil {
			return cErr
		}
		now := time.Now()
		_, err := e.boardRepo.CreateItem(ctx, &entities.Item{
			BoardID:   dst.ID,
			GroupID:   groupID,
			Name:      item.Name,
			Values:    "{}",
			Position:  int(count),
			CreatedAt: now,
			UpdatedAt: now,
		})
		if err != nil {
			return err
		}
		e.logItemActivity(ctx, item, a, "item criado no board "+dst.Name)
		return nil

	default:
		return skipRetry("ação desconhecida: " + a.ActionType)
	}
}

// setItemValue grava um valor de coluna no JSON do item e salva.
func (e *AutomationEngine) setItemValue(ctx context.Context, item *entities.Item, a *entities.Automation, columnID int, value interface{}, activityMsg string) error {
	col, err := e.boardRepo.GetColumn(ctx, columnID)
	if err != nil || col == nil || col.BoardID != item.BoardID {
		return skipRetry("coluna da ação não existe neste board")
	}
	values := map[string]interface{}{}
	if item.Values != "" {
		_ = json.Unmarshal([]byte(item.Values), &values)
	}
	values[strconv.Itoa(columnID)] = value
	b, err := json.Marshal(values)
	if err != nil {
		return err
	}
	item.Values = string(b)
	return e.saveItem(ctx, item, a, activityMsg)
}

func (e *AutomationEngine) saveItem(ctx context.Context, item *entities.Item, a *entities.Automation, activityMsg string) error {
	item.UpdatedAt = time.Now()
	if _, err := e.boardRepo.UpdateItem(ctx, item); err != nil {
		return err
	}
	e.logItemActivity(ctx, item, a, activityMsg)
	return nil
}

// logItemActivity registra a ação da automação no histórico do item
// (auditoria: o item não muda "sozinho" sem rastro).
func (e *AutomationEngine) logItemActivity(ctx context.Context, item *entities.Item, a *entities.Automation, msg string) {
	if e.activityRepo == nil {
		return
	}
	name := a.Name
	if name == "" {
		name = "Automação"
	}
	_, _ = e.activityRepo.Create(ctx, &entities.ItemActivity{
		ItemID:    item.ID,
		BoardID:   item.BoardID,
		UserID:    0, // 0 = sistema
		Action:    entities.ActivityValueChanged,
		Field:     "Automação: " + name,
		NewValue:  msg,
		CreatedAt: time.Now(),
	})
}

// notify cria notificações para o alvo configurado (usuário fixo ou responsáveis).
func (e *AutomationEngine) notify(ctx context.Context, a *entities.Automation, ac *entities.ActionConfigData, item *entities.Item, actorID int) error {
	msg := ac.Message
	if msg == "" {
		msg = fmt.Sprintf("Automação executada no item %q.", item.Name)
	}
	targets := map[int]bool{}
	if ac.UserID > 0 {
		targets[ac.UserID] = true
	}
	if ac.NotifyAssignee {
		for _, id := range e.assigneeIDs(ctx, item) {
			targets[id] = true
		}
	}
	if len(targets) == 0 {
		return skipRetry("nenhum destinatário configurado")
	}
	for userID := range targets {
		if _, err := e.notificationRepo.Create(ctx, &entities.Notification{
			UserID:    userID,
			ActorID:   actorID,
			ItemID:    item.ID,
			BoardID:   item.BoardID,
			Type:      "automation",
			Message:   msg,
			CreatedAt: time.Now(),
		}); err != nil {
			return err
		}
		EnqueueEmailIfAllowed(ctx, e.userRepo, e.jobRepo, userID, "Automação: "+firstNonEmpty(a.Name, "notificação"), msg)
	}
	return nil
}

func firstNonEmpty(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

// assigneeIDs resolve os IDs de usuário das colunas person do item.
func (e *AutomationEngine) assigneeIDs(ctx context.Context, item *entities.Item) []int {
	columns, err := e.boardRepo.ListColumns(ctx, item.BoardID)
	if err != nil {
		return nil
	}
	values := map[string]interface{}{}
	if item.Values != "" {
		_ = json.Unmarshal([]byte(item.Values), &values)
	}
	var ids []int
	for _, col := range columns {
		if col.Type != entities.ColumnPerson {
			continue
		}
		raw := values[strconv.Itoa(col.ID)]
		switch v := raw.(type) {
		case string:
			if id, err := strconv.Atoi(v); err == nil {
				ids = append(ids, id)
			}
		case []interface{}:
			for _, item := range v {
				switch t := item.(type) {
				case string:
					if id, err := strconv.Atoi(t); err == nil {
						ids = append(ids, id)
					}
				case float64:
					ids = append(ids, int(t))
				}
			}
		}
	}
	return ids
}

// ----- Scheduler: gatilhos de data (prazo chegou / venceu) -----

// StartScheduler dispara a varredura de gatilhos de data em intervalo fixo.
// Não bloqueia.
func (e *AutomationEngine) StartScheduler(ctx context.Context) {
	go func() {
		// Primeira passada logo após o boot (30s para o sistema estabilizar).
		timer := time.NewTimer(30 * time.Second)
		defer timer.Stop()
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
			e.RunDateTriggers(ctx)
		}
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				e.RunDateTriggers(ctx)
			}
		}
	}()
}

// RunDateTriggers varre as automações de data e enfileira execuções para os
// itens cujo prazo chegou/venceu. Dedup por automation_runs.
func (e *AutomationEngine) RunDateTriggers(ctx context.Context) {
	automations, err := e.automationRepo.ListEnabledByTriggers(ctx, []string{
		entities.TriggerDateArrived, entities.TriggerDateOverdue,
	})
	if err != nil {
		e.logger.Error("automation scheduler: list failed", map[string]interface{}{"error": err.Error()})
		return
	}
	if len(automations) == 0 {
		return
	}
	today := time.Now().Truncate(24 * time.Hour)
	todayStart := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, time.Local)

	// Cache de itens por board (uma automação por board é o comum).
	itemsByBoard := map[int][]*entities.Item{}

	for _, a := range automations {
		var tc entities.TriggerConfigData
		if a.TriggerConfig != "" {
			if err := json.Unmarshal([]byte(a.TriggerConfig), &tc); err != nil {
				continue
			}
		}
		if tc.ColumnID <= 0 {
			continue
		}
		items, ok := itemsByBoard[a.BoardID]
		if !ok {
			items, err = e.boardRepo.ListItems(ctx, a.BoardID)
			if err != nil {
				continue
			}
			itemsByBoard[a.BoardID] = items
		}

		for _, item := range items {
			due, ok := e.itemDate(item, tc.ColumnID)
			if !ok {
				continue
			}
			fire := false
			var dedupSince time.Time
			switch a.TriggerType {
			case entities.TriggerDateArrived:
				// Dispara no dia (due - days_before). Dedup: 1x por dia.
				target := due.AddDate(0, 0, -tc.DaysBefore)
				fire = target.Equal(todayStart)
				dedupSince = todayStart
			case entities.TriggerDateOverdue:
				// Dispara quando o prazo passou. Dedup: 1x por período vencido
				// (se o prazo mudar para frente, pode disparar de novo).
				fire = due.Before(todayStart)
				dedupSince = due
				// Filtro opcional: não disparar se o status já for X.
				if fire && tc.NotStatusLabel != "" {
					if e.itemHasStatusLabel(ctx, item, tc.NotStatusLabel) {
						fire = false
					}
				}
			}
			if !fire {
				continue
			}
			already, dErr := e.automationRepo.HasRunSince(ctx, a.ID, item.ID, dedupSince)
			if dErr != nil || already {
				continue
			}
			e.enqueueRun(ctx, a, 0, item.ID, a.BoardID, 0)
		}
	}
}

// itemDate lê o valor de uma coluna date do item como dia local.
func (e *AutomationEngine) itemDate(item *entities.Item, columnID int) (time.Time, bool) {
	if item.Values == "" {
		return time.Time{}, false
	}
	values := map[string]interface{}{}
	if err := json.Unmarshal([]byte(item.Values), &values); err != nil {
		return time.Time{}, false
	}
	s, ok := values[strconv.Itoa(columnID)].(string)
	if !ok || s == "" {
		return time.Time{}, false
	}
	t, err := time.ParseInLocation("2006-01-02", s, time.Local)
	if err != nil {
		return time.Time{}, false
	}
	return t, true
}

// itemHasStatusLabel verifica se alguma coluna status do item tem o rótulo dado.
func (e *AutomationEngine) itemHasStatusLabel(ctx context.Context, item *entities.Item, label string) bool {
	columns, err := e.boardRepo.ListColumns(ctx, item.BoardID)
	if err != nil {
		return false
	}
	values := map[string]interface{}{}
	if item.Values != "" {
		_ = json.Unmarshal([]byte(item.Values), &values)
	}
	for _, col := range columns {
		if col.Type != entities.ColumnStatus {
			continue
		}
		if s, ok := values[strconv.Itoa(col.ID)].(string); ok && s == label {
			return true
		}
	}
	return false
}
