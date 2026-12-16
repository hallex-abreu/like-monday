package repositories

import (
	"context"
	"errors"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlWorkspaceRepository struct {
	db *gorm.DB
}

func NewMySQLWorkspaceRepository(db *gorm.DB) interfaces.WorkspaceRepositoryInterface {
	return &mysqlWorkspaceRepository{db: db}
}

func (r *mysqlWorkspaceRepository) Create(ctx context.Context, ws *entities.Workspace) (*entities.Workspace, error) {
	if err := r.db.WithContext(ctx).Create(ws).Error; err != nil {
		return nil, err
	}
	return ws, nil
}

func (r *mysqlWorkspaceRepository) GetByID(ctx context.Context, id int) (*entities.Workspace, error) {
	var ws entities.Workspace
	err := r.db.WithContext(ctx).First(&ws, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &ws, nil
}

func (r *mysqlWorkspaceRepository) ListByAccount(ctx context.Context, accountID int) ([]*entities.Workspace, error) {
	var list []*entities.Workspace
	err := r.db.WithContext(ctx).
		Where("account_id = ?", accountID).
		Order("created_at ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlWorkspaceRepository) Update(ctx context.Context, ws *entities.Workspace) (*entities.Workspace, error) {
	if err := r.db.WithContext(ctx).Save(ws).Error; err != nil {
		return nil, err
	}
	return ws, nil
}

func (r *mysqlWorkspaceRepository) Delete(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.Workspace{}, id).Error
}
