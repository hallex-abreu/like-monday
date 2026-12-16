package repositories

import (
	"context"
	"errors"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlNotificationRepository struct {
	db *gorm.DB
}

func NewMySQLNotificationRepository(db *gorm.DB) interfaces.NotificationRepositoryInterface {
	return &mysqlNotificationRepository{db: db}
}

func (r *mysqlNotificationRepository) Create(ctx context.Context, n *entities.Notification) (*entities.Notification, error) {
	if err := r.db.WithContext(ctx).Create(n).Error; err != nil {
		return nil, err
	}
	return n, nil
}

func (r *mysqlNotificationRepository) ListByUser(ctx context.Context, userID, limit, offset int) ([]*entities.Notification, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	if offset < 0 {
		offset = 0
	}
	var list []*entities.Notification
	err := r.db.WithContext(ctx).
		Raw("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?", userID, limit, offset).
		Scan(&list).Error
	return list, err
}

func (r *mysqlNotificationRepository) MarkRead(ctx context.Context, id, userID int) error {
	return r.db.WithContext(ctx).
		Exec("UPDATE notifications SET `read` = 1 WHERE id = ? AND user_id = ?", id, userID).Error
}

func (r *mysqlNotificationRepository) MarkAllRead(ctx context.Context, userID int) error {
	return r.db.WithContext(ctx).
		Exec("UPDATE notifications SET `read` = 1 WHERE user_id = ? AND `read` = 0", userID).Error
}

func (r *mysqlNotificationRepository) CountUnread(ctx context.Context, userID int) (int, error) {
	var count int64
	err := r.db.WithContext(ctx).
		Raw("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND `read` = 0", userID).
		Scan(&count).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return 0, nil
	}
	return int(count), err
}
