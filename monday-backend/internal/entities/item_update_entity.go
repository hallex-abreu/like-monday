package entities

import (
	"time"

	"friday/internal/utils"
)

// ItemUpdate é um comentário/atualização no feed de um item (os "Updates" da monday).
type ItemUpdate struct {
	ID         int       `json:"id" gorm:"primaryKey"`
	ItemID     int       `json:"item_id" gorm:"index;not null"`
	UserID     int       `json:"user_id" gorm:"index;not null"`
	Body       string    `json:"body" gorm:"type:text;not null"`
	FileID     int       `json:"file_id" gorm:"index;default:0"` // >0 = anexo vinculado (file_uploads.id)
	CreatedAt  time.Time `json:"created_at"`
	AuthorName string    `json:"author_name" gorm:"-"` // preenchido via join
	FileName   string    `json:"file_name" gorm:"-"`   // preenchido via join
	FileURL    string    `json:"file_url" gorm:"-"`    // preenchido via join
}

func (ItemUpdate) TableName() string { return "item_updates" }

type CreateUpdateRequest struct {
	Body   string `json:"body" validate:"max=50000"`
	FileID int    `json:"file_id" validate:"omitempty,min=1"`
}

type ItemUpdateResponse struct {
	ID         int       `json:"id"`
	ItemID     int       `json:"item_id"`
	UserID     int       `json:"user_id"`
	AuthorName string    `json:"author_name"`
	Body       string    `json:"body"`
	FileID     int       `json:"file_id"`
	FileName   string    `json:"file_name"`
	FileURL    string    `json:"file_url"`
	CreatedAt  time.Time `json:"created_at"`
}

func (u *ItemUpdate) ToResponse() *ItemUpdateResponse {
	// Bucket privado: como em FileUpload.ToResponse, o anexo sai com URL
	// assinada servida pela API, nunca a URL crua do storage.
	fileURL := u.FileURL
	if u.FileID > 0 {
		if signed := utils.SignFileURL(u.FileID, 48*time.Hour); signed != "" {
			fileURL = signed
		}
	}
	return &ItemUpdateResponse{
		ID:         u.ID,
		ItemID:     u.ItemID,
		UserID:     u.UserID,
		AuthorName: u.AuthorName,
		Body:       u.Body,
		FileID:     u.FileID,
		FileName:   u.FileName,
		FileURL:    fileURL,
		CreatedAt:  u.CreatedAt,
	}
}
