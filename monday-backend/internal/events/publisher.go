// Package events implementa o barramento de eventos interno.
// Toda mudança de estado relevante publica um evento; o publisher persiste
// na tabela events e enfileira os jobs derivados (menções, automações,
// notificações). Consumo é sempre assíncrono via fila.
package events

import (
	"context"
	"encoding/json"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

// Listener permite que outros módulos (ex.: dispatcher de automações)
// reajam a eventos sem acoplar este pacote a eles.
type Listener func(ctx context.Context, ev *entities.Event)

type Publisher struct {
	eventRepo interfaces.EventRepositoryInterface
	jobRepo   interfaces.JobRepositoryInterface
	logger    interfaces.LoggerInterface
	listeners []Listener
}

func NewPublisher(
	eventRepo interfaces.EventRepositoryInterface,
	jobRepo interfaces.JobRepositoryInterface,
	logger interfaces.LoggerInterface,
) *Publisher {
	return &Publisher{eventRepo: eventRepo, jobRepo: jobRepo, logger: logger}
}

// Publish persiste o evento e enfileira os jobs derivados. Best-effort por
// design: falha de publicação NUNCA derruba a mutação que a originou — o
// erro é logado e a request segue.
func (p *Publisher) Publish(ctx context.Context, ev *entities.Event) {
	if p == nil || p.eventRepo == nil {
		return
	}
	ev.CreatedAt = time.Now()
	if _, err := p.eventRepo.Create(ctx, ev); err != nil {
		p.logger.Error("events: persist failed", map[string]interface{}{
			"type": ev.Type, "error": err.Error(),
		})
		// segue mesmo assim: os jobs derivados ainda podem rodar
	}
	p.dispatch(ctx, ev)
}

// dispatch enfileira os jobs derivados de cada tipo de evento.
func (p *Publisher) dispatch(ctx context.Context, ev *entities.Event) {
	if p.jobRepo == nil {
		return
	}
	switch ev.Type {
	case entities.EventCommentAdded:
		// Varredura de menções do comentário (substitui a goroutine fire-and-forget).
		p.enqueue(ctx, entities.JobMentionScan, ev.Payload)
	case entities.EventAssigneeChanged:
		// Notifica os novos responsáveis (in-app + e-mail conforme preferência).
		var valuePayload struct {
			New string `json:"new"`
		}
		_ = json.Unmarshal([]byte(ev.Payload), &valuePayload)
		notify, err := json.Marshal(map[string]interface{}{
			"kind":      "assignment",
			"actor_id":  ev.ActorID,
			"item_id":   ev.ItemID,
			"board_id":  ev.BoardID,
			"new_value": valuePayload.New,
		})
		if err == nil {
			p.enqueue(ctx, entities.JobNotify, string(notify))
		}
	}
	// Automações por evento são enfileiradas pelo dispatcher de automações
	// (Fase 2) — registrado como listener adicional aqui.
	for _, l := range p.listeners {
		l(ctx, ev)
	}
}

func (p *Publisher) AddListener(l Listener) {
	p.listeners = append(p.listeners, l)
}

func (p *Publisher) enqueue(ctx context.Context, jobType, payload string) {
	if _, err := p.jobRepo.Enqueue(ctx, &entities.Job{Type: jobType, Payload: payload}); err != nil {
		p.logger.Error("events: enqueue failed", map[string]interface{}{
			"job_type": jobType, "error": err.Error(),
		})
	}
}
