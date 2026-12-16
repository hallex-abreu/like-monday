package usecases

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/utils"

	"google.golang.org/api/idtoken"
)

type AuthUseCase struct {
	accountRepo    interfaces.AccountRepositoryInterface
	userRepo       interfaces.UserRepositoryInterface
	emailer        interfaces.EmailAdapterInterface
	jwtSecret      string
	googleClientID string
}

// loginTokenTTL define a validade do JWT de login (60 dias, igual ao livify).
const loginTokenTTL = 60 * 24 * time.Hour

// recoverCodeTTL define a validade do código de recuperação de senha.
const recoverCodeTTL = time.Hour

func NewAuthUseCase(
	accountRepo interfaces.AccountRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
	emailer interfaces.EmailAdapterInterface,
	jwtSecret string,
	googleClientID string,
) *AuthUseCase {
	return &AuthUseCase{
		accountRepo:    accountRepo,
		userRepo:       userRepo,
		emailer:        emailer,
		jwtSecret:      jwtSecret,
		googleClientID: googleClientID,
	}
}

// createAccountWithOwner cria uma conta e o usuário dono (owner) vinculado a ela.
// Compartilhado pelo self-signup (Register) e pelo login social (LoginWithGoogle).
func (uc *AuthUseCase) createAccountWithOwner(ctx context.Context, accountName, name, email, passwordHash, photoURL string) (*entities.User, error) {
	now := time.Now()

	// Cria a conta primeiro (sem owner ainda), depois o usuário, depois vincula.
	account, err := uc.accountRepo.Create(ctx, &entities.Account{
		Name:      accountName,
		CreatedAt: now,
		UpdatedAt: now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create account: %w", err)
	}

	owner, err := uc.userRepo.Create(ctx, &entities.User{
		AccountID:    account.ID,
		Name:         name,
		Email:        email,
		Password:     passwordHash,
		PhotoURL:     photoURL,
		Role:         entities.RoleOwner,
		Status:       entities.StatusActive,
		VerifiedUser: true,
		CreatedAt:    now,
		UpdatedAt:    now,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to create owner: %w", err)
	}

	if err := uc.accountRepo.UpdateOwner(ctx, account.ID, owner.ID); err != nil {
		return nil, fmt.Errorf("failed to set account owner: %w", err)
	}
	return owner, nil
}

// Register cria uma nova conta e o usuário dono (self-signup).
func (uc *AuthUseCase) Register(ctx context.Context, req *entities.RegisterRequest) (*entities.LoginResponse, error) {
	existing, err := uc.userRepo.GetByEmail(ctx, req.Email)
	if err != nil {
		return nil, fmt.Errorf("failed to check email: %w", err)
	}
	if existing != nil {
		return nil, errors.New("email_already_registered")
	}

	hash, err := utils.HashPassword(req.Password)
	if err != nil {
		return nil, fmt.Errorf("failed to hash password: %w", err)
	}

	owner, err := uc.createAccountWithOwner(ctx, req.AccountName, req.Name, req.Email, hash, "")
	if err != nil {
		return nil, err
	}

	token, err := utils.SignJWTHS256(uc.jwtSecret, owner.ID, owner.Email, owner.Name, loginTokenTTL)
	if err != nil {
		return nil, fmt.Errorf("failed to sign token: %w", err)
	}
	return &entities.LoginResponse{Token: token, User: owner.ToAuthResponse()}, nil
}

func (uc *AuthUseCase) Login(ctx context.Context, req *entities.LoginRequest) (*entities.LoginResponse, error) {
	user, err := uc.userRepo.GetByEmail(ctx, req.Email)
	if err != nil {
		return nil, fmt.Errorf("failed to get user: %w", err)
	}
	if user == nil {
		return nil, errors.New("invalid email or password")
	}
	if err := utils.CheckPasswordHash(user.Password, req.Password); err != nil {
		return nil, errors.New("invalid email or password")
	}
	token, err := utils.SignJWTHS256(uc.jwtSecret, user.ID, user.Email, user.Name, loginTokenTTL)
	if err != nil {
		return nil, fmt.Errorf("failed to sign token: %w", err)
	}
	return &entities.LoginResponse{Token: token, User: user.ToAuthResponse()}, nil
}

// LoginWithGoogle valida o ID token do Google Identity Services e emite o JWT de
// login. Se o e-mail ainda não existir, cria uma conta nova com o usuário dono
// (self-signup via login social).
func (uc *AuthUseCase) LoginWithGoogle(ctx context.Context, credential string) (*entities.LoginResponse, error) {
	if uc.googleClientID == "" {
		return nil, errors.New("google_login_disabled")
	}

	payload, err := idtoken.Validate(ctx, credential, uc.googleClientID)
	if err != nil {
		return nil, errors.New("invalid_google_token")
	}

	email, _ := payload.Claims["email"].(string)
	name, _ := payload.Claims["name"].(string)
	picture, _ := payload.Claims["picture"].(string)
	emailVerified, _ := payload.Claims["email_verified"].(bool)

	if email == "" || !emailVerified {
		return nil, errors.New("invalid_google_token")
	}
	if name == "" {
		name = email
	}

	user, err := uc.userRepo.GetByEmail(ctx, email)
	if err != nil {
		return nil, fmt.Errorf("failed to get user: %w", err)
	}

	// E-mail desconhecido → cria conta nova (igual ao self-signup), sem senha.
	if user == nil {
		user, err = uc.createAccountWithOwner(ctx, name, name, email, "", picture)
		if err != nil {
			return nil, err
		}
	}

	token, err := utils.SignJWTHS256(uc.jwtSecret, user.ID, user.Email, user.Name, loginTokenTTL)
	if err != nil {
		return nil, fmt.Errorf("failed to sign token: %w", err)
	}
	return &entities.LoginResponse{Token: token, User: user.ToAuthResponse()}, nil
}

// ChangePassword define uma nova senha para o usuário autenticado e marca a conta
// como ativa/verificada (encerra o estado de senha temporária do primeiro acesso).
func (uc *AuthUseCase) ChangePassword(ctx context.Context, userID int, newPassword string) (*entities.AuthUserResponse, error) {
	if len(newPassword) < 6 {
		return nil, errors.New("password must be at least 6 characters")
	}
	user, err := uc.userRepo.GetByID(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get user: %w", err)
	}
	if user == nil {
		return nil, errors.New("not_found")
	}
	hash, err := utils.HashPassword(newPassword)
	if err != nil {
		return nil, fmt.Errorf("failed to hash password: %w", err)
	}
	user.Password = hash
	user.Status = entities.StatusActive
	user.VerifiedUser = true
	updated, err := uc.userRepo.Update(ctx, userID, user)
	if err != nil {
		return nil, fmt.Errorf("failed to update password: %w", err)
	}
	return updated.ToAuthResponse(), nil
}

// UpdateProfile edita os dados do próprio usuário (hoje apenas o nome).
func (uc *AuthUseCase) UpdateProfile(ctx context.Context, userID int, req *entities.UpdateProfileRequest) (*entities.AuthUserResponse, error) {
	user, err := uc.userRepo.GetByID(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get user: %w", err)
	}
	if user == nil {
		return nil, errors.New("not_found")
	}
	user.Name = req.Name
	updated, err := uc.userRepo.Update(ctx, userID, user)
	if err != nil {
		return nil, fmt.Errorf("failed to update profile: %w", err)
	}
	return updated.ToAuthResponse(), nil
}

// RequestPasswordRecovery gera um recover_code e envia e-mail com o link para o frontend.
func (uc *AuthUseCase) RequestPasswordRecovery(ctx context.Context, email string) error {
	user, err := uc.userRepo.GetByEmail(ctx, email)
	if err != nil {
		return fmt.Errorf("failed to get user: %w", err)
	}
	// Retorna sucesso mesmo se o usuário não existir, para evitar enumeração.
	if user == nil {
		return nil
	}

	code, err := utils.GenerateRecoveryCode()
	if err != nil {
		return fmt.Errorf("failed to generate recovery code: %w", err)
	}
	// Código válido por 1 hora (boa prática: expiração curta + uso único).
	expiresAt := time.Now().Add(recoverCodeTTL)
	if err := uc.userRepo.UpdateRecoverCode(ctx, user.ID, code, expiresAt); err != nil {
		return fmt.Errorf("failed to persist recovery code: %w", err)
	}
	if uc.emailer != nil {
		if err := uc.emailer.SendPasswordRecoveryMail(code, user.Name, user.Email); err != nil {
			return fmt.Errorf("failed to send recovery email: %w", err)
		}
	}
	return nil
}

// ResetPassword atualiza a senha da conta que possui o recover_code informado.
func (uc *AuthUseCase) ResetPassword(ctx context.Context, recoverCode string, newPassword string) error {
	if strings.TrimSpace(recoverCode) == "" {
		return errors.New("recover code is required")
	}
	if len(newPassword) < 6 {
		return errors.New("password must be at least 6 characters")
	}
	hash, err := utils.HashPassword(newPassword)
	if err != nil {
		return fmt.Errorf("failed to hash password: %w", err)
	}
	if err := uc.userRepo.ResetPasswordByRecoverCode(ctx, recoverCode, hash); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return errors.New("invalid_recover_code")
		}
		return fmt.Errorf("failed to reset password: %w", err)
	}
	return nil
}
