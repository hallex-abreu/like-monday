package repositories

import (
	"context"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlJobRepository struct {
	db *gorm.DB
}

func NewMySQLJobRepository(db *gorm.DB) interfaces.JobRepositoryInterface {
	return &mysqlJobRepository{db: db}
}

func (r *mysqlJobRepository) Enqueue(ctx context.Context, j *entities.Job) (*entities.Job, error) {
	now := time.Now()
	if j.Status == "" {
		j.Status = entities.JobStatusPending
	}
	if j.MaxAttempts <= 0 {
		j.MaxAttempts = 5
	}
	if j.RunAt.IsZero() {
		j.RunAt = now
	}
	j.CreatedAt = now
	j.UpdatedAt = now
	if err := r.db.WithContext(ctx).Create(j).Error; err != nil {
		return nil, err
	}
	return j, nil
}

// ClaimPending seleciona candidatos e reivindica um a um com UPDATE condicional
// (status ainda pending). Seguro contra corrida entre múltiplos workers.
func (r *mysqlJobRepository) ClaimPending(ctx context.Context, n int) ([]*entities.Job, error) {
	if n <= 0 {
		n = 10
	}
	var candidates []*entities.Job
	err := r.db.WithContext(ctx).
		Where("status IN (?, ?) AND run_at <= ?", entities.JobStatusPending, entities.JobStatusFailed, time.Now()).
		Order("run_at ASC, id ASC").
		Limit(n).
		Find(&candidates).Error
	if err != nil {
		return nil, err
	}
	claimed := make([]*entities.Job, 0, len(candidates))
	for _, j := range candidates {
		res := r.db.WithContext(ctx).Model(&entities.Job{}).
			Where("id = ? AND status IN (?, ?)", j.ID, entities.JobStatusPending, entities.JobStatusFailed).
			Updates(map[string]interface{}{
				"status":     entities.JobStatusRunning,
				"attempts":   gorm.Expr("attempts + 1"),
				"updated_at": time.Now(),
			})
		if res.Error != nil {
			return claimed, res.Error
		}
		if res.RowsAffected == 1 {
			j.Status = entities.JobStatusRunning
			j.Attempts++
			claimed = append(claimed, j)
		}
	}
	return claimed, nil
}

func (r *mysqlJobRepository) MarkDone(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Model(&entities.Job{}).
		Where("id = ?", id).
		Updates(map[string]interface{}{
			"status":     entities.JobStatusDone,
			"updated_at": time.Now(),
		}).Error
}

func (r *mysqlJobRepository) MarkFailed(ctx context.Context, j *entities.Job, errMsg string, dead bool) error {
	if len(errMsg) > 1000 {
		errMsg = errMsg[:1000]
	}
	status := entities.JobStatusFailed
	runAt := time.Now().Add(backoffFor(j.Attempts))
	if dead {
		status = entities.JobStatusDead
	}
	return r.db.WithContext(ctx).Model(&entities.Job{}).
		Where("id = ?", j.ID).
		Updates(map[string]interface{}{
			"status":     status,
			"last_error": errMsg,
			"run_at":     runAt,
			"updated_at": time.Now(),
		}).Error
}

// backoffFor calcula o atraso exponencial do retry: 30s, 1m, 2m, 4m... (máx 30m).
func backoffFor(attempts int) time.Duration {
	d := 30 * time.Second
	for i := 1; i < attempts && d < 30*time.Minute; i++ {
		d *= 2
	}
	if d > 30*time.Minute {
		d = 30 * time.Minute
	}
	return d
}

func (r *mysqlJobRepository) RequeueStuck(ctx context.Context, maxAgeSeconds int) (int64, error) {
	cutoff := time.Now().Add(-time.Duration(maxAgeSeconds) * time.Second)
	res := r.db.WithContext(ctx).Model(&entities.Job{}).
		Where("status = ? AND updated_at < ?", entities.JobStatusRunning, cutoff).
		Updates(map[string]interface{}{
			"status":     entities.JobStatusPending,
			"updated_at": time.Now(),
		})
	return res.RowsAffected, res.Error
}
