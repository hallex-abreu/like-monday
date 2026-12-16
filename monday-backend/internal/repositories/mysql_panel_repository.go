package repositories

import (
	"context"
	"errors"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlPanelRepository struct {
	db *gorm.DB
}

func NewMySQLPanelRepository(db *gorm.DB) interfaces.PanelRepositoryInterface {
	return &mysqlPanelRepository{db: db}
}

func (r *mysqlPanelRepository) CreatePanel(ctx context.Context, panel *entities.Panel) (*entities.Panel, error) {
	if err := r.db.WithContext(ctx).Create(panel).Error; err != nil {
		return nil, err
	}
	return panel, nil
}

func (r *mysqlPanelRepository) GetPanel(ctx context.Context, id int) (*entities.Panel, error) {
	var panel entities.Panel
	err := r.db.WithContext(ctx).First(&panel, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &panel, nil
}

func (r *mysqlPanelRepository) ListPanelsByWorkspace(ctx context.Context, workspaceID int) ([]*entities.Panel, error) {
	var list []*entities.Panel
	err := r.db.WithContext(ctx).
		Where("workspace_id = ?", workspaceID).
		Order("updated_at DESC").
		Find(&list).Error
	return list, err
}

func (r *mysqlPanelRepository) ListPanelsByAccount(ctx context.Context, accountID int) ([]*entities.Panel, error) {
	var list []*entities.Panel
	err := r.db.WithContext(ctx).
		Where("account_id = ?", accountID).
		Order("updated_at DESC").
		Find(&list).Error
	return list, err
}

func (r *mysqlPanelRepository) UpdatePanel(ctx context.Context, panel *entities.Panel) (*entities.Panel, error) {
	if err := r.db.WithContext(ctx).Save(panel).Error; err != nil {
		return nil, err
	}
	return panel, nil
}

func (r *mysqlPanelRepository) DeletePanel(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.Panel{}, id).Error
}
