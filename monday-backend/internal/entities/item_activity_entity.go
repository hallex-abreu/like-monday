package entities

import "time"

// Tipos de ação registrados no histórico (Activity Log) de um item.
const (
	ActivityCreated      = "created"
	ActivityNameChanged  = "name_changed"
	ActivityValueChanged = "value_changed"
	ActivityMoved        = "moved"
)

// ItemActivity é um evento automático do histórico de um item (o "Activity Log" da monday):
// criação, renome, mudança de valor de coluna e mover de grupo.
type ItemActivity struct {
	ID         int       `json:"id" gorm:"primaryKey"`
	ItemID     int       `json:"item_id" gorm:"index;not null"`
	BoardID    int       `json:"board_id" gorm:"index;not null"`
	UserID     int       `json:"user_id" gorm:"index;not null"`
	Action     string    `json:"action" gorm:"size:32;not null"`
	Field      string    `json:"field" gorm:"size:255"`      // "Status", "Nome", "Grupo"...
	ColumnType string    `json:"column_type" gorm:"size:32"` // ajuda o front a resolver old/new ("" p/ nome/mover)
	OldValue   string    `json:"old_value" gorm:"type:text"`
	NewValue   string    `json:"new_value" gorm:"type:text"`
	CreatedAt  time.Time `json:"created_at"`
	AuthorName string    `json:"author_name" gorm:"-"` // preenchido via join
}

func (ItemActivity) TableName() string { return "item_activities" }

type ItemActivityResponse struct {
	ID         int       `json:"id"`
	ItemID     int       `json:"item_id"`
	BoardID    int       `json:"board_id"`
	UserID     int       `json:"user_id"`
	AuthorName string    `json:"author_name"`
	Action     string    `json:"action"`
	Field      string    `json:"field"`
	ColumnType string    `json:"column_type"`
	OldValue   string    `json:"old_value"`
	NewValue   string    `json:"new_value"`
	CreatedAt  time.Time `json:"created_at"`
}

func (a *ItemActivity) ToResponse() *ItemActivityResponse {
	return &ItemActivityResponse{
		ID:         a.ID,
		ItemID:     a.ItemID,
		BoardID:    a.BoardID,
		UserID:     a.UserID,
		AuthorName: a.AuthorName,
		Action:     a.Action,
		Field:      a.Field,
		ColumnType: a.ColumnType,
		OldValue:   a.OldValue,
		NewValue:   a.NewValue,
		CreatedAt:  a.CreatedAt,
	}
}
