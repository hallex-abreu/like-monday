package entities

import (
	"encoding/json"
	"strings"
	"time"
)

// Tipos de coluna suportados (espelham as colunas tipadas da monday).
const (
	ColumnText         = "text"
	ColumnStatus       = "status"
	ColumnPerson       = "person"
	ColumnDate         = "date"
	ColumnNumber       = "number"
	ColumnFile         = "file"
	ColumnDropdown     = "dropdown"
	ColumnTimeline     = "timeline"
	ColumnPriority     = "priority"
	ColumnConfirmation = "confirmation"
	ColumnDoc          = "doc"
	ColumnPhone        = "phone"
	ColumnEmail        = "email"
	ColumnLink         = "link"
	ColumnCountry      = "country"
	ColumnRating       = "rating"
	ColumnHour         = "hour"
	ColumnConnectBoards = "connect_boards"
	ColumnLongText      = "long_text"
	ColumnNotes         = "notes"
	ColumnAutoID        = "auto_id"
	ColumnLocation      = "location"
	ColumnWorldClock    = "world_clock"
	ColumnCreativeBrief = "creative_brief"
	ColumnButton        = "button"
	ColumnAI            = "ai" // coluna alimentada por IA (settings.action define o bloco)
)

// Ações executáveis por uma coluna button (reusa as ações da engine de
// automações). Guardadas em Column.Settings como ButtonSettings.
type ButtonSettings struct {
	Label    string `json:"label"`     // texto do botão (ex: "Concluir")
	Color    string `json:"color"`     // cor hex (ex: "#00c875")
	Action   string `json:"action"`    // move_to_group | set_status
	GroupID  int    `json:"group_id"`  // para move_to_group
	ColumnID int    `json:"column_id"` // para set_status
	Value    string `json:"value"`     // para set_status
}

// PressButtonRequest identifica o item sobre o qual o botão foi acionado.
type PressButtonRequest struct {
	ItemID int `json:"item_id" validate:"required"`
}

// Tipos de visualização (view) suportados por board.
const (
	ViewTable    = "table"
	ViewKanban   = "kanban"
	ViewCalendar = "calendar"
	ViewTimeline = "timeline"
	ViewForm     = "form"
	ViewCards    = "cards"
	ViewFiles    = "files"
	ViewChart    = "chart"
	ViewWorkload = "workload"
)

// IsFormSupportedColumn indica se uma coluna pode ser coletada por um formulário.
// O formulário aceita qualquer tipo de coluna; a curadoria de quais aparecem no
// link público é feita via FormSettings.VisibleColumns (configurável no app).
func IsFormSupportedColumn(colType string) bool { return true }

// ViewDefaultLabel devolve o rótulo padrão de uma view pelo tipo.
func ViewDefaultLabel(t string) string {
	switch t {
	case ViewKanban:
		return "Kanban"
	case ViewCalendar:
		return "Calendário"
	case ViewTimeline:
		return "Timeline"
	case ViewForm:
		return "Formulário"
	case ViewCards:
		return "Cards"
	case ViewFiles:
		return "Arquivos"
	case ViewChart:
		return "Gráfico"
	case ViewWorkload:
		return "Workload"
	default:
		return "Tabela"
	}
}

// ===== Models =====

