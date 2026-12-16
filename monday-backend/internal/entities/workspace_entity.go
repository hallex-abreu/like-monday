package entities

import "time"

// Workspace agrupa boards dentro de uma conta.
type Workspace struct {
	ID        int       `json:"id" gorm:"primaryKey"`
	AccountID int       `json:"account_id" gorm:"index;not null"`
	Name      string    `json:"name" gorm:"size:255;not null"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (Workspace) TableName() string { return "workspaces" }

type CreateWorkspaceRequest struct {
	Name string `json:"name" validate:"required,min=2,max=255"`
}

type UpdateWorkspaceRequest struct {
	Name string `json:"name" validate:"required,min=2,max=255"`
}

type UpdateBoardRequest struct {
	Name        string `json:"name" validate:"omitempty,min=1,max=255"`
	WorkspaceID int    `json:"workspace_id" validate:"omitempty,gt=0"`
}

type WorkspaceResponse struct {
	ID     int              `json:"id"`
	Name   string           `json:"name"`
	Boards []*BoardResponse `json:"boards,omitempty"`
	Docs   []*DocResponse   `json:"docs,omitempty"`
	Panels []*PanelResponse `json:"panels,omitempty"`
}

func (w *Workspace) ToResponse() *WorkspaceResponse {
	return &WorkspaceResponse{ID: w.ID, Name: w.Name}
}
