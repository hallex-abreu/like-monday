package entities

import "time"

// Panel é um dashboard configurável dentro de um workspace (estilo monday).
// A configuração dos widgets é o JSON serializado no frontend (campo Config).
type Panel struct {
	ID          int       `json:"id" gorm:"primaryKey"`
	WorkspaceID int       `json:"workspace_id" gorm:"index;not null"`
	AccountID   int       `json:"account_id" gorm:"index;not null"`
	Name        string    `json:"name" gorm:"size:255;not null"`
	Config      string    `json:"config" gorm:"type:longtext"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func (Panel) TableName() string { return "panels" }

type CreatePanelRequest struct {
	WorkspaceID int    `json:"workspace_id" validate:"required"`
	Name        string `json:"name" validate:"omitempty,max=255"`
}

type UpdatePanelRequest struct {
	Name   *string `json:"name"`
	Config *string `json:"config"`
}

// PanelResponse é o resumo usado na árvore da sidebar e listagens.
type PanelResponse struct {
	ID          int    `json:"id"`
	WorkspaceID int    `json:"workspace_id"`
	Name        string `json:"name"`
}

// PanelFullResponse inclui a config dos widgets, usada na página do painel.
type PanelFullResponse struct {
	ID          int    `json:"id"`
	WorkspaceID int    `json:"workspace_id"`
	Name        string `json:"name"`
	Config      string `json:"config"`
}

func (p *Panel) ToResponse() *PanelResponse {
	return &PanelResponse{ID: p.ID, WorkspaceID: p.WorkspaceID, Name: p.Name}
}

func (p *Panel) ToFullResponse() *PanelFullResponse {
	return &PanelFullResponse{ID: p.ID, WorkspaceID: p.WorkspaceID, Name: p.Name, Config: p.Config}
}
