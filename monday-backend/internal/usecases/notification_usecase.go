package usecases

import (
	"context"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

type NotificationUseCase struct {
	repo     interfaces.NotificationRepositoryInterface
	userRepo interfaces.UserRepositoryInterface
}

func NewNotificationUseCase(repo interfaces.NotificationRepositoryInterface, userRepo interfaces.UserRepositoryInterface) *NotificationUseCase {
	return &NotificationUseCase{repo: repo, userRepo: userRepo}
}

func (uc *NotificationUseCase) List(ctx context.Context, userID, limit, offset int) ([]*entities.NotificationResponse, error) {
	list, err := uc.repo.ListByUser(ctx, userID, limit, offset)
	if err != nil {
		return nil, err
	}

	// Resolve actor names in batch.
	actorIDs := map[int]bool{}
	for _, n := range list {
		if n.ActorID > 0 {
			actorIDs[n.ActorID] = true
		}
	}
	actorNames := map[int]string{}
	for id := range actorIDs {
		if u, err := uc.userRepo.GetByID(ctx, id); err == nil && u != nil {
			actorNames[id] = u.Name
		}
	}

	res := make([]*entities.NotificationResponse, 0, len(list))
	for _, n := range list {
		res = append(res, &entities.NotificationResponse{
			ID:        n.ID,
			UserID:    n.UserID,
			ActorID:   n.ActorID,
			ActorName: actorNames[n.ActorID],
			ItemID:    n.ItemID,
			BoardID:   n.BoardID,
			DocID:     n.DocID,
			Type:      n.Type,
			Message:   n.Message,
			Read:      n.Read,
			CreatedAt: n.CreatedAt,
		})
	}
	return res, nil
}

func (uc *NotificationUseCase) MarkRead(ctx context.Context, userID, notifID int) error {
	return uc.repo.MarkRead(ctx, notifID, userID)
}

// SetEmailPreference liga/desliga o recebimento de notificações por e-mail.
func (uc *NotificationUseCase) SetEmailPreference(ctx context.Context, userID int, enabled bool) error {
	user, err := uc.userRepo.GetByID(ctx, userID)
	if err != nil || user == nil {
		return err
	}
	user.NotifyEmail = enabled
	_, err = uc.userRepo.Update(ctx, user.ID, user)
	return err
}

func (uc *NotificationUseCase) MarkAllRead(ctx context.Context, userID int) error {
	return uc.repo.MarkAllRead(ctx, userID)
}

func (uc *NotificationUseCase) CountUnread(ctx context.Context, userID int) (int, error) {
	return uc.repo.CountUnread(ctx, userID)
}
