// Package queue implementa a fila de jobs persistida no MySQL, com worker
// pool em goroutines, retry com backoff exponencial e dead-letter.
//
// Decisão de arquitetura: sem Redis/broker externo — o volume interno é baixo
// e a infra atual só tem MySQL. A interface JobRepositoryInterface isola o
// backend; migrar para Redis/SQS no futuro não muda os handlers.
package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

// Handler processa um job de um tipo registrado. Erro => retry com backoff
// até MaxAttempts; depois o job vai para a dead-letter (status dead).
type Handler func(ctx context.Context, payload string) error

type Worker struct {
	jobs        interfaces.JobRepositoryInterface
	logger      interfaces.LoggerInterface
	handlers    map[string]Handler
	concurrency int
	pollEvery   time.Duration
}

func NewWorker(jobs interfaces.JobRepositoryInterface, logger interfaces.LoggerInterface, concurrency int) *Worker {
	if concurrency <= 0 {
		concurrency = 4
	}
	return &Worker{
		jobs:        jobs,
		logger:      logger,
		handlers:    map[string]Handler{},
		concurrency: concurrency,
		pollEvery:   2 * time.Second,
	}
}

// Register associa um tipo de job ao seu handler. Chamar antes de Start.
func (w *Worker) Register(jobType string, h Handler) {
	w.handlers[jobType] = h
}

// Start inicia o loop de poll + executores. Não bloqueia (roda em goroutines).
func (w *Worker) Start(ctx context.Context) {
	sem := make(chan struct{}, w.concurrency)

	go func() {
		ticker := time.NewTicker(w.pollEvery)
		defer ticker.Stop()

		// Ao subir, devolve para a fila jobs presos em running (processo
		// anterior morreu no meio da execução).
		if n, err := w.jobs.RequeueStuck(ctx, 300); err == nil && n > 0 {
			w.logger.Info("queue: requeued stuck jobs", map[string]interface{}{"count": n})
		}
		stuckTick := time.Now()

		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}

			// Recuperação periódica de jobs presos (a cada 5 min).
			if time.Since(stuckTick) > 5*time.Minute {
				stuckTick = time.Now()
				if n, err := w.jobs.RequeueStuck(ctx, 300); err == nil && n > 0 {
					w.logger.Info("queue: requeued stuck jobs", map[string]interface{}{"count": n})
				}
			}

			free := w.concurrency - len(sem)
			if free <= 0 {
				continue
			}
			claimed, err := w.jobs.ClaimPending(ctx, free)
			if err != nil {
				w.logger.Error("queue: claim failed", map[string]interface{}{"error": err.Error()})
				continue
			}
			for _, job := range claimed {
				sem <- struct{}{}
				go func(j *entities.Job) {
					defer func() { <-sem }()
					w.run(ctx, j)
				}(job)
			}
		}
	}()
}

func (w *Worker) run(ctx context.Context, j *entities.Job) {
	defer func() {
		if r := recover(); r != nil {
			w.fail(ctx, j, fmt.Sprintf("panic: %v", r))
		}
	}()

	h, ok := w.handlers[j.Type]
	if !ok {
		// Tipo desconhecido: direto para dead-letter (não adianta retry).
		_ = w.jobs.MarkFailed(ctx, j, "no handler registered for type "+j.Type, true)
		return
	}

	runCtx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	if err := h(runCtx, j.Payload); err != nil {
		w.fail(ctx, j, err.Error())
		return
	}
	if err := w.jobs.MarkDone(ctx, j.ID); err != nil {
		w.logger.Error("queue: mark done failed", map[string]interface{}{"job_id": j.ID, "error": err.Error()})
	}
}

func (w *Worker) fail(ctx context.Context, j *entities.Job, errMsg string) {
	dead := j.Attempts >= j.MaxAttempts
	if err := w.jobs.MarkFailed(ctx, j, errMsg, dead); err != nil {
		w.logger.Error("queue: mark failed error", map[string]interface{}{"job_id": j.ID, "error": err.Error()})
	}
	level := "retry scheduled"
	if dead {
		level = "moved to dead-letter"
	}
	w.logger.Error("queue: job failed ("+level+")", map[string]interface{}{
		"job_id": j.ID, "type": j.Type, "attempt": j.Attempts, "error": errMsg,
	})
}

// EnqueueJSON serializa o payload e enfileira um job.
func EnqueueJSON(ctx context.Context, jobs interfaces.JobRepositoryInterface, jobType string, payload interface{}) error {
	b, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("failed to marshal job payload: %w", err)
	}
	_, err = jobs.Enqueue(ctx, &entities.Job{Type: jobType, Payload: string(b)})
	return err
}
