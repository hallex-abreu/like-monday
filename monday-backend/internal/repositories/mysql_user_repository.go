package repositories

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlUserRepository struct {
	db *gorm.DB
}

func NewMySQLUserRepository(db *gorm.DB) interfaces.UserRepositoryInterface {
	return &mysqlUserRepository{db: db}
}

func (r *mysqlUserRepository) Create(ctx context.Context, user *entities.User) (*entities.User, error) {
	if err := r.db.WithContext(ctx).Create(user).Error; err != nil {
		return nil, err
	}
	return user, nil
}

func (r *mysqlUserRepository) GetByID(ctx context.Context, id int) (*entities.User, error) {
	var user entities.User
	err := r.db.WithContext(ctx).First(&user, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &user, nil
}

func (r *mysqlUserRepository) GetByEmail(ctx context.Context, email string) (*entities.User, error) {
	var user entities.User
	err := r.db.WithContext(ctx).Where("email = ?", email).First(&user).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &user, nil
}

func (r *mysqlUserRepository) Update(ctx context.Context, id int, user *entities.User) (*entities.User, error) {
	user.ID = id
	if err := r.db.WithContext(ctx).Save(user).Error; err != nil {
		return nil, err
	}
	return user, nil
}

func (r *mysqlUserRepository) Delete(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.User{}, id).Error
}

func (r *mysqlUserRepository) ListByAccount(ctx context.Context, accountID int) ([]*entities.User, error) {
	var users []*entities.User
	err := r.db.WithContext(ctx).
		Where("account_id = ?", accountID).
		Order("created_at ASC").
		Find(&users).Error
	if err != nil {
		return nil, err
	}
	return users, nil
}

func (r *mysqlUserRepository) UpdateRecoverCode(ctx context.Context, userID int, recoverCode string, expiresAt time.Time) error {
	return r.db.WithContext(ctx).
		Model(&entities.User{}).
		Where("id = ?", userID).
		Updates(map[string]interface{}{
			"recover_code":            recoverCode,
			"recover_code_expires_at": expiresAt,
		}).Error
}

func (r *mysqlUserRepository) ResetPasswordByRecoverCode(ctx context.Context, recoverCode string, hashedPassword string) error {
	// Só aceita códigos não vazios e ainda dentro da validade. Ao concluir, zera o
	// código e a expiração, garantindo uso único.
	res := r.db.WithContext(ctx).
		Model(&entities.User{}).
		Where("recover_code = ? AND recover_code != '' AND recover_code_expires_at IS NOT NULL AND recover_code_expires_at > ?", recoverCode, time.Now()).
		Updates(map[string]interface{}{
			"password":                hashedPassword,
			"recover_code":            "",
			"recover_code_expires_at": nil,
			"status":                  entities.StatusActive,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return sql.ErrNoRows
	}
	return nil
}
