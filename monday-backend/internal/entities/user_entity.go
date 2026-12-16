package entities

import "time"

// Papéis dentro de uma conta (espelha os papéis do Monday).
const (
	RoleOwner  = "owner"
	RoleAdmin  = "admin"
	RoleMember = "member"
	RoleViewer = "viewer"
	RoleGuest  = "guest"
)

// Status do usuário.
const (
	StatusActive  = "active"  // já definiu a própria senha
	StatusPending = "pending" // criado pelo admin, aguardando primeiro acesso
)

// User é um usuário pertencente a uma conta.
type User struct {
	ID          int    `json:"id" gorm:"primaryKey"`
	AccountID   int    `json:"account_id" gorm:"index;not null"`
	Name        string `json:"name" gorm:"size:255;not null"`
	Email       string `json:"email" gorm:"size:255;uniqueIndex;not null"`
	Password    string `json:"-" gorm:"size:255"`
	Role        string `json:"role" gorm:"size:32;not null;default:member"`
	Status      string `json:"status" gorm:"size:32;not null;default:active"`
	PhotoURL    string `json:"photo_url" gorm:"size:500"`
	RecoverCode string `json:"-" gorm:"size:128;index"`
	// RecoverCodeExpiresAt define a validade do código de recuperação (uso único, 1h).
	RecoverCodeExpiresAt *time.Time `json:"-"`
	VerifiedUser         bool       `json:"verified_user" gorm:"default:false"`
	// NotifyEmail controla se o usuário recebe notificações também por e-mail.
	NotifyEmail bool `json:"notify_email" gorm:"default:true"`
	// InvitedByID guarda quem convidou o usuário (0 = self-signup/dono).
	InvitedByID int       `json:"-" gorm:"default:0"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func (User) TableName() string { return "users" }

// CreateEmployeeRequest é o payload do admin/dono ao cadastrar um funcionário.
type CreateEmployeeRequest struct {
	Name  string `json:"name" validate:"required,min=2,max=255"`
	Email string `json:"email" validate:"required,email,max=255"`
	Role  string `json:"role" validate:"omitempty,oneof=admin member viewer guest"`
}

// UserResponse é a representação pública de um usuário.
type UserResponse struct {
	ID           int       `json:"id"`
	AccountID    int       `json:"account_id"`
	Name         string    `json:"name"`
	Email        string    `json:"email"`
	Role         string    `json:"role"`
	Status       string    `json:"status"`
	PhotoURL     string    `json:"photo_url"`
	VerifiedUser bool      `json:"verified_user"`
	NotifyEmail  bool      `json:"notify_email"`
	CreatedAt    time.Time `json:"created_at"`
	// InvitedBy é o nome de quem convidou (resolvido na listagem; vazio = self-signup).
	InvitedBy string `json:"invited_by,omitempty"`
}

func (u *User) ToResponse() *UserResponse {
	return &UserResponse{
		ID:           u.ID,
		AccountID:    u.AccountID,
		Name:         u.Name,
		Email:        u.Email,
		Role:         u.Role,
		Status:       u.Status,
		PhotoURL:     u.PhotoURL,
		VerifiedUser: u.VerifiedUser,
		NotifyEmail:  u.NotifyEmail,
		CreatedAt:    u.CreatedAt,
	}
}
