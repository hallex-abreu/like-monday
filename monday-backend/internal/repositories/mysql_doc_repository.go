package repositories

import (
	"context"
	"errors"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlDocRepository struct {
	db *gorm.DB
}

func NewMySQLDocRepository(db *gorm.DB) interfaces.DocRepositoryInterface {
	return &mysqlDocRepository{db: db}
}

func (r *mysqlDocRepository) CreateDoc(ctx context.Context, doc *entities.Doc) (*entities.Doc, error) {
	if err := r.db.WithContext(ctx).Create(doc).Error; err != nil {
		return nil, err
	}
	return doc, nil
}

func (r *mysqlDocRepository) GetDoc(ctx context.Context, id int) (*entities.Doc, error) {
	var doc entities.Doc
	err := r.db.WithContext(ctx).First(&doc, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &doc, nil
}

func (r *mysqlDocRepository) ListDocsByWorkspace(ctx context.Context, workspaceID int) ([]*entities.Doc, error) {
	var list []*entities.Doc
	err := r.db.WithContext(ctx).
		Where("workspace_id = ?", workspaceID).
		Order("updated_at DESC").
		Find(&list).Error
	return list, err
}

func (r *mysqlDocRepository) ListDocsByAccount(ctx context.Context, accountID int) ([]*entities.Doc, error) {
	var list []*entities.Doc
	err := r.db.WithContext(ctx).
		Where("account_id = ?", accountID).
		Order("updated_at DESC").
		Find(&list).Error
	return list, err
}

func (r *mysqlDocRepository) UpdateDoc(ctx context.Context, doc *entities.Doc) (*entities.Doc, error) {
	if err := r.db.WithContext(ctx).Save(doc).Error; err != nil {
		return nil, err
	}
	return doc, nil
}

func (r *mysqlDocRepository) DeleteDoc(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.Doc{}, id).Error
}
