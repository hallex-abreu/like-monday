package usecases

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

// NotificationDispatcher processa jobs de notificação de produto:
//   - notify (kind=assignment): "fulano atribuiu você ao item X" (in-app + e-mail)
//   - send_email: envio efetivo do e-mail (com retry da fila)
type NotificationDispatcher struct {
	notificationRepo interfaces.NotificationRepositoryInterface
	userRepo         interfaces.UserRepositoryInterface
	boardRepo        interfaces.BoardRepositoryInterface
	jobRepo          interfaces.JobRepositoryInterface
	email            interfaces.EmailAdapterInterface
	logger           interfaces.LoggerInterface
}

func NewNotificationDispatcher(
	notificationRepo interfaces.NotificationRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
	boardRepo interfaces.BoardRepositoryInterface,
	jobRepo interfaces.JobRepositoryInterface,
	email interfaces.EmailAdapterInterface,
	logger interfaces.LoggerInterface,
) *NotificationDispatcher {
	return &NotificationDispatcher{
		notificationRepo: notificationRepo,
		userRepo:         userRepo,
		boardRepo:        boardRepo,
		jobRepo:          jobRepo,
		email:            email,
		logger:           logger,
	}
}

// notifyJobPayload é o payload do job notify (gerado pelo publisher de eventos).
type notifyJobPayload struct {
	Kind    string `json:"kind"`
	ActorID int    `json:"actor_id"`
	ItemID  int    `json:"item_id"`
	BoardID int    `json:"board_id"`
	// NewValue é o novo valor da coluna person, como string
	// (JSON `["3","7"]` ou id simples `"3"`).
	NewValue string `json:"new_value"`
}

// emailJobPayload é o payload do job send_email.
type emailJobPayload struct {
	Name    string `json:"name"`
	Email   string `json:"email"`
	Subject string `json:"subject"`
	Message string `json:"message"`
}

// EnqueueEmailIfAllowed enfileira e-mail de notificação respeitando a
// preferência do usuário. Reutilizado por menções, atribuições e automações.
func EnqueueEmailIfAllowed(
	ctx context.Context,
	userRepo interfaces.UserRepositoryInterface,
	jobRepo interfaces.JobRepositoryInterface,
	userID int,
	subject, message string,
) {
	if userRepo == nil || jobRepo == nil {
		return
	}
	user, err := userRepo.GetByID(ctx, userID)
	if err != nil || user == nil || !user.NotifyEmail || user.Email == "" {
		return
	}
	payload, err := json.Marshal(emailJobPayload{
		Name: user.Name, Email: user.Email, Subject: subject, Message: message,
	})
	if err != nil {
		return
	}
	_, _ = jobRepo.Enqueue(ctx, &entities.Job{
		Type:    entities.JobSendEmail,
		Payload: string(payload),
	})
}

// HandleNotify é o handler do job notify.
func (d *NotificationDispatcher) HandleNotify(ctx context.Context, payload string) error {
	var p notifyJobPayload
	if err := json.Unmarshal([]byte(payload), &p); err != nil {
		return fmt.Errorf("invalid notify payload: %w", err)
	}
	switch p.Kind {
	case "assignment":
		return d.handleAssignment(ctx, &p)
	default:
		return nil
	}
}

// handleAssignment notifica os novos responsáveis de um item.
func (d *NotificationDispatcher) handleAssignment(ctx context.Context, p *notifyJobPayload) error {
	userIDs := parsePersonIDs(p.NewValue)
	if len(userIDs) == 0 {
		return nil
	}
	item, err := d.boardRepo.GetItem(ctx, p.ItemID)
	if err != nil {
		return fmt.Errorf("failed to get item: %w", err)
	}
	if item == nil {
		return nil // item já não existe; nada a notificar
	}
	actorName := "Alguém"
	if p.ActorID > 0 {
		if actor, aErr := d.userRepo.GetByID(ctx, p.ActorID); aErr == nil && actor != nil {
			actorName = actor.Name
		}
	}
	message := fmt.Sprintf("%s atribuiu você ao item %q.", actorName, item.Name)
	for _, uid := range userIDs {
		if uid == p.ActorID {
			continue // não notifica quem se auto-atribuiu
		}
		if _, err := d.notificationRepo.Create(ctx, &entities.Notification{
			UserID:    uid,
			ActorID:   p.ActorID,
			ItemID:    p.ItemID,
			BoardID:   p.BoardID,
			Type:      "assignment",
			Message:   message,
			CreatedAt: time.Now(),
		}); err != nil {
			return fmt.Errorf("failed to create assignment notification: %w", err)
		}
		EnqueueEmailIfAllowed(ctx, d.userRepo, d.jobRepo, uid, "Você foi atribuído a um item", message)
	}
	return nil
}

// HandleSendEmail é o handler do job send_email.
func (d *NotificationDispatcher) HandleSendEmail(ctx context.Context, payload string) error {
	var p emailJobPayload
	if err := json.Unmarshal([]byte(payload), &p); err != nil {
		return fmt.Errorf("invalid send_email payload: %w", err)
	}
	if p.Email == "" {
		return nil
	}
	return d.email.SendNotificationMail(p.Name, p.Email, p.Subject, p.Message)
}

// parsePersonIDs extrai IDs de usuário do valor serializado de uma coluna
// person: `["3","7"]`, `[3,7]` ou `"3"`.
func parsePersonIDs(raw string) []int {
	if raw == "" {
		return nil
	}
	var ids []int
	var arr []interface{}
	if err := json.Unmarshal([]byte(raw), &arr); err == nil {
		for _, v := range arr {
			switch t := v.(type) {
			case string:
				if id, err := strconv.Atoi(t); err == nil {
					ids = append(ids, id)
				}
			case float64:
				ids = append(ids, int(t))
			}
		}
		return ids
	}
	if id, err := strconv.Atoi(raw); err == nil {
		ids = append(ids, id)
	}
	return ids
}
