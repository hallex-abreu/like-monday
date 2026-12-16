package entities

import (
	"encoding/json"
	"time"
)

// Gatilhos de automação suportados (80/20 do PRD).
const (
	TriggerStatusChanged   = "status_changed"   // config: {column_id, label?}  (label vazio = qualquer mudança)
	TriggerItemCreated     = "item_created"     // config: {}
	TriggerAssigneeChanged = "assignee_changed" // config: {column_id?}
	TriggerColumnChanged   = "column_changed"   // config: {column_id, value?}
	TriggerFormSubmitted   = "form_submitted"   // config: {}
	TriggerItemMovedGroup  = "item_moved_group" // config: {group_id?} (vazio = qualquer grupo)
	TriggerDateArrived     = "date_arrived"     // config: {column_id, days_before} (scheduler)
	TriggerDateOverdue     = "date_overdue"     // config: {column_id, not_status_label?} (scheduler)
)

// Ações de automação suportadas (80/20 do PRD).
const (
	ActionMoveToGroup      = "move_to_group"      // config: {group_id}
	ActionSetStatus        = "set_status"         // config: {column_id, value}
	ActionNotifyUser       = "notify_user"        // config: {user_id | notify_assignee, message}
	ActionAssignPerson     = "assign_person"      // config: {column_id, user_id}
	ActionSetDate          = "set_date"           // config: {column_id, days_from_now | value}
	ActionArchiveItem      = "archive_item"       // config: {}
	ActionCreateSubitem    = "create_subitem"     // config: {name}
	ActionAddComment       = "add_comment"        // config: {message}
	ActionCreateItemBoard  = "create_item_board"  // config: {board_id, group_id?} (cross-board handoff)
)

// Limite de automações ativas por board (guardrail do PRD).
const MaxAutomationsPerBoard = 50

// Automation: regra "gatilho → ação" de um board.
// TriggerConfig e ActionConfig são JSON tipados por trigger_type/action_type
// (shapes documentados nas constantes acima).
//
// Os campos Legacy* são o modelo achatado antigo, mantidos apenas para a
// migração de dados no boot (ver migrateLegacyAutomations em cmd/api/main.go).
type Automation struct {
	ID      int    `json:"id" gorm:"primaryKey"`
	BoardID int    `json:"board_id" gorm:"index;not null"`
	Name    string `json:"name" gorm:"size:255"`
	Enabled bool   `json:"enabled" gorm:"default:true"`

	TriggerType   string `json:"trigger_type" gorm:"size:40;index"`
	TriggerConfig string `json:"trigger_config" gorm:"type:longtext"`
	ActionType    string `json:"action_type" gorm:"size:40"`
	ActionConfig  string `json:"action_config" gorm:"type:longtext"`

	CreatedBy int       `json:"created_by"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`

	// ---- legado (modelo achatado, pré-remodelagem) ----
	LegacyTriggerColumnID int    `json:"-" gorm:"column:trigger_column_id"`
	LegacyTriggerLabel    string `json:"-" gorm:"column:trigger_label;size:255"`
	LegacyActionGroupID   int    `json:"-" gorm:"column:action_group_id"`
	LegacyActionColumnID  int    `json:"-" gorm:"column:action_column_id"`
	LegacyActionValue     string `json:"-" gorm:"column:action_value;size:255"`
}

func (Automation) TableName() string { return "automations" }

// TriggerConfigData é o shape decodificado de Automation.TriggerConfig.
type TriggerConfigData struct {
	ColumnID       int    `json:"column_id,omitempty"`
	Label          string `json:"label,omitempty"`
	Value          string `json:"value,omitempty"`
	GroupID        int    `json:"group_id,omitempty"`
	DaysBefore     int    `json:"days_before,omitempty"`
	NotStatusLabel string `json:"not_status_label,omitempty"`
}

// ActionConfigData é o shape decodificado de Automation.ActionConfig.
type ActionConfigData struct {
	GroupID        int    `json:"group_id,omitempty"`
	ColumnID       int    `json:"column_id,omitempty"`
	Value          string `json:"value,omitempty"`
	UserID         int    `json:"user_id,omitempty"`
	NotifyAssignee bool   `json:"notify_assignee,omitempty"`
	Message        string `json:"message,omitempty"`
	DaysFromNow    int    `json:"days_from_now,omitempty"`
	Name           string `json:"name,omitempty"`
	BoardID        int    `json:"board_id,omitempty"`
}

