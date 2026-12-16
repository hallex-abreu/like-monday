package usecases

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/lib"
)

type DocUseCase struct {
	docRepo          interfaces.DocRepositoryInterface
	workspaceRepo    interfaces.WorkspaceRepositoryInterface
	userRepo         interfaces.UserRepositoryInterface
	notificationRepo interfaces.NotificationRepositoryInterface
	jobRepo          interfaces.JobRepositoryInterface
}

func NewDocUseCase(
	docRepo interfaces.DocRepositoryInterface,
	workspaceRepo interfaces.WorkspaceRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
	notificationRepo interfaces.NotificationRepositoryInterface,
	jobRepo interfaces.JobRepositoryInterface,
) *DocUseCase {
	return &DocUseCase{
		docRepo:          docRepo,
		workspaceRepo:    workspaceRepo,
		userRepo:         userRepo,
		notificationRepo: notificationRepo,
		jobRepo:          jobRepo,
	}
}

func (uc *DocUseCase) actor(ctx context.Context, actorID int) (*entities.User, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	return actor, nil
}

// assertDocAccess garante que o doc pertence à conta do solicitante.
func (uc *DocUseCase) assertDocAccess(ctx context.Context, actorID, docID int) (*entities.Doc, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	doc, err := uc.docRepo.GetDoc(ctx, docID)
	if err != nil {
		return nil, fmt.Errorf("failed to get doc: %w", err)
	}
	if doc == nil || doc.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	return doc, nil
}

// assertDocWrite garante que o doc pertence à conta E que o role permite editar
// conteúdo (owner/admin/member). viewer/guest recebem "forbidden".
// Devolve também o ator (usado p/ notificações de menção).
func (uc *DocUseCase) assertDocWrite(ctx context.Context, actorID, docID int) (*entities.Doc, *entities.User, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, nil, err
	}
	if !canEditContent(ctx, actor) {
		return nil, nil, errors.New("forbidden")
	}
	doc, err := uc.docRepo.GetDoc(ctx, docID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to get doc: %w", err)
	}
	if doc == nil || doc.AccountID != actor.AccountID {
		return nil, nil, errors.New("not_found")
	}
	return doc, actor, nil
}

// CreateDoc cria um documento vazio dentro de um workspace. Requer owner/admin
// (mesma política do ciclo de vida de boards).
func (uc *DocUseCase) CreateDoc(ctx context.Context, actorID int, req *entities.CreateDocRequest) (*entities.DocResponse, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if !canManageBoards(ctx, actor) {
		return nil, errors.New("forbidden")
	}

	ws, err := uc.workspaceRepo.GetByID(ctx, req.WorkspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to get workspace: %w", err)
	}
	if ws == nil || ws.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}

	title := req.Title
	if title == "" {
		title = "Documento sem título"
	}
	now := time.Now()
	doc, err := uc.docRepo.CreateDoc(ctx, &entities.Doc{
		WorkspaceID: req.WorkspaceID,
		AccountID:   actor.AccountID,
		Title:       title,
		Content:     "",
		CreatedAt:   now,
		UpdatedAt:   now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create doc: %w", err)
	}
	return doc.ToResponse(), nil
}

// GetDoc retorna o documento completo (com conteúdo).
func (uc *DocUseCase) GetDoc(ctx context.Context, actorID, docID int) (*entities.DocFullResponse, error) {
	doc, err := uc.assertDocAccess(ctx, actorID, docID)
	if err != nil {
		return nil, err
	}
	return doc.ToFullResponse(), nil
}

