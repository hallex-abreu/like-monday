package usecases

import (
	"context"
	"errors"
	"fmt"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

type OkrUseCase struct {
	okrRepo  interfaces.OkrRepositoryInterface
	userRepo interfaces.UserRepositoryInterface
}

func NewOkrUseCase(okrRepo interfaces.OkrRepositoryInterface, userRepo interfaces.UserRepositoryInterface) *OkrUseCase {
	return &OkrUseCase{okrRepo: okrRepo, userRepo: userRepo}
}

// actor devolve o usuário autenticado. write=true exige a permissão okrs.edit
// (default: owner/admin/member; configurável pela matriz da conta).
func (uc *OkrUseCase) actor(ctx context.Context, actorID int, write bool) (*entities.User, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	if write && !allowed(ctx, actor, PermOkrsEdit) {
		return nil, errors.New("forbidden")
	}
	return actor, nil
}

// Overview devolve pastas + objetivos (com KRs) da conta numa chamada só.
func (uc *OkrUseCase) Overview(ctx context.Context, actorID int) (*entities.OkrOverviewResponse, error) {
	actor, err := uc.actor(ctx, actorID, false)
	if err != nil {
		return nil, err
	}
	folders, err := uc.okrRepo.ListFoldersByAccount(ctx, actor.AccountID)
	if err != nil {
		return nil, fmt.Errorf("failed to list folders: %w", err)
	}
	objectives, err := uc.okrRepo.ListObjectivesByAccount(ctx, actor.AccountID)
	if err != nil {
		return nil, fmt.Errorf("failed to list objectives: %w", err)
	}
	krs, err := uc.okrRepo.ListKeyResultsByAccount(ctx, actor.AccountID)
	if err != nil {
		return nil, fmt.Errorf("failed to list key results: %w", err)
	}
	krsByObjective := make(map[int][]*entities.KeyResult)
	for _, k := range krs {
		krsByObjective[k.ObjectiveID] = append(krsByObjective[k.ObjectiveID], k)
	}
	res := &entities.OkrOverviewResponse{
		Folders:    make([]*entities.OkrFolderResponse, 0, len(folders)),
		Objectives: make([]*entities.ObjectiveResponse, 0, len(objectives)),
	}
	for _, f := range folders {
		res.Folders = append(res.Folders, f.ToResponse())
	}
	for _, o := range objectives {
		res.Objectives = append(res.Objectives, o.ToResponse(krsByObjective[o.ID]))
	}
	return res, nil
}

// ----- Pastas -----

func (uc *OkrUseCase) CreateFolder(ctx context.Context, actorID int, req *entities.CreateOkrFolderRequest) (*entities.OkrFolderResponse, error) {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return nil, err
	}
	folder, err := uc.okrRepo.CreateFolder(ctx, &entities.OkrFolder{
		AccountID: actor.AccountID,
		Name:      req.Name,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create folder: %w", err)
	}
	return folder.ToResponse(), nil
}

func (uc *OkrUseCase) folder(ctx context.Context, actor *entities.User, folderID int) (*entities.OkrFolder, error) {
	folder, err := uc.okrRepo.GetFolder(ctx, folderID)
	if err != nil {
		return nil, fmt.Errorf("failed to get folder: %w", err)
	}
	if folder == nil || folder.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	return folder, nil
}

func (uc *OkrUseCase) UpdateFolder(ctx context.Context, actorID, folderID int, req *entities.UpdateOkrFolderRequest) (*entities.OkrFolderResponse, error) {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return nil, err
	}
	folder, err := uc.folder(ctx, actor, folderID)
	if err != nil {
		return nil, err
	}
	folder.Name = req.Name
	updated, err := uc.okrRepo.UpdateFolder(ctx, folder)
	if err != nil {
		return nil, fmt.Errorf("failed to update folder: %w", err)
	}
	return updated.ToResponse(), nil
}

func (uc *OkrUseCase) DeleteFolder(ctx context.Context, actorID, folderID int) error {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return err
	}
	if _, err := uc.folder(ctx, actor, folderID); err != nil {
		return err
	}
	// Objetivos da pasta sobrevivem (vão para "sem pasta").
	if err := uc.okrRepo.ClearFolder(ctx, folderID); err != nil {
		return fmt.Errorf("failed to unlink objectives: %w", err)
	}
	return uc.okrRepo.DeleteFolder(ctx, folderID)
}

// ----- Objetivos -----

