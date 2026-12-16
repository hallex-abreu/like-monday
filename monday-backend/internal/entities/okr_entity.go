package entities

import "time"

// OkrFolder é uma pasta/área que agrupa objetivos (ex.: Comercial, Produto).
type OkrFolder struct {
	ID        int       `json:"id" gorm:"primaryKey"`
	AccountID int       `json:"account_id" gorm:"index;not null"`
	Name      string    `json:"name" gorm:"size:255;not null"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (OkrFolder) TableName() string { return "okr_folders" }

// Objective é um objetivo (o "O" do OKR). FolderID 0 = sem pasta.
type Objective struct {
	ID          int       `json:"id" gorm:"primaryKey"`
	AccountID   int       `json:"account_id" gorm:"index;not null"`
	FolderID    int       `json:"folder_id" gorm:"index;default:0"`
	Name        string    `json:"name" gorm:"size:255;not null"`
	Description string    `json:"description" gorm:"type:text"`
	OwnerID     int       `json:"owner_id" gorm:"default:0"`
	Quarter     string    `json:"quarter" gorm:"size:32"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func (Objective) TableName() string { return "objectives" }

// KeyResult é um resultado-chave de um objetivo, com progresso 0–100.
type KeyResult struct {
	ID          int       `json:"id" gorm:"primaryKey"`
	ObjectiveID int       `json:"objective_id" gorm:"index;not null"`
	Title       string    `json:"title" gorm:"size:255;not null"`
	Progress    int       `json:"progress" gorm:"default:0"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func (KeyResult) TableName() string { return "key_results" }

// ----- Requests -----

type CreateOkrFolderRequest struct {
	Name string `json:"name" validate:"required,min=1,max=255"`
}

type UpdateOkrFolderRequest struct {
	Name string `json:"name" validate:"required,min=1,max=255"`
}

type CreateObjectiveRequest struct {
	FolderID    int    `json:"folder_id"`
	Name        string `json:"name" validate:"required,min=1,max=255"`
	Description string `json:"description" validate:"omitempty,max=4000"`
	OwnerID     int    `json:"owner_id"`
	Quarter     string `json:"quarter" validate:"omitempty,max=32"`
}

type UpdateObjectiveRequest struct {
	FolderID    *int    `json:"folder_id"`
	Name        *string `json:"name" validate:"omitempty,min=1,max=255"`
	Description *string `json:"description" validate:"omitempty,max=4000"`
	OwnerID     *int    `json:"owner_id"`
	Quarter     *string `json:"quarter" validate:"omitempty,max=32"`
}

type CreateKeyResultRequest struct {
	Title string `json:"title" validate:"required,min=1,max=255"`
}

type UpdateKeyResultRequest struct {
	Title    *string `json:"title" validate:"omitempty,min=1,max=255"`
	Progress *int    `json:"progress" validate:"omitempty,min=0,max=100"`
}

// ----- Responses -----

type KeyResultResponse struct {
	ID          int    `json:"id"`
	ObjectiveID int    `json:"objective_id"`
	Title       string `json:"title"`
	Progress    int    `json:"progress"`
}

func (k *KeyResult) ToResponse() *KeyResultResponse {
	return &KeyResultResponse{
		ID:          k.ID,
		ObjectiveID: k.ObjectiveID,
		Title:       k.Title,
		Progress:    k.Progress,
	}
}

// ObjectiveResponse traz os KRs aninhados e o progresso agregado (média dos KRs).
type ObjectiveResponse struct {
	ID          int                  `json:"id"`
	FolderID    int                  `json:"folder_id"`
	Name        string               `json:"name"`
	Description string               `json:"description"`
	OwnerID     int                  `json:"owner_id"`
	Quarter     string               `json:"quarter"`
	Progress    int                  `json:"progress"`
	KeyResults  []*KeyResultResponse `json:"key_results"`
}

func (o *Objective) ToResponse(krs []*KeyResult) *ObjectiveResponse {
	res := &ObjectiveResponse{
		ID:          o.ID,
		FolderID:    o.FolderID,
		Name:        o.Name,
		Description: o.Description,
		OwnerID:     o.OwnerID,
		Quarter:     o.Quarter,
		KeyResults:  make([]*KeyResultResponse, 0, len(krs)),
	}
	total := 0
	for _, k := range krs {
		res.KeyResults = append(res.KeyResults, k.ToResponse())
		total += k.Progress
	}
	if len(krs) > 0 {
		res.Progress = total / len(krs)
	}
	return res
}

type OkrFolderResponse struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

func (f *OkrFolder) ToResponse() *OkrFolderResponse {
	return &OkrFolderResponse{ID: f.ID, Name: f.Name}
}

// OkrOverviewResponse é o payload da página de OKRs: pastas + objetivos.
type OkrOverviewResponse struct {
	Folders    []*OkrFolderResponse `json:"folders"`
	Objectives []*ObjectiveResponse `json:"objectives"`
}
