package repositories

import (
	"context"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlItemUpdateRepository struct {
	db *gorm.DB
}

func NewMySQLItemUpdateRepository(db *gorm.DB) interfaces.ItemUpdateRepositoryInterface {
	return &mysqlItemUpdateRepository{db: db}
}

func (r *mysqlItemUpdateRepository) Create(ctx context.Context, update *entities.ItemUpdate) (*entities.ItemUpdate, error) {
	if err := r.db.WithContext(ctx).Create(update).Error; err != nil {
		return nil, err
	}
	return update, nil
}

func (r *mysqlItemUpdateRepository) ListByItem(ctx context.Context, itemID int) ([]*entities.ItemUpdate, error) {
	var list []*entities.ItemUpdate
	err := r.db.WithContext(ctx).
		Table("item_updates").
		Select("item_updates.*, users.name as author_name, " +
			"file_uploads.original_name as file_name, file_uploads.url as file_url").
		Joins("left join users on users.id = item_updates.user_id").
		Joins("left join file_uploads on file_uploads.id = item_updates.file_id").
		Where("item_updates.item_id = ?", itemID).
		Order("item_updates.created_at DESC").
		Scan(&list).Error
	return list, err
}

func (r *mysqlItemUpdateRepository) CountByItem(ctx context.Context, itemID int) (int, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&entities.ItemUpdate{}).Where("item_id = ?", itemID).Count(&count).Error
	return int(count), err
}

type itemCount struct {
	ItemID int `gorm:"column:item_id"`
	Count  int `gorm:"column:count"`
}

func (r *mysqlItemUpdateRepository) CountByItems(ctx context.Context, itemIDs []int) (map[int]int, error) {
	result := map[int]int{}
	if len(itemIDs) == 0 {
		return result, nil
	}
	var rows []itemCount
	err := r.db.WithContext(ctx).
		Model(&entities.ItemUpdate{}).
		Select("item_id, COUNT(*) as count").
		Where("item_id IN ?", itemIDs).
		Group("item_id").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		result[row.ItemID] = row.Count
	}
	return result, nil
}
