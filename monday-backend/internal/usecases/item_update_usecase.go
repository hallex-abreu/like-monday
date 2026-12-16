package usecases

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"time"

	"friday/internal/entities"
	"friday/internal/events"
	"friday/internal/interfaces"
	"friday/internal/lib"
)

type ItemUpdateUseCase struct {
	updateRepo      interfaces.ItemUpdateRepositoryInterface
	boardRepo       interfaces.BoardRepositoryInterface
	userRepo        interfaces.UserRepositoryInterface
	notificationRepo interfaces.NotificationRepositoryInterface
	fileRepo        interfaces.FileRepositoryInterface
	publisher       *events.Publisher
	jobRepo         interfaces.JobRepositoryInterface
}

func NewItemUpdateUseCase(
	updateRepo interfaces.ItemUpdateRepositoryInterface,
	boardRepo interfaces.BoardRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
	notificationRepo interfaces.NotificationRepositoryInterface,
	fileRepo interfaces.FileRepositoryInterface,
	publisher *events.Publisher,
	jobRepo interfaces.JobRepositoryInterface,
) *ItemUpdateUseCase {
	return &ItemUpdateUseCase{
		updateRepo:      updateRepo,
		boardRepo:       boardRepo,
		userRepo:        userRepo,
		notificationRepo: notificationRepo,
		fileRepo:        fileRepo,
		publisher:       publisher,
		jobRepo:         jobRepo,
	}
}

// mentionScanPayload é o payload do evento comment_added e do job mention_scan.
type mentionScanPayload struct {
	AccountID int    `json:"account_id"`
	ActorID   int    `json:"actor_id"`
	ActorName string `json:"actor_name"`
	ItemID    int    `json:"item_id"`
	BoardID   int    `json:"board_id"`
	Body      string `json:"body"`
}

var mentionRe = regexp.MustCompile(`@([^\s@,!?]+)`)

// assertItemAccess garante que o item pertence à conta do solicitante.
func (uc *ItemUpdateUseCase) assertItemAccess(ctx context.Context, actorID, itemID int) (*entities.Item, *entities.User, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, nil, errors.New("unauthorized")
	}
	item, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to get item: %w", err)
	}
	if item == nil {
		return nil, nil, errors.New("not_found")
	}
	board, err := uc.boardRepo.GetBoard(ctx, item.BoardID)
	if err != nil {
		return nil, nil, err
	}
	if board == nil || board.AccountID != actor.AccountID {
		return nil, nil, errors.New("not_found")
	}
	return item, actor, nil
}

