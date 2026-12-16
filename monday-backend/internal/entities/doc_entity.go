package entities

import "time"

// Doc é um documento de texto rico (estilo monday Docs / Notion) dentro de um workspace.
// O conteúdo é o JSON serializado do editor (Tiptap).
type Doc struct {
	ID          int       `json:"id" gorm:"primaryKey"`
	WorkspaceID int       `json:"workspace_id" gorm:"index;not null"`
	AccountID   int       `json:"account_id" gorm:"index;not null"`
	Title       string    `json:"title" gorm:"size:255;not null"`
	Content     string    `json:"content" gorm:"type:longtext"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func (Doc) TableName() string { return "docs" }

type CreateDocRequest struct {
	WorkspaceID int    `json:"workspace_id" validate:"required"`
	Title       string `json:"title" validate:"omitempty,max=255"`
}

type UpdateDocRequest struct {
	Title   *string `json:"title"`
	Content *string `json:"content"`
}

// DocResponse é o resumo usado na árvore da sidebar e listagens.
type DocResponse struct {
	ID          int    `json:"id"`
	WorkspaceID int    `json:"workspace_id"`
	Title       string `json:"title"`
}

// DocFullResponse inclui o conteúdo, usado na página do documento.
type DocFullResponse struct {
	ID          int    `json:"id"`
	WorkspaceID int    `json:"workspace_id"`
	Title       string `json:"title"`
	Content     string `json:"content"`
}

func (d *Doc) ToResponse() *DocResponse {
	return &DocResponse{ID: d.ID, WorkspaceID: d.WorkspaceID, Title: d.Title}
}

func (d *Doc) ToFullResponse() *DocFullResponse {
	return &DocFullResponse{ID: d.ID, WorkspaceID: d.WorkspaceID, Title: d.Title, Content: d.Content}
}
