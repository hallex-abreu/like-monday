package repositories

import (
	"context"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlAISettingsRepository struct {
	db *gorm.DB
}

func NewMySQLAISettingsRepository(db *gorm.DB) interfaces.AISettingsRepositoryInterface {
	return &mysqlAISettingsRepository{db: db}
}

func (r *mysqlAISettingsRepository) GetByAccount(ctx context.Context, accountID int) (*entities.AISettings, error) {
	var settings entities.AISettings
	err := r.db.WithContext(ctx).Where("account_id = ?", accountID).First(&settings).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &settings, nil
}

func (r *mysqlAISettingsRepository) Upsert(ctx context.Context, settings *entities.AISettings) (*entities.AISettings, error) {
	existing, err := r.GetByAccount(ctx, settings.AccountID)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		if err := r.db.WithContext(ctx).Create(settings).Error; err != nil {
			return nil, err
		}
		return settings, nil
	}
	existing.Provider = settings.Provider
	existing.APIKeyCipher = settings.APIKeyCipher
	existing.Model = settings.Model
	if err := r.db.WithContext(ctx).Save(existing).Error; err != nil {
		return nil, err
	}
	return existing, nil
}
