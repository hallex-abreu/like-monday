package interfaces

import (
	"context"

	"friday/internal/entities"
)

type EventRepositoryInterface interface {
	Create(ctx context.Context, e *entities.Event) (*entities.Event, error)
	// ListByBoard devolve eventos recentes de um board (auditoria/depuração).
	ListByBoard(ctx context.Context, boardID, limit int) ([]*entities.Event, error)
}

type JobRepositoryInterface interface {
	Enqueue(ctx context.Context, j *entities.Job) (*entities.Job, error)
	// ClaimPending reivindica até n jobs pendentes prontos para rodar,
	// marcando-os como running. Retorna apenas os efetivamente reivindicados.
	ClaimPending(ctx context.Context, n int) ([]*entities.Job, error)
	MarkDone(ctx context.Context, id int) error
	// MarkFailed registra a falha; se dead=true vai para a dead-letter,
	// senão volta para pending com run_at reagendado.
	MarkFailed(ctx context.Context, j *entities.Job, errMsg string, dead bool) error
	// RequeueStuck devolve para pending jobs presos em running há mais de
	// maxAge segundos (processo que morreu no meio da execução).
	RequeueStuck(ctx context.Context, maxAgeSeconds int) (int64, error)
}
