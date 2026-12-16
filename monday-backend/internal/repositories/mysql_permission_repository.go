package repositories

import (
	"context"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type mysqlPermissionRepository struct {
	db *gorm.DB
}

func NewMySQLPermissionRepository(db *gorm.DB) interfaces.PermissionRepositoryInterface {
	return &mysqlPermissionRepository{db: db}
}

func (r *mysqlPermissionRepository) ListByAccount(ctx context.Context, accountID int) ([]*entities.RolePermission, error) {
	var list []*entities.RolePermission
	err := r.db.WithContext(ctx).
		Where("account_id = ?", accountID).
		Find(&list).Error
	return list, err
}

func (r *mysqlPermissionRepository) Upsert(ctx context.Context, accountID int, role, permKey string, allowed bool) error {
	return r.db.WithContext(ctx).
		Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "account_id"}, {Name: "role"}, {Name: "perm_key"}},
			DoUpdates: clause.AssignmentColumns([]string{"allowed", "updated_at"}),
		}).
		Create(&entities.RolePermission{
			AccountID: accountID,
			Role:      role,
			PermKey:   permKey,
			Allowed:   allowed,
		}).Error
}