type CreateAutomationRequest struct {
	Name          string `json:"name" validate:"omitempty,max=255"`
	TriggerType   string `json:"trigger_type" validate:"required,oneof=status_changed item_created assignee_changed column_changed form_submitted item_moved_group date_arrived date_overdue"`
	TriggerConfig *TriggerConfigData `json:"trigger_config"`
	ActionType    string `json:"action_type" validate:"required,oneof=move_to_group set_status notify_user assign_person set_date archive_item create_subitem add_comment create_item_board"`
	ActionConfig  *ActionConfigData `json:"action_config"`
}

type UpdateAutomationRequest struct {
	Name          *string            `json:"name" validate:"omitempty,max=255"`
	Enabled       *bool              `json:"enabled"`
	TriggerType   *string            `json:"trigger_type" validate:"omitempty,oneof=status_changed item_created assignee_changed column_changed form_submitted item_moved_group date_arrived date_overdue"`
	TriggerConfig *TriggerConfigData `json:"trigger_config"`
	ActionType    *string            `json:"action_type" validate:"omitempty,oneof=move_to_group set_status notify_user assign_person set_date archive_item create_subitem add_comment create_item_board"`
	ActionConfig  *ActionConfigData  `json:"action_config"`
}

type AutomationResponse struct {
	ID            int                `json:"id"`
	BoardID       int                `json:"board_id"`
	Name          string             `json:"name"`
	Enabled       bool               `json:"enabled"`
	TriggerType   string             `json:"trigger_type"`
	TriggerConfig *TriggerConfigData `json:"trigger_config"`
	ActionType    string             `json:"action_type"`
	ActionConfig  *ActionConfigData  `json:"action_config"`
	CreatedAt     time.Time          `json:"created_at"`
}

func (a *Automation) ToResponse() *AutomationResponse {
	res := &AutomationResponse{
		ID:          a.ID,
		BoardID:     a.BoardID,
		Name:        a.Name,
		Enabled:     a.Enabled,
		TriggerType: a.TriggerType,
		ActionType:  a.ActionType,
		CreatedAt:   a.CreatedAt,
	}
	if a.TriggerConfig != "" {
		var tc TriggerConfigData
		if err := json.Unmarshal([]byte(a.TriggerConfig), &tc); err == nil {
			res.TriggerConfig = &tc
		}
	}
	if a.ActionConfig != "" {
		var ac ActionConfigData
		if err := json.Unmarshal([]byte(a.ActionConfig), &ac); err == nil {
			res.ActionConfig = &ac
		}
	}
	return res
}

// ----- Log de execução (automation_runs) -----

const (
	RunStatusSuccess = "success"
	RunStatusFailed  = "failed"
)

// AutomationRun registra cada execução de automação: sucesso/falha, erro e
// duração. Obrigatório para depurar "por que a automação não rodou".
type AutomationRun struct {
	ID           int       `json:"id" gorm:"primaryKey"`
	AutomationID int       `json:"automation_id" gorm:"index;not null"`
	BoardID      int       `json:"board_id" gorm:"index"`
	ItemID       int       `json:"item_id" gorm:"index"`
	EventID      int       `json:"event_id"`
	Status       string    `json:"status" gorm:"size:16"`
	ErrorMessage string    `json:"error_message" gorm:"size:1000"`
	Attempt      int       `json:"attempt"`
	StartedAt    time.Time `json:"started_at"`
	FinishedAt   time.Time `json:"finished_at"`
}

func (AutomationRun) TableName() string { return "automation_runs" }

type AutomationRunResponse struct {
	ID           int       `json:"id"`
	AutomationID int       `json:"automation_id"`
	ItemID       int       `json:"item_id"`
	Status       string    `json:"status"`
	ErrorMessage string    `json:"error_message,omitempty"`
	Attempt      int       `json:"attempt"`
	StartedAt    time.Time `json:"started_at"`
	FinishedAt   time.Time `json:"finished_at"`
}

func (r *AutomationRun) ToResponse() *AutomationRunResponse {
	return &AutomationRunResponse{
		ID:           r.ID,
		AutomationID: r.AutomationID,
		ItemID:       r.ItemID,
		Status:       r.Status,
		ErrorMessage: r.ErrorMessage,
		Attempt:      r.Attempt,
		StartedAt:    r.StartedAt,
		FinishedAt:   r.FinishedAt,
	}
}