type Board struct {
	ID          int        `json:"id" gorm:"primaryKey"`
	WorkspaceID int        `json:"workspace_id" gorm:"index;not null"`
	AccountID   int        `json:"account_id" gorm:"index;not null"`
	Name        string     `json:"name" gorm:"size:255;not null"`
	ArchivedAt  *time.Time `json:"archived_at" gorm:"index"` // arquivado (nil = ativo)
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

func (Board) TableName() string { return "boards" }

type Group struct {
	ID        int       `json:"id" gorm:"primaryKey"`
	BoardID   int       `json:"board_id" gorm:"index;not null"`
	Title     string    `json:"title" gorm:"size:255;not null"`
	Color     string    `json:"color" gorm:"size:16;not null;default:'#6161ff'"`
	Position  int       `json:"position"`
	Collapsed bool      `json:"collapsed" gorm:"default:false"` // estado recolhido persistido
	CreatedAt time.Time `json:"created_at"`
}

func (Group) TableName() string { return "groups" }

type Column struct {
	ID        int    `json:"id" gorm:"primaryKey"`
	BoardID   int    `json:"board_id" gorm:"index;not null"`
	Title     string `json:"title" gorm:"size:255;not null"`
	Type      string `json:"type" gorm:"size:32;not null"`
	Settings  string `json:"-" gorm:"type:longtext"` // JSON
	Position  int    `json:"position"`
}

func (Column) TableName() string { return "columns" }

type Item struct {
	ID         int        `json:"id" gorm:"primaryKey"`
	BoardID    int        `json:"board_id" gorm:"index;not null"`
	GroupID    int        `json:"group_id" gorm:"index;not null"`
	ParentID   int        `json:"parent_id" gorm:"index;default:0"` // 0 = item de topo; >0 = subitem
	Name       string     `json:"name" gorm:"size:500;not null"`
	Values     string     `json:"-" gorm:"type:longtext"` // JSON { "<columnId>": <value> }
	Position   int        `json:"position"`
	ArchivedAt *time.Time `json:"archived_at" gorm:"index"` // soft delete/arquivar (nil = ativo)
	CreatedAt  time.Time  `json:"created_at"`
	UpdatedAt  time.Time  `json:"updated_at"`
}

func (Item) TableName() string { return "items" }

// BoardView é uma visualização persistida do board (Tabela, Kanban, etc.).
type BoardView struct {
	ID         int       `json:"id" gorm:"primaryKey"`
	BoardID    int       `json:"board_id" gorm:"index;not null"`
	Type       string    `json:"type" gorm:"size:32;not null"`
	Name       string    `json:"name" gorm:"size:255;not null"`
	Settings   string    `json:"-" gorm:"type:longtext"`       // JSON (config do Formulário; ver FormSettings)
	ShareToken *string   `json:"-" gorm:"size:64;uniqueIndex"` // token do link público (apenas views do tipo form); NULL nas demais para não colidir no índice único
	Position   int       `json:"position"`
	CreatedAt  time.Time `json:"created_at"`
}

func (BoardView) TableName() string { return "board_views" }

// FormSettings é o JSON tipado guardado em BoardView.Settings para views do tipo form.
type FormSettings struct {
	IsActive       bool   `json:"is_active"`
	PasswordHash   string `json:"password_hash"`
	RequireLogin   bool   `json:"require_login"`
	Title          string `json:"title"`
	Description    string `json:"description"`
	VisibleColumns []int  `json:"visible_columns"`
}

// DefaultFormSettings devolve a config inicial de um formulário recém-criado (ativo, sem senha).
func DefaultFormSettings() FormSettings {
	return FormSettings{IsActive: true}
}

// ParseFormSettings lê o JSON de Settings; em caso de string vazia/erro devolve o default ativo.
func ParseFormSettings(raw string) FormSettings {
	fs := DefaultFormSettings()
	if strings.TrimSpace(raw) == "" {
		return fs
	}
	_ = json.Unmarshal([]byte(raw), &fs)
	return fs
}

// Marshal serializa as configurações para gravar em Settings.
func (fs FormSettings) Marshal() string {
	b, err := json.Marshal(fs)
	if err != nil {
		return "{}"
	}
	return string(b)
}

// ===== Responses =====

type GroupResponse struct {
	ID        int    `json:"id"`
	Title     string `json:"title"`
	Color     string `json:"color"`
	Position  int    `json:"position"`
	Collapsed bool   `json:"collapsed"`
}

type ColumnResponse struct {
	ID        int             `json:"id"`
	Title     string          `json:"title"`
	Type      string          `json:"type"`
	Settings  json.RawMessage `json:"settings"`
	Position  int             `json:"position"`
}

type ItemResponse struct {
	ID           int             `json:"id"`
	GroupID      int             `json:"group_id"`
	ParentID     int             `json:"parent_id"`
	Name         string          `json:"name"`
	Values       json.RawMessage `json:"values"`
	Position     int             `json:"position"`
	UpdatesCount int             `json:"updates_count"`
}

type BoardResponse struct {
	ID          int    `json:"id"`
	WorkspaceID int    `json:"workspace_id"`
	Name        string `json:"name"`
}

type BoardViewResponse struct {
	ID          int             `json:"id"`
	BoardID     int             `json:"board_id"`
	Type        string          `json:"type"`
	Name        string          `json:"name"`
	Settings    json.RawMessage `json:"settings"`
	ShareToken  string          `json:"share_token,omitempty"`
	HasPassword bool            `json:"has_password"`
	Position    int             `json:"position"`
}

type BoardFullResponse struct {
	ID          int                  `json:"id"`
	WorkspaceID int                  `json:"workspace_id"`
	Name        string               `json:"name"`
	Groups      []*GroupResponse     `json:"groups"`
	Columns     []*ColumnResponse    `json:"columns"`
	Items       []*ItemResponse      `json:"items"`
	Views       []*BoardViewResponse `json:"views"`
}

func rawOr(s, fallback string) json.RawMessage {
	if strings.TrimSpace(s) == "" {
		return json.RawMessage(fallback)
	}
	return json.RawMessage(s)
}

func (b *Board) ToResponse() *BoardResponse {
	return &BoardResponse{ID: b.ID, WorkspaceID: b.WorkspaceID, Name: b.Name}
}

func (v *BoardView) ToResponse() *BoardViewResponse {
	r := &BoardViewResponse{
		ID:       v.ID,
		BoardID:  v.BoardID,
		Type:     v.Type,
		Name:     v.Name,
		Settings: rawOr(v.Settings, "{}"),
		Position: v.Position,
	}
	// Para formulários, expõe o token do link e nunca vaza o hash da senha.
	if v.Type == ViewForm {
		fs := ParseFormSettings(v.Settings)
		if v.ShareToken != nil {
			r.ShareToken = *v.ShareToken
		}
		r.HasPassword = fs.PasswordHash != ""
		fs.PasswordHash = "" // remove o hash antes de devolver ao cliente
		r.Settings = json.RawMessage(fs.Marshal())
	}
	return r
}

func (g *Group) ToResponse() *GroupResponse {
	return &GroupResponse{ID: g.ID, Title: g.Title, Color: g.Color, Position: g.Position, Collapsed: g.Collapsed}
}

func (c *Column) ToResponse() *ColumnResponse {
	return &ColumnResponse{
		ID:        c.ID,
		Title:     c.Title,
		Type:      c.Type,
		Settings:  rawOr(c.Settings, "{}"),
		Position:  c.Position,
	}
}

func (i *Item) ToResponse() *ItemResponse {
	return &ItemResponse{
		ID:       i.ID,
		GroupID:  i.GroupID,
		ParentID: i.ParentID,
		Name:     i.Name,
		Values:   rawOr(i.Values, "{}"),
		Position: i.Position,
	}
}

func (i *Item) ToResponseWithCount(count int) *ItemResponse {
	r := i.ToResponse()
	r.UpdatesCount = count
	return r
}

// StatusOption representa uma opção configurável de status por coluna.
type StatusOption struct {
	ID       int    `json:"id" gorm:"primaryKey"`
	ColumnID int    `json:"column_id" gorm:"index;not null"`
	Label    string `json:"label" gorm:"size:255;not null"`
	Color    string `json:"color" gorm:"size:16;not null;default:'#c5c7d0'"`
	Position int    `json:"position"`
	Disabled bool   `json:"disabled" gorm:"default:false"`
}

func (StatusOption) TableName() string { return "status_options" }

type StatusOptionResponse struct {
	ID       int    `json:"id"`
	ColumnID int    `json:"column_id"`
	Label    string `json:"label"`
	Color    string `json:"color"`
	Position int    `json:"position"`
	Disabled bool   `json:"disabled"`
}

func (s *StatusOption) ToResponse() *StatusOptionResponse {
	return &StatusOptionResponse{
		ID:       s.ID,
		ColumnID: s.ColumnID,
		Label:    s.Label,
		Color:    s.Color,
		Position: s.Position,
		Disabled: s.Disabled,
	}
}

// ===== Requests =====

type CreateBoardRequest struct {
	WorkspaceID int    `json:"workspace_id" validate:"required"`
	Name        string `json:"name" validate:"required,min=1,max=255"`
}

type CreateBoardViewRequest struct {
	Type string `json:"type" validate:"required,oneof=table kanban calendar timeline form cards files chart workload"`
	Name string `json:"name" validate:"omitempty,max=255"`
}

type UpdateBoardViewRequest struct {
	Name     *string          `json:"name" validate:"omitempty,min=1,max=255"`
	Settings *json.RawMessage `json:"settings"`
	// Password é específico de views do tipo form: texto puro a ser hasheado.
	// "" remove a senha; nil mantém a senha atual.
	Password *string `json:"password" validate:"omitempty,max=255"`
}

type CreateGroupRequest struct {
	Title string `json:"title" validate:"required,min=1,max=255"`
	Color string `json:"color" validate:"omitempty,max=16"`
}

type UpdateGroupRequest struct {
	Title     *string `json:"title" validate:"omitempty,min=1,max=255"`
	Color     *string `json:"color" validate:"omitempty,max=16"`
	Position  *int    `json:"position" validate:"omitempty,min=0"`
	Collapsed *bool   `json:"collapsed"`
}

type CreateColumnRequest struct {
	Title    string          `json:"title" validate:"required,min=1,max=255"`
	Type     string          `json:"type" validate:"required,oneof=text status person date number file dropdown timeline priority confirmation doc phone email link country rating hour connect_boards long_text notes auto_id location world_clock creative_brief button ai"`
	Settings json.RawMessage `json:"settings"` // config inicial opcional (ex: ButtonSettings)
}

type UpdateColumnRequest struct {
	Title    *string         `json:"title" validate:"omitempty,min=1,max=255"`
	Position *int            `json:"position"`
	Settings json.RawMessage `json:"settings"` // quando presente, substitui a config da coluna
}

type CreateStatusOptionRequest struct {
	Label    string `json:"label" validate:"required,min=1,max=255"`
	Color    string `json:"color" validate:"omitempty,max=16"`
	Position *int   `json:"position"`
}

type UpdateStatusOptionRequest struct {
	Label    *string `json:"label" validate:"omitempty,min=1,max=255"`
	Color    *string `json:"color" validate:"omitempty,max=16"`
	Position *int    `json:"position"`
	Disabled *bool   `json:"disabled"`
}

type CreateItemRequest struct {
	GroupID  int    `json:"group_id" validate:"required"`
	Name     string `json:"name" validate:"required,min=1,max=500"`
	ParentID int    `json:"parent_id"` // opcional: cria subitem quando > 0
}

// MoveItemRequest move/reordena um item (drag-and-drop).
type MoveItemRequest struct {
	GroupID  int `json:"group_id" validate:"required"`
	Position int `json:"position"`
}

type UpdateItemRequest struct {
	Name   *string                `json:"name"`
	Values map[string]interface{} `json:"values"`
}

// ===== Formulário público =====

type PublicFormFieldResponse struct {
	ColumnID int                     `json:"column_id"`
	Title    string                  `json:"title"`
	Type     string                  `json:"type"`
	Options  []*StatusOptionResponse `json:"options,omitempty"`
}

type PublicFormGroupResponse struct {
	ID    int    `json:"id"`
	Title string `json:"title"`
}

// PublicFormResponse é o que o link público devolve: só o necessário para renderizar
// e enviar o formulário. Nunca inclui itens existentes nem o hash da senha.
type PublicFormResponse struct {
	BoardName    string                     `json:"board_name"`
	Title        string                     `json:"title"`
	Description  string                     `json:"description"`
	HasPassword  bool                       `json:"has_password"`
	RequireLogin bool                       `json:"require_login"`
	IsActive     bool                       `json:"is_active"`
	Fields       []*PublicFormFieldResponse `json:"fields"`
	Groups       []*PublicFormGroupResponse `json:"groups"`
}

type PublicFormSubmitRequest struct {
	Name     string                 `json:"name" validate:"required,min=1,max=500"`
	GroupID  int                    `json:"group_id" validate:"required"`
	Values   map[string]interface{} `json:"values"`
	Password string                 `json:"password"`
}
