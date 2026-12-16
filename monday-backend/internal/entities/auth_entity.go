package entities

// RegisterRequest cria uma nova conta + usuário dono (self-signup).
type RegisterRequest struct {
	Name        string `json:"name" validate:"required,min=2,max=255"`
	Email       string `json:"email" validate:"required,email,max=255"`
	Password    string `json:"password" validate:"required,min=6,max=255"`
	AccountName string `json:"account_name" validate:"required,min=2,max=255"`
}

type LoginRequest struct {
	Email    string `json:"email" validate:"required,email,max=255"`
	Password string `json:"password" validate:"required,min=6,max=255"`
}

// GoogleLoginRequest carrega o ID token (JWT) emitido pelo Google Identity
// Services no frontend. O backend valida o token e emite o JWT de login.
type GoogleLoginRequest struct {
	Credential string `json:"credential" validate:"required"`
}

type AuthUserResponse struct {
	ID        int    `json:"id"`
	AccountID int    `json:"account_id"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	Status    string `json:"status"`
	PhotoURL  string `json:"photo_url"`
}

func (u *User) ToAuthResponse() *AuthUserResponse {
	return &AuthUserResponse{
		ID:        u.ID,
		AccountID: u.AccountID,
		Name:      u.Name,
		Email:     u.Email,
		Role:      u.Role,
		Status:    u.Status,
		PhotoURL:  u.PhotoURL,
	}
}

// ChangePasswordRequest é o payload do usuário autenticado para definir nova senha
// (usado também no primeiro acesso, quando a conta está com senha temporária).
type ChangePasswordRequest struct {
	NewPassword string `json:"new_password" validate:"required,min=6,max=255"`
}

// UpdateProfileRequest é o payload do usuário autenticado para editar o próprio perfil.
type UpdateProfileRequest struct {
	Name string `json:"name" validate:"required,min=2,max=255"`
}

type LoginResponse struct {
	Token string            `json:"token"`
	User  *AuthUserResponse `json:"user"`
}
