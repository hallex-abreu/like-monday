package repositories

import (
	"context"
	"errors"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlFileRepository struct {
	db *gorm.DB
}

func NewMySQLFileRepository(db *gorm.DB) interfaces.FileRepositoryInterface {
	return &mysqlFileRepository{db: db}
}

func (r *mysqlFileRepository) Create(ctx context.Context, file *entities.FileUpload) (*entities.FileUpload, error) {
	if err := r.db.WithContext(ctx).Create(file).Error; err != nil {
		return nil, err
	}
	return file, nil
}

func (r *mysqlFileRepository) GetByID(ctx context.Context, id int) (*entities.FileUpload, error) {
	var file entities.FileUpload
	err := r.db.WithContext(ctx).First(&file, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &file, nil
}

func (r *mysqlFileRepository) GetByIDs(ctx context.Context, ids []int) ([]*entities.FileUpload, error) {
	if len(ids) == 0 {
		return []*entities.FileUpload{}, nil
	}
	var files []*entities.FileUpload
	err := r.db.WithContext(ctx).
		Where("id IN ?", ids).
		Find(&files).Error
	if err != nil {
		return nil, err
	}
	return files, nil
}

func (r *mysqlFileRepository) ListByBoard(ctx context.Context, boardID int) ([]*entities.FileUpload, error) {
	var files []*entities.FileUpload
	err := r.db.WithContext(ctx).
		Joins("JOIN items ON items.id = file_uploads.item_id").
		Where("items.board_id = ?", boardID).
		Order("file_uploads.created_at DESC").
		Find(&files).Error
	if err != nil {
		return nil, err
	}
	return files, nil
}

func (r *mysqlFileRepository) ListByItem(ctx context.Context, itemID int) ([]*entities.FileUpload, error) {
	var files []*entities.FileUpload
	err := r.db.WithContext(ctx).
		Where("item_id = ?", itemID).
		Order("created_at ASC").
		Find(&files).Error
	if err != nil {
		return nil, err
	}
	return files, nil
}

func (r *mysqlFileRepository) Delete(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.FileUpload{}, id).Error
}
