package interfaces

import (
	"context"

	"friday/internal/entities"
)

type NotificationRepositoryInterface interface {
	Create(ctx context.Context, n *entities.Notification) (*entities.Notification, error)
	ListByUser(ctx context.Context, userID, limit, offset int) ([]*entities.Notification, error)
	MarkRead(ctx context.Context, id, userID int) error
	MarkAllRead(ctx context.Context, userID int) error
	CountUnread(ctx context.Context, userID int) (int, error)
}