func (uc *OkrUseCase) CreateObjective(ctx context.Context, actorID int, req *entities.CreateObjectiveRequest) (*entities.ObjectiveResponse, error) {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return nil, err
	}
	if req.FolderID != 0 {
		if _, err := uc.folder(ctx, actor, req.FolderID); err != nil {
			return nil, err
		}
	}
	obj, err := uc.okrRepo.CreateObjective(ctx, &entities.Objective{
		AccountID:   actor.AccountID,
		FolderID:    req.FolderID,
		Name:        req.Name,
		Description: req.Description,
		OwnerID:     req.OwnerID,
		Quarter:     req.Quarter,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create objective: %w", err)
	}
	return obj.ToResponse(nil), nil
}

func (uc *OkrUseCase) objective(ctx context.Context, actor *entities.User, objectiveID int) (*entities.Objective, error) {
	obj, err := uc.okrRepo.GetObjective(ctx, objectiveID)
	if err != nil {
		return nil, fmt.Errorf("failed to get objective: %w", err)
	}
	if obj == nil || obj.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	return obj, nil
}

func (uc *OkrUseCase) UpdateObjective(ctx context.Context, actorID, objectiveID int, req *entities.UpdateObjectiveRequest) (*entities.ObjectiveResponse, error) {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return nil, err
	}
	obj, err := uc.objective(ctx, actor, objectiveID)
	if err != nil {
		return nil, err
	}
	if req.FolderID != nil {
		if *req.FolderID != 0 {
			if _, err := uc.folder(ctx, actor, *req.FolderID); err != nil {
				return nil, err
			}
		}
		obj.FolderID = *req.FolderID
	}
	if req.Name != nil {
		obj.Name = *req.Name
	}
	if req.Description != nil {
		obj.Description = *req.Description
	}
	if req.OwnerID != nil {
		obj.OwnerID = *req.OwnerID
	}
	if req.Quarter != nil {
		obj.Quarter = *req.Quarter
	}
	updated, err := uc.okrRepo.UpdateObjective(ctx, obj)
	if err != nil {
		return nil, fmt.Errorf("failed to update objective: %w", err)
	}
	krs, err := uc.okrRepo.ListKeyResultsByObjective(ctx, objectiveID)
	if err != nil {
		return nil, fmt.Errorf("failed to list key results: %w", err)
	}
	return updated.ToResponse(krs), nil
}

func (uc *OkrUseCase) DeleteObjective(ctx context.Context, actorID, objectiveID int) error {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return err
	}
	if _, err := uc.objective(ctx, actor, objectiveID); err != nil {
		return err
	}
	return uc.okrRepo.DeleteObjective(ctx, objectiveID)
}

// ----- Key results -----

func (uc *OkrUseCase) CreateKeyResult(ctx context.Context, actorID, objectiveID int, req *entities.CreateKeyResultRequest) (*entities.KeyResultResponse, error) {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return nil, err
	}
	if _, err := uc.objective(ctx, actor, objectiveID); err != nil {
		return nil, err
	}
	kr, err := uc.okrRepo.CreateKeyResult(ctx, &entities.KeyResult{
		ObjectiveID: objectiveID,
		Title:       req.Title,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create key result: %w", err)
	}
	return kr.ToResponse(), nil
}

func (uc *OkrUseCase) UpdateKeyResult(ctx context.Context, actorID, objectiveID, krID int, req *entities.UpdateKeyResultRequest) (*entities.KeyResultResponse, error) {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return nil, err
	}
	if _, err := uc.objective(ctx, actor, objectiveID); err != nil {
		return nil, err
	}
	kr, err := uc.okrRepo.GetKeyResult(ctx, krID)
	if err != nil {
		return nil, fmt.Errorf("failed to get key result: %w", err)
	}
	if kr == nil || kr.ObjectiveID != objectiveID {
		return nil, errors.New("not_found")
	}
	if req.Title != nil {
		kr.Title = *req.Title
	}
	if req.Progress != nil {
		kr.Progress = *req.Progress
	}
	updated, err := uc.okrRepo.UpdateKeyResult(ctx, kr)
	if err != nil {
		return nil, fmt.Errorf("failed to update key result: %w", err)
	}
	return updated.ToResponse(), nil
}

func (uc *OkrUseCase) DeleteKeyResult(ctx context.Context, actorID, objectiveID, krID int) error {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return err
	}
	if _, err := uc.objective(ctx, actor, objectiveID); err != nil {
		return err
	}
	kr, err := uc.okrRepo.GetKeyResult(ctx, krID)
	if err != nil {
		return fmt.Errorf("failed to get key result: %w", err)
	}
	if kr == nil || kr.ObjectiveID != objectiveID {
		return errors.New("not_found")
	}
	return uc.okrRepo.DeleteKeyResult(ctx, krID)
}
