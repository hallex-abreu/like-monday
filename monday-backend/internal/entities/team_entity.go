package entities

import "time"

// Team é uma equipe dentro de uma conta (agrupamento de usuários, estilo monday).
type Team struct {
	ID        int       `json:"id" gorm:"primaryKey"`
	AccountID int       `json:"account_id" gorm:"index;not null"`
	Name      string    `json:"name" gorm:"size:255;not null"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (Team) TableName() string { return "teams" }

// TeamMember vincula um usuário a uma equipe.
type TeamMember struct {
	ID     int `json:"id" gorm:"primaryKey"`
	TeamID int `json:"team_id" gorm:"index;not null"`
	UserID int `json:"user_id" gorm:"index;not null"`
}

func (TeamMember) TableName() string { return "team_members" }

type CreateTeamRequest struct {
	Name string `json:"name" validate:"required,min=2,max=255"`
}

type UpdateTeamRequest struct {
	Name string `json:"name" validate:"required,min=2,max=255"`
}

type AddTeamMemberRequest struct {
	UserID int `json:"user_id" validate:"required"`
}

// TeamResponse inclui os ids dos membros para o frontend compor a listagem
// (a página de gestão cruza com a lista de usuários da conta).
type TeamResponse struct {
	ID        int   `json:"id"`
	Name      string `json:"name"`
	MemberIDs []int `json:"member_ids"`
}

func (t *Team) ToResponse(memberIDs []int) *TeamResponse {
	if memberIDs == nil {
		memberIDs = []int{}
	}
	return &TeamResponse{ID: t.ID, Name: t.Name, MemberIDs: memberIDs}
}
