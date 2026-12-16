package usecases

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/utils"
)

type EmployeeUseCase struct {
	userRepo interfaces.UserRepositoryInterface
	emailer  interfaces.EmailAdapterInterface
}

func NewEmployeeUseCase(userRepo interfaces.UserRepositoryInterface, emailer interfaces.EmailAdapterInterface) *EmployeeUseCase {
	return &EmployeeUseCase{userRepo: userRepo, emailer: emailer}
}

// CreateEmployee permite que o dono/admin cadastre um funcionário sob a sua conta.
// Gera uma senha temporária e envia por e-mail (status pending até o primeiro acesso).
func (uc *EmployeeUseCase) CreateEmployee(ctx context.Context, actorID int, req *entities.CreateEmployeeRequest) (*entities.UserResponse, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	// Convite exige a permissão users.invite (owner/admin sempre têm;
	// demais papéis conforme a matriz da conta).
	if !allowed(ctx, actor, PermUsersInvite) {
		return nil, errors.New("forbidden")
	}

	existing, err := uc.userRepo.GetByEmail(ctx, req.Email)
	if err != nil {
		return nil, fmt.Errorf("failed to check email: %w", err)
	}
	if existing != nil {
		return nil, errors.New("email_already_registered")
	}

	tempPwd, err := utils.GenerateTempPassword()
	if err != nil {
		return nil, fmt.Errorf("failed to generate temp password: %w", err)
	}
	hash, err := utils.HashPassword(tempPwd)
	if err != nil {
		return nil, fmt.Errorf("failed to hash password: %w", err)
	}

	role := strings.TrimSpace(req.Role)
	if role == "" {
		role = entities.RoleMember
	}

	now := time.Now()
	employee, err := uc.userRepo.Create(ctx, &entities.User{
		AccountID:    actor.AccountID,
		Name:         req.Name,
		Email:        req.Email,
		Password:     hash,
		Role:         role,
		Status:       entities.StatusPending,
		VerifiedUser: false,
		InvitedByID:  actor.ID,
		CreatedAt:    now,
		UpdatedAt:    now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create employee: %w", err)
	}

	if uc.emailer != nil {
		if err := uc.emailer.SendEmployeeInviteMail(tempPwd, employee.Name, employee.Email); err != nil {
			return nil, fmt.Errorf("failed to send invite email: %w", err)
		}
	}

	return employee.ToResponse(), nil
}

// ListEmployees lista todos os usuários da conta do solicitante.
func (uc *EmployeeUseCase) ListEmployees(ctx context.Context, actorID int) ([]*entities.UserResponse, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}

	users, err := uc.userRepo.ListByAccount(ctx, actor.AccountID)
	if err != nil {
		return nil, fmt.Errorf("failed to list employees: %w", err)
	}

	// Resolve "convidado por" com os próprios usuários da conta (mesma lista).
	nameByID := make(map[int]string, len(users))
	for _, u := range users {
		nameByID[u.ID] = u.Name
	}

	res := make([]*entities.UserResponse, 0, len(users))
	for _, u := range users {
		r := u.ToResponse()
		if u.InvitedByID != 0 {
			r.InvitedBy = nameByID[u.InvitedByID]
		}
		res = append(res, r)
	}
	return res, nil
}

// DeleteEmployee remove um funcionário da conta (owner/admin apenas, não pode remover o dono).
// UpdateEmployeeRole altera o papel de um membro (história 1.1.2 do PRD).
// Regras: só owner/admin; ninguém altera o owner nem o próprio papel;
// promover a owner só via transferência de conta.
func (uc *EmployeeUseCase) UpdateEmployeeRole(ctx context.Context, actorID, employeeID int, role string) (*entities.UserResponse, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	if actor.Role != entities.RoleOwner && actor.Role != entities.RoleAdmin {
		return nil, errors.New("forbidden")
	}
	if actorID == employeeID {
		return nil, errors.New("cannot_change_own_role")
	}

	target, err := uc.userRepo.GetByID(ctx, employeeID)
	if err != nil {
		return nil, fmt.Errorf("failed to get employee: %w", err)
	}
	if target == nil || target.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	if target.Role == entities.RoleOwner {
		return nil, errors.New("cannot_change_owner_role")
	}

	target.Role = role
	updated, err := uc.userRepo.Update(ctx, target.ID, target)
	if err != nil {
		return nil, fmt.Errorf("failed to update role: %w", err)
	}
	return updated.ToResponse(), nil
}

func (uc *EmployeeUseCase) DeleteEmployee(ctx context.Context, actorID int, employeeID int) error {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return errors.New("unauthorized")
	}
	if actor.Role != entities.RoleOwner && actor.Role != entities.RoleAdmin {
		return errors.New("forbidden")
	}

	target, err := uc.userRepo.GetByID(ctx, employeeID)
	if err != nil {
		return fmt.Errorf("failed to get employee: %w", err)
	}
	if target == nil || target.AccountID != actor.AccountID {
		return errors.New("not_found")
	}
	if target.Role == entities.RoleOwner {
		return errors.New("cannot_delete_owner")
	}

	return uc.userRepo.Delete(ctx, employeeID)
}
