package repositories

import (
	"context"
	"errors"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlOkrRepository struct {
	db *gorm.DB
}

func NewMySQLOkrRepository(db *gorm.DB) interfaces.OkrRepositoryInterface {
	return &mysqlOkrRepository{db: db}
}

func notFoundNil[T any](v *T, err error) (*T, error) {
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return v, nil
}

// ----- Pastas -----

func (r *mysqlOkrRepository) CreateFolder(ctx context.Context, folder *entities.OkrFolder) (*entities.OkrFolder, error) {
	if err := r.db.WithContext(ctx).Create(folder).Error; err != nil {
		return nil, err
	}
	return folder, nil
}

func (r *mysqlOkrRepository) GetFolder(ctx context.Context, id int) (*entities.OkrFolder, error) {
	var f entities.OkrFolder
	return notFoundNil(&f, r.db.WithContext(ctx).First(&f, id).Error)
}

func (r *mysqlOkrRepository) ListFoldersByAccount(ctx context.Context, accountID int) ([]*entities.OkrFolder, error) {
	var list []*entities.OkrFolder
	err := r.db.WithContext(ctx).
		Where("account_id = ?", accountID).
		Order("name ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlOkrRepository) UpdateFolder(ctx context.Context, folder *entities.OkrFolder) (*entities.OkrFolder, error) {
	if err := r.db.WithContext(ctx).Save(folder).Error; err != nil {
		return nil, err
	}
	return folder, nil
}

func (r *mysqlOkrRepository) DeleteFolder(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.OkrFolder{}, id).Error
}

// ----- Objetivos -----

func (r *mysqlOkrRepository) CreateObjective(ctx context.Context, obj *entities.Objective) (*entities.Objective, error) {
	if err := r.db.WithContext(ctx).Create(obj).Error; err != nil {
		return nil, err
	}
	return obj, nil
}

func (r *mysqlOkrRepository) GetObjective(ctx context.Context, id int) (*entities.Objective, error) {
	var o entities.Objective
	return notFoundNil(&o, r.db.WithContext(ctx).First(&o, id).Error)
}

func (r *mysqlOkrRepository) ListObjectivesByAccount(ctx context.Context, accountID int) ([]*entities.Objective, error) {
	var list []*entities.Objective
	err := r.db.WithContext(ctx).
		Where("account_id = ?", accountID).
		Order("created_at ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlOkrRepository) UpdateObjective(ctx context.Context, obj *entities.Objective) (*entities.Objective, error) {
	if err := r.db.WithContext(ctx).Save(obj).Error; err != nil {
		return nil, err
	}
	return obj, nil
}

func (r *mysqlOkrRepository) DeleteObjective(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("objective_id = ?", id).Delete(&entities.KeyResult{}).Error; err != nil {
			return err
		}
		return tx.Delete(&entities.Objective{}, id).Error
	})
}

func (r *mysqlOkrRepository) ClearFolder(ctx context.Context, folderID int) error {
	return r.db.WithContext(ctx).
		Model(&entities.Objective{}).
		Where("folder_id = ?", folderID).
		Update("folder_id", 0).Error
}

// ----- Key results -----

func (r *mysqlOkrRepository) CreateKeyResult(ctx context.Context, kr *entities.KeyResult) (*entities.KeyResult, error) {
	if err := r.db.WithContext(ctx).Create(kr).Error; err != nil {
		return nil, err
	}
	return kr, nil
}

func (r *mysqlOkrRepository) GetKeyResult(ctx context.Context, id int) (*entities.KeyResult, error) {
	var k entities.KeyResult
	return notFoundNil(&k, r.db.WithContext(ctx).First(&k, id).Error)
}

func (r *mysqlOkrRepository) ListKeyResultsByAccount(ctx context.Context, accountID int) ([]*entities.KeyResult, error) {
	var list []*entities.KeyResult
	err := r.db.WithContext(ctx).
		Joins("JOIN objectives ON objectives.id = key_results.objective_id").
		Where("objectives.account_id = ?", accountID).
		Order("key_results.created_at ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlOkrRepository) ListKeyResultsByObjective(ctx context.Context, objectiveID int) ([]*entities.KeyResult, error) {
	var list []*entities.KeyResult
	err := r.db.WithContext(ctx).
		Where("objective_id = ?", objectiveID).
		Order("created_at ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlOkrRepository) UpdateKeyResult(ctx context.Context, kr *entities.KeyResult) (*entities.KeyResult, error) {
	if err := r.db.WithContext(ctx).Save(kr).Error; err != nil {
		return nil, err
	}
	return kr, nil
}

func (r *mysqlOkrRepository) DeleteKeyResult(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.KeyResult{}, id).Error
}

func (r *mysqlOkrRepository) DeleteKeyResultsByObjective(ctx context.Context, objectiveID int) error {
	return r.db.WithContext(ctx).
		Where("objective_id = ?", objectiveID).
		Delete(&entities.KeyResult{}).Error
}
