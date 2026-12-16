package repositories

import (
	"context"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlItemActivityRepository struct {
	db *gorm.DB
}

func NewMySQLItemActivityRepository(db *gorm.DB) interfaces.ItemActivityRepositoryInterface {
	return &mysqlItemActivityRepository{db: db}
}

func (r *mysqlItemActivityRepository) Create(ctx context.Context, activity *entities.ItemActivity) (*entities.ItemActivity, error) {
	if err := r.db.WithContext(ctx).Create(activity).Error; err != nil {
		return nil, err
	}
	return activity, nil
}

func (r *mysqlItemActivityRepository) ListByItem(ctx context.Context, itemID int) ([]*entities.ItemActivity, error) {
	var list []*entities.ItemActivity
	err := r.db.WithContext(ctx).
		Table("item_activities").
		Select("item_activities.*, users.name as author_name").
		Joins("left join users on users.id = item_activities.user_id").
		Where("item_activities.item_id = ?", itemID).
		Order("item_activities.created_at DESC").
		Scan(&list).Error
	return list, err
}