func (uc *ItemUpdateUseCase) Create(ctx context.Context, actorID, itemID int, req *entities.CreateUpdateRequest) (*entities.ItemUpdateResponse, error) {
	item, actor, err := uc.assertItemAccess(ctx, actorID, itemID)
	if err != nil {
		return nil, err
	}
	if !canEditContent(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	if req.Body == "" && req.FileID == 0 {
		return nil, errors.New("empty_update")
	}

	// Valida o anexo: precisa pertencer ao mesmo item e à conta do autor.
	var file *entities.FileUpload
	if req.FileID > 0 {
		file, err = uc.fileRepo.GetByID(ctx, req.FileID)
		if err != nil {
			return nil, fmt.Errorf("failed to get file: %w", err)
		}
		if file == nil || file.ItemID != itemID || file.AccountID != actor.AccountID {
			return nil, errors.New("not_found")
		}
	}

	// Sanitiza o HTML no servidor: não confiamos no cliente contra XSS.
	body := lib.SanitizeHTML(req.Body)

	created, err := uc.updateRepo.Create(ctx, &entities.ItemUpdate{
		ItemID:    itemID,
		UserID:    actor.ID,
		Body:      body,
		FileID:    req.FileID,
		CreatedAt: time.Now(),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create update: %w", err)
	}
	created.AuthorName = actor.Name
	if file != nil {
		created.FileName = file.OriginalName
		created.FileURL = file.URL
	}

	// Evento comment_added → o dispatcher enfileira o job de menções
	// (assíncrono com retry, em vez de goroutine fire-and-forget).
	if uc.publisher != nil {
		payload, _ := json.Marshal(mentionScanPayload{
			AccountID: actor.AccountID,
			ActorID:   actor.ID,
			ActorName: actor.Name,
			ItemID:    item.ID,
			BoardID:   item.BoardID,
			Body:      body,
		})
		uc.publisher.Publish(ctx, &entities.Event{
			AccountID:  actor.AccountID,
			BoardID:    item.BoardID,
			ItemID:     item.ID,
			ActorID:    actor.ID,
			Type:       entities.EventCommentAdded,
			EntityType: "comment",
			EntityID:   created.ID,
			Payload:    string(payload),
		})
	}

	return created.ToResponse(), nil
}

// HandleMentionScan é o handler do job mention_scan: varre @menções no corpo
// do comentário e notifica os membros mencionados.
func (uc *ItemUpdateUseCase) HandleMentionScan(ctx context.Context, payload string) error {
	if uc.notificationRepo == nil {
		return nil
	}
	var p mentionScanPayload
	if err := json.Unmarshal([]byte(payload), &p); err != nil {
		return fmt.Errorf("invalid mention_scan payload: %w", err)
	}
	matches := mentionRe.FindAllStringSubmatch(p.Body, -1)
	if len(matches) == 0 {
		return nil
	}
	members, err := uc.userRepo.ListByAccount(ctx, p.AccountID)
	if err != nil {
		return fmt.Errorf("failed to list members: %w", err)
	}
	seen := map[int]bool{}
	for _, m := range matches {
		namePart := m[1]
		for _, u := range members {
			if u.ID == p.ActorID || seen[u.ID] {
				continue
			}
			for _, part := range splitName(u.Name) {
				if equalFold(part, namePart) {
					seen[u.ID] = true
					message := p.ActorName + " mencionou você em um comentário."
					if _, err := uc.notificationRepo.Create(ctx, &entities.Notification{
						UserID:    u.ID,
						ActorID:   p.ActorID,
						ItemID:    p.ItemID,
						BoardID:   p.BoardID,
						Type:      "mention",
						Message:   message,
						CreatedAt: time.Now(),
					}); err != nil {
						return fmt.Errorf("failed to create mention notification: %w", err)
					}
					EnqueueEmailIfAllowed(ctx, uc.userRepo, uc.jobRepo, u.ID, "Você foi mencionado", message)
					break
				}
			}
		}
	}
	return nil
}

func splitName(name string) []string {
	var parts []string
	start := 0
	for i, r := range name {
		if r == ' ' {
			if i > start {
				parts = append(parts, name[start:i])
			}
			start = i + 1
		}
	}
	if start < len(name) {
		parts = append(parts, name[start:])
	}
	return parts
}

func equalFold(a, b string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := 0; i < len(a); i++ {
		ca, cb := a[i], b[i]
		if ca >= 'A' && ca <= 'Z' {
			ca += 32
		}
		if cb >= 'A' && cb <= 'Z' {
			cb += 32
		}
		if ca != cb {
			return false
		}
	}
	return true
}

func (uc *ItemUpdateUseCase) List(ctx context.Context, actorID, itemID int) ([]*entities.ItemUpdateResponse, error) {
	if _, _, err := uc.assertItemAccess(ctx, actorID, itemID); err != nil {
		return nil, err
	}
	list, err := uc.updateRepo.ListByItem(ctx, itemID)
	if err != nil {
		return nil, fmt.Errorf("failed to list updates: %w", err)
	}
	res := make([]*entities.ItemUpdateResponse, 0, len(list))
	for _, u := range list {
		res = append(res, u.ToResponse())
	}
	return res, nil
}
