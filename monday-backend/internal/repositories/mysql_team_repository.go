package repositories

import (
	"context"
	"errors"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlTeamRepository struct {
	db *gorm.DB
}

func NewMySQLTeamRepository(db *gorm.DB) interfaces.TeamRepositoryInterface {
	return &mysqlTeamRepository{db: db}
}

func (r *mysqlTeamRepository) CreateTeam(ctx context.Context, team *entities.Team) (*entities.Team, error) {
	if err := r.db.WithContext(ctx).Create(team).Error; err != nil {
		return nil, err
	}
	return team, nil
}

func (r *mysqlTeamRepository) GetTeam(ctx context.Context, id int) (*entities.Team, error) {
	var team entities.Team
	err := r.db.WithContext(ctx).First(&team, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &team, nil
}

func (r *mysqlTeamRepository) ListTeamsByAccount(ctx context.Context, accountID int) ([]*entities.Team, error) {
	var list []*entities.Team
	err := r.db.WithContext(ctx).
		Where("account_id = ?", accountID).
		Order("name ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlTeamRepository) UpdateTeam(ctx context.Context, team *entities.Team) (*entities.Team, error) {
	if err := r.db.WithContext(ctx).Save(team).Error; err != nil {
		return nil, err
	}
	return team, nil
}

func (r *mysqlTeamRepository) DeleteTeam(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("team_id = ?", id).Delete(&entities.TeamMember{}).Error; err != nil {
			return err
		}
		return tx.Delete(&entities.Team{}, id).Error
	})
}

func (r *mysqlTeamRepository) AddMember(ctx context.Context, teamID, userID int) error {
	// Idempotente: não duplica vínculo existente.
	var count int64
	if err := r.db.WithContext(ctx).Model(&entities.TeamMember{}).
		Where("team_id = ? AND user_id = ?", teamID, userID).
		Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	return r.db.WithContext(ctx).Create(&entities.TeamMember{TeamID: teamID, UserID: userID}).Error
}

func (r *mysqlTeamRepository) RemoveMember(ctx context.Context, teamID, userID int) error {
	return r.db.WithContext(ctx).
		Where("team_id = ? AND user_id = ?", teamID, userID).
		Delete(&entities.TeamMember{}).Error
}

func (r *mysqlTeamRepository) ListMembershipsByAccount(ctx context.Context, accountID int) ([]*entities.TeamMember, error) {
	var list []*entities.TeamMember
	err := r.db.WithContext(ctx).
		Joins("JOIN teams ON teams.id = team_members.team_id").
		Where("teams.account_id = ?", accountID).
		Find(&list).Error
	return list, err
}

func (r *mysqlTeamRepository) RemoveUserFromAllTeams(ctx context.Context, userID int) error {
	return r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Delete(&entities.TeamMember{}).Error
}
