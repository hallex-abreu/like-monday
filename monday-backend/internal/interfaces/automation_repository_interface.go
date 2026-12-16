package interfaces

import (
	"context"
	"time"

	"friday/internal/entities"
)

type AutomationRepositoryInterface interface {
	Create(ctx context.Context, a *entities.Automation) (*entities.Automation, error)
	GetByID(ctx context.Context, id int) (*entities.Automation, error)
	Update(ctx context.Context, a *entities.Automation) (*entities.Automation, error)
	ListByBoard(ctx context.Context, boardID int) ([]*entities.Automation, error)
	// ListEnabled devolve as automações habilitadas de um board para um gatilho.
	ListEnabled(ctx context.Context, boardID int, triggerType string) ([]*entities.Automation, error)
	// ListEnabledByTriggers devolve automações habilitadas de TODOS os boards
	// para os gatilhos informados (usado pelo scheduler de datas).
	ListEnabledByTriggers(ctx context.Context, triggerTypes []string) ([]*entities.Automation, error)
	CountByBoard(ctx context.Context, boardID int) (int64, error)
	Delete(ctx context.Context, id int) error

	// ----- Runs (log de execução) -----
	CreateRun(ctx context.Context, r *entities.AutomationRun) error
	ListRuns(ctx context.Context, automationID, limit int) ([]*entities.AutomationRun, error)
	// HasRunSince informa se a automação já rodou para o item desde o instante
	// dado (dedup dos gatilhos de data no scheduler).
	HasRunSince(ctx context.Context, automationID, itemID int, since time.Time) (bool, error)
}
