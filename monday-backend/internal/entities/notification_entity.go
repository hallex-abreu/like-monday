package entities

import "time"

type Notification struct {
	ID        int       `json:"id" gorm:"primaryKey"`
	UserID    int       `json:"user_id" gorm:"index;not null"`
	ActorID   int       `json:"actor_id"`
	ItemID    int       `json:"item_id" gorm:"index"`
	BoardID   int       `json:"board_id" gorm:"index"`
	// DocID aponta para um documento (menção em doc); 0 = notificação de board.
	DocID     int       `json:"doc_id" gorm:"index;default:0"`
	Type      string    `json:"type" gorm:"size:32;not null;default:'mention'"`
	Message   string    `json:"message" gorm:"size:500"`
	Read      bool      `json:"read" gorm:"default:false"`
	CreatedAt time.Time `json:"created_at"`
}

func (Notification) TableName() string { return "notifications" }

type NotificationResponse struct {
	ID        int       `json:"id"`
	UserID    int       `json:"user_id"`
	ActorID   int       `json:"actor_id"`
	ActorName string    `json:"actor_name"`
	ItemID    int       `json:"item_id"`
	BoardID   int       `json:"board_id"`
	DocID     int       `json:"doc_id"`
	Type      string    `json:"type"`
	Message   string    `json:"message"`
	Read      bool      `json:"read"`
	CreatedAt time.Time `json:"created_at"`
}
