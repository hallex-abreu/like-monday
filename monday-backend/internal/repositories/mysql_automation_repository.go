package repositories

import (
	"context"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlAutomationRepository struct {
	db *gorm.DB
}

func NewMySQLAutomationRepository(db *gorm.DB) interfaces.AutomationRepositoryInterface {
	return &mysqlAutomationRepository{db: db}
}

func (r *mysqlAutomationRepository) Create(ctx context.Context, a *entities.Automation) (*entities.Automation, error) {
	if err := r.db.WithContext(ctx).Create(a).Error; err != nil {
		return nil, err
	}
	return a, nil
}

func (r *mysqlAutomationRepository) GetByID(ctx context.Context, id int) (*entities.Automation, error) {
	var a entities.Automation
	err := r.db.WithContext(ctx).First(&a, id).Error
	if err == gorm.ErrRecordNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &a, nil
}

func (r *mysqlAutomationRepository) Update(ctx context.Context, a *entities.Automation) (*entities.Automation, error) {
	a.UpdatedAt = time.Now()
	if err := r.db.WithContext(ctx).Save(a).Error; err != nil {
		return nil, err
	}
	return a, nil
}

func (r *mysqlAutomationRepository) ListByBoard(ctx context.Context, boardID int) ([]*entities.Automation, error) {
	var list []*entities.Automation
	err := r.db.WithContext(ctx).
		Where("board_id = ?", boardID).
		Order("id ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlAutomationRepository) ListEnabled(ctx context.Context, boardID int, triggerType string) ([]*entities.Automation, error) {
	var list []*entities.Automation
	err := r.db.WithContext(ctx).
		Where("board_id = ? AND enabled = ? AND trigger_type = ?", boardID, true, triggerType).
		Order("id ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlAutomationRepository) ListEnabledByTriggers(ctx context.Context, triggerTypes []string) ([]*entities.Automation, error) {
	var list []*entities.Automation
	err := r.db.WithContext(ctx).
		Where("enabled = ? AND trigger_type IN ?", true, triggerTypes).
		Order("id ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlAutomationRepository) CountByBoard(ctx context.Context, boardID int) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&entities.Automation{}).
		Where("board_id = ?", boardID).
		Count(&count).Error
	return count, err
}

func (r *mysqlAutomationRepository) Delete(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.Automation{}, id).Error
}

// ----- Runs -----

func (r *mysqlAutomationRepository) CreateRun(ctx context.Context, run *entities.AutomationRun) error {
	return r.db.WithContext(ctx).Create(run).Error
}

func (r *mysqlAutomationRepository) ListRuns(ctx context.Context, automationID, limit int) ([]*entities.AutomationRun, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	var list []*entities.AutomationRun
	err := r.db.WithContext(ctx).
		Where("automation_id = ?", automationID).
		Order("id DESC").
		Limit(limit).
		Find(&list).Error
	return list, err
}

func (r *mysqlAutomationRepository) HasRunSince(ctx context.Context, automationID, itemID int, since time.Time) (bool, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&entities.AutomationRun{}).
		Where("automation_id = ? AND item_id = ? AND started_at >= ?", automationID, itemID, since).
		Count(&count).Error
	return count > 0, err
}
