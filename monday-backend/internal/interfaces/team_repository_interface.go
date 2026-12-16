package interfaces

import (
	"context"

	"friday/internal/entities"
)

type TeamRepositoryInterface interface {
	CreateTeam(ctx context.Context, team *entities.Team) (*entities.Team, error)
	GetTeam(ctx context.Context, id int) (*entities.Team, error)
	ListTeamsByAccount(ctx context.Context, accountID int) ([]*entities.Team, error)
	UpdateTeam(ctx context.Context, team *entities.Team) (*entities.Team, error)
	DeleteTeam(ctx context.Context, id int) error

	AddMember(ctx context.Context, teamID, userID int) error
	RemoveMember(ctx context.Context, teamID, userID int) error
	// ListMembershipsByAccount devolve todos os vínculos das equipes da conta
	// (para montar team -> member_ids numa query só).
	ListMembershipsByAccount(ctx context.Context, accountID int) ([]*entities.TeamMember, error)
	RemoveUserFromAllTeams(ctx context.Context, userID int) error
}
