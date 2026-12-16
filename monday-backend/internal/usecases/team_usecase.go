package usecases

import (
	"context"
	"errors"
	"fmt"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

type TeamUseCase struct {
	teamRepo interfaces.TeamRepositoryInterface
	userRepo interfaces.UserRepositoryInterface
}

func NewTeamUseCase(teamRepo interfaces.TeamRepositoryInterface, userRepo interfaces.UserRepositoryInterface) *TeamUseCase {
	return &TeamUseCase{teamRepo: teamRepo, userRepo: userRepo}
}

// actor devolve o usuário autenticado. manage=true exige a permissão
// teams.manage (owner/admin sempre têm; demais papéis conforme a matriz).
func (uc *TeamUseCase) actor(ctx context.Context, actorID int, manage bool) (*entities.User, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	if manage && !allowed(ctx, actor, PermTeamsManage) {
		return nil, errors.New("forbidden")
	}
	return actor, nil
}

func (uc *TeamUseCase) CreateTeam(ctx context.Context, actorID int, req *entities.CreateTeamRequest) (*entities.TeamResponse, error) {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return nil, err
	}
	team, err := uc.teamRepo.CreateTeam(ctx, &entities.Team{
		AccountID: actor.AccountID,
		Name:      req.Name,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create team: %w", err)
	}
	return team.ToResponse(nil), nil
}

func (uc *TeamUseCase) ListTeams(ctx context.Context, actorID int) ([]*entities.TeamResponse, error) {
	actor, err := uc.actor(ctx, actorID, false)
	if err != nil {
		return nil, err
	}
	teams, err := uc.teamRepo.ListTeamsByAccount(ctx, actor.AccountID)
	if err != nil {
		return nil, fmt.Errorf("failed to list teams: %w", err)
	}
	memberships, err := uc.teamRepo.ListMembershipsByAccount(ctx, actor.AccountID)
	if err != nil {
		return nil, fmt.Errorf("failed to list team members: %w", err)
	}
	byTeam := make(map[int][]int)
	for _, m := range memberships {
		byTeam[m.TeamID] = append(byTeam[m.TeamID], m.UserID)
	}
	res := make([]*entities.TeamResponse, 0, len(teams))
	for _, t := range teams {
		res = append(res, t.ToResponse(byTeam[t.ID]))
	}
	return res, nil
}

// team carrega uma equipe garantindo que pertence à conta do ator.
func (uc *TeamUseCase) team(ctx context.Context, actor *entities.User, teamID int) (*entities.Team, error) {
	team, err := uc.teamRepo.GetTeam(ctx, teamID)
	if err != nil {
		return nil, fmt.Errorf("failed to get team: %w", err)
	}
	if team == nil || team.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	return team, nil
}

func (uc *TeamUseCase) UpdateTeam(ctx context.Context, actorID, teamID int, req *entities.UpdateTeamRequest) (*entities.TeamResponse, error) {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return nil, err
	}
	team, err := uc.team(ctx, actor, teamID)
	if err != nil {
		return nil, err
	}
	team.Name = req.Name
	updated, err := uc.teamRepo.UpdateTeam(ctx, team)
	if err != nil {
		return nil, fmt.Errorf("failed to update team: %w", err)
	}
	return updated.ToResponse(nil), nil
}

func (uc *TeamUseCase) DeleteTeam(ctx context.Context, actorID, teamID int) error {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return err
	}
	if _, err := uc.team(ctx, actor, teamID); err != nil {
		return err
	}
	return uc.teamRepo.DeleteTeam(ctx, teamID)
}

func (uc *TeamUseCase) AddMember(ctx context.Context, actorID, teamID, userID int) error {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return err
	}
	if _, err := uc.team(ctx, actor, teamID); err != nil {
		return err
	}
	user, err := uc.userRepo.GetByID(ctx, userID)
	if err != nil {
		return fmt.Errorf("failed to get user: %w", err)
	}
	if user == nil || user.AccountID != actor.AccountID {
		return errors.New("not_found")
	}
	return uc.teamRepo.AddMember(ctx, teamID, userID)
}

func (uc *TeamUseCase) RemoveMember(ctx context.Context, actorID, teamID, userID int) error {
	actor, err := uc.actor(ctx, actorID, true)
	if err != nil {
		return err
	}
	if _, err := uc.team(ctx, actor, teamID); err != nil {
		return err
	}
	return uc.teamRepo.RemoveMember(ctx, teamID, userID)
}