// ListDocs retorna os documentos de um workspace (resumo).
func (uc *DocUseCase) ListDocs(ctx context.Context, actorID, workspaceID int) ([]*entities.DocResponse, error) {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	ws, err := uc.workspaceRepo.GetByID(ctx, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("failed to get workspace: %w", err)
	}
	if ws == nil || ws.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	list, err := uc.docRepo.ListDocsByWorkspace(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	res := make([]*entities.DocResponse, 0, len(list))
	for _, d := range list {
		res = append(res, d.ToResponse())
	}
	return res, nil
}

// UpdateDoc atualiza título e/ou conteúdo (autosave). Merge parcial.
// Menções (@usuário) recém-adicionadas ao conteúdo geram notificação.
func (uc *DocUseCase) UpdateDoc(ctx context.Context, actorID, docID int, req *entities.UpdateDocRequest) (*entities.DocFullResponse, error) {
	doc, actor, err := uc.assertDocWrite(ctx, actorID, docID)
	if err != nil {
		return nil, err
	}
	oldMentions := extractMentionIDs(doc.Content)
	if req.Title != nil {
		doc.Title = *req.Title
	}
	if req.Content != nil {
		// Sanitiza links/HTML no servidor: não confiamos no cliente contra XSS.
		doc.Content = lib.SanitizeDocContent(*req.Content)
	}
	doc.UpdatedAt = time.Now()
	updated, err := uc.docRepo.UpdateDoc(ctx, doc)
	if err != nil {
		return nil, fmt.Errorf("failed to update doc: %w", err)
	}
	if req.Content != nil {
		// Best-effort: falha de notificação não derruba o autosave.
		uc.notifyNewMentions(ctx, actor, updated, oldMentions)
	}
	return updated.ToFullResponse(), nil
}

// extractMentionIDs varre o JSON do Tiptap coletando ids de nós de menção.
func extractMentionIDs(content string) map[int]bool {
	ids := make(map[int]bool)
	if content == "" {
		return ids
	}
	var root interface{}
	if err := json.Unmarshal([]byte(content), &root); err != nil {
		return ids
	}
	var walk func(node interface{})
	walk = func(node interface{}) {
		switch n := node.(type) {
		case map[string]interface{}:
			if n["type"] == "mention" {
				if attrs, ok := n["attrs"].(map[string]interface{}); ok {
					// O Tiptap serializa o id como string ou número.
					switch id := attrs["id"].(type) {
					case float64:
						ids[int(id)] = true
					case string:
						if v, err := strconv.Atoi(id); err == nil {
							ids[v] = true
						}
					}
				}
			}
			for _, v := range n {
				walk(v)
			}
		case []interface{}:
			for _, v := range n {
				walk(v)
			}
		}
	}
	walk(root)
	return ids
}

// notifyNewMentions notifica usuários mencionados pela primeira vez no doc.
func (uc *DocUseCase) notifyNewMentions(ctx context.Context, actor *entities.User, doc *entities.Doc, oldMentions map[int]bool) {
	if uc.notificationRepo == nil {
		return
	}
	newMentions := extractMentionIDs(doc.Content)
	for userID := range newMentions {
		if oldMentions[userID] || userID == actor.ID {
			continue
		}
		// Só notifica usuários da mesma conta (menção órfã/importada é ignorada).
		target, err := uc.userRepo.GetByID(ctx, userID)
		if err != nil || target == nil || target.AccountID != actor.AccountID {
			continue
		}
		message := actor.Name + " mencionou você no documento \"" + doc.Title + "\"."
		if _, err := uc.notificationRepo.Create(ctx, &entities.Notification{
			UserID:    userID,
			ActorID:   actor.ID,
			DocID:     doc.ID,
			Type:      "mention",
			Message:   message,
			CreatedAt: time.Now(),
		}); err != nil {
			continue
		}
		EnqueueEmailIfAllowed(ctx, uc.userRepo, uc.jobRepo, userID, "Você foi mencionado", message)
	}
}

// DeleteDoc remove um documento. Requer owner/admin.
func (uc *DocUseCase) DeleteDoc(ctx context.Context, actorID, docID int) error {
	actor, err := uc.actor(ctx, actorID)
	if err != nil {
		return err
	}
	if !canManageBoards(ctx, actor) {
		return errors.New("forbidden")
	}
	doc, err := uc.docRepo.GetDoc(ctx, docID)
	if err != nil {
		return fmt.Errorf("failed to get doc: %w", err)
	}
	if doc == nil || doc.AccountID != actor.AccountID {
		return errors.New("not_found")
	}
	return uc.docRepo.DeleteDoc(ctx, docID)
}
