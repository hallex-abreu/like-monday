package repositories

import (
	"context"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlAccountRepository struct {
	db *gorm.DB
}

func NewMySQLAccountRepository(db *gorm.DB) interfaces.AccountRepositoryInterface {
	return &mysqlAccountRepository{db: db}
}

func (r *mysqlAccountRepository) Create(ctx context.Context, account *entities.Account) (*entities.Account, error) {
	if err := r.db.WithContext(ctx).Create(account).Error; err != nil {
		return nil, err
	}
	return account, nil
}

func (r *mysqlAccountRepository) UpdateOwner(ctx context.Context, accountID int, ownerID int) error {
	return r.db.WithContext(ctx).
		Model(&entities.Account{}).
		Where("id = ?", accountID).
		Update("owner_id", ownerID).Error
}

func (r *mysqlAccountRepository) GetByID(ctx context.Context, id int) (*entities.Account, error) {
	var account entities.Account
	err := r.db.WithContext(ctx).First(&account, id).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &account, nil
}
