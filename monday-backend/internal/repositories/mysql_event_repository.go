package repositories

import (
	"context"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlEventRepository struct {
	db *gorm.DB
}

func NewMySQLEventRepository(db *gorm.DB) interfaces.EventRepositoryInterface {
	return &mysqlEventRepository{db: db}
}

func (r *mysqlEventRepository) Create(ctx context.Context, e *entities.Event) (*entities.Event, error) {
	if err := r.db.WithContext(ctx).Create(e).Error; err != nil {
		return nil, err
	}
	return e, nil
}

func (r *mysqlEventRepository) ListByBoard(ctx context.Context, boardID, limit int) ([]*entities.Event, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var list []*entities.Event
	err := r.db.WithContext(ctx).
		Where("board_id = ?", boardID).
		Order("id DESC").
		Limit(limit).
		Find(&list).Error
	return list, err
}
