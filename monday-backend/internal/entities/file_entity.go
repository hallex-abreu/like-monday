package entities

import (
	"time"

	"friday/internal/utils"
)

// FileUpload é a fonte canônica de metadados de todo arquivo enviado: avatar de
// usuário, anexo de tarefa e arquivos da coluna do tipo "file". Anexos e coluna
// referenciam estes registros por ID.
type FileUpload struct {
	ID           int       `json:"id" gorm:"primaryKey"`
	AccountID    int       `json:"account_id" gorm:"index;not null"`
	UploaderID   *int      `json:"uploader_id" gorm:"index"` // nil quando enviado por visitante anônimo do formulário público
	ItemID       int       `json:"item_id" gorm:"index;default:0"` // >0 = anexo de tarefa; 0 = avulso/coluna
	OriginalName string    `json:"original_name" gorm:"size:255;not null"`
	StorageKey   string    `json:"-" gorm:"size:500;not null"` // chave no storage, usada para deletar
	URL          string    `json:"url" gorm:"size:600;not null"`
	Size         int64     `json:"size"`
	MimeType     string    `json:"mime_type" gorm:"size:128"`
	CreatedAt    time.Time `json:"created_at"`
}

func (FileUpload) TableName() string { return "file_uploads" }

// FileUploadResponse é a representação pública de um arquivo.
type FileUploadResponse struct {
	ID        int       `json:"id"`
	ItemID    int       `json:"item_id"`
	Name      string    `json:"name"`
	URL       string    `json:"url"`
	Size      int64     `json:"size"`
	MimeType  string    `json:"mime_type"`
	CreatedAt time.Time `json:"created_at"`
}

func (f *FileUpload) ToResponse() *FileUploadResponse {
	// Bucket privado: as respostas carregam uma URL assinada (com expiração)
	// servida pela própria API, em vez da URL pública do storage.
	url := f.URL
	if signed := utils.SignFileURL(f.ID, 48*time.Hour); signed != "" {
		url = signed
	}
	return &FileUploadResponse{
		ID:        f.ID,
		ItemID:    f.ItemID,
		Name:      f.OriginalName,
		URL:       url,
		Size:      f.Size,
		MimeType:  f.MimeType,
		CreatedAt: f.CreatedAt,
	}
}
