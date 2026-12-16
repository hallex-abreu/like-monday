package handlers

import (
	"net/http"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type AuthHandler struct {
	authUseCase *usecases.AuthUseCase
	validator   *validator.Validate
	logger      interfaces.LoggerInterface
}

func NewAuthHandler(authUseCase *usecases.AuthUseCase, logger interfaces.LoggerInterface) *AuthHandler {
	return &AuthHandler{
		authUseCase: authUseCase,
		validator:   validator.New(),
		logger:      logger,
	}
}

// Register godoc
// @Summary      Registrar nova conta (self-signup)
// @Description  Cria uma nova conta e o usuário dono. Retorna o token JWT.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.RegisterRequest  true  "Dados de registro"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      409   {object}  handlers.ErrorResponse
// @Router       /auth/register [post]
func (h *AuthHandler) Register(c *gin.Context) {
	var req entities.RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}

	res, err := h.authUseCase.Register(c.Request.Context(), &req)
	if err != nil {
		status := http.StatusInternalServerError
		code := "internal_error"
		if err.Error() == "email_already_registered" {
			status = http.StatusConflict
			code = "email_already_registered"
		}
		if status == http.StatusInternalServerError {
			h.logger.Error("Register failed", map[string]interface{}{"error": err.Error(), "email": req.Email})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Account created successfully", Data: res})
}

// Login godoc
// @Summary      Autenticar usuário
// @Description  Valida e-mail/senha e retorna o token JWT de login.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.LoginRequest  true  "Credenciais"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Router       /auth/login [post]
func (h *AuthHandler) Login(c *gin.Context) {
	var req entities.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}

	res, err := h.authUseCase.Login(c.Request.Context(), &req)
	if err != nil {
		status := http.StatusInternalServerError
		code := "internal_error"
		if err.Error() == "invalid email or password" {
			status = http.StatusUnauthorized
			code = "invalid_credentials"
		}
		if status == http.StatusInternalServerError {
			h.logger.Error("Login failed", map[string]interface{}{"error": err.Error(), "email": req.Email})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Login successful", Data: res})
}

// GoogleLogin godoc
// @Summary      Autenticar com Google (login social)
// @Description  Valida o ID token do Google Identity Services e retorna o JWT de login. Cria a conta automaticamente se o e-mail não existir.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.GoogleLoginRequest  true  "ID token do Google"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Router       /auth/google [post]
func (h *AuthHandler) GoogleLogin(c *gin.Context) {
	var req entities.GoogleLoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}

	res, err := h.authUseCase.LoginWithGoogle(c.Request.Context(), req.Credential)
	if err != nil {
		status := http.StatusInternalServerError
		code := "internal_error"
		switch err.Error() {
		case "invalid_google_token":
			status = http.StatusUnauthorized
			code = "invalid_credentials"
		case "google_login_disabled":
			status = http.StatusBadRequest
			code = "google_login_disabled"
		}
		if status == http.StatusInternalServerError {
			h.logger.Error("Google login failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Login successful", Data: res})
}

type recoveryRequest struct {
	Email string `json:"email" validate:"required,email,max=255"`
}

// RequestPasswordRecovery godoc
// @Summary      Solicitar recuperação de senha
// @Description  Envia um e-mail com o código de recuperação (válido por 1h). Sempre responde sucesso para evitar enumeração de usuários.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body  body      handlers.recoveryRequest  true  "E-mail da conta"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Router       /auth/password-recovery [post]
func (h *AuthHandler) RequestPasswordRecovery(c *gin.Context) {
	var req recoveryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}

	if err := h.authUseCase.RequestPasswordRecovery(c.Request.Context(), req.Email); err != nil {
		h.logger.Error("Password recovery request failed", map[string]interface{}{"error": err.Error(), "email": req.Email})
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	// Sempre retorna sucesso para evitar enumeração de usuários.
	c.JSON(http.StatusOK, SuccessResponse{Message: "If the email exists, a recovery link has been sent"})
}

type resetPasswordRequest struct {
	Code        string `json:"code" validate:"required,min=10,max=128"`
	NewPassword string `json:"new_password" validate:"required,min=6,max=255"`
}

// ResetPassword godoc
// @Summary      Redefinir senha com código de recuperação
// @Description  Define uma nova senha a partir do código de recuperação (uso único, expira em 1h).
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body  body      handlers.resetPasswordRequest  true  "Código e nova senha"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Router       /auth/reset-password [post]
func (h *AuthHandler) ResetPassword(c *gin.Context) {
	var req resetPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	if err := h.authUseCase.ResetPassword(c.Request.Context(), req.Code, req.NewPassword); err != nil {
		status := http.StatusInternalServerError
		code := "internal_error"
		if err.Error() == "invalid_recover_code" {
			status = http.StatusBadRequest
			code = "invalid_recover_code"
		}
		if status == http.StatusInternalServerError {
			h.logger.Error("Password reset failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Password has been reset successfully"})
}

// UpdateProfile godoc
// @Summary      Editar o próprio perfil
// @Description  Atualiza os dados do usuário autenticado (nome).
// @Tags         auth
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.UpdateProfileRequest  true  "Dados do perfil"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Router       /me [patch]
func (h *AuthHandler) UpdateProfile(c *gin.Context) {
	var req entities.UpdateProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.authUseCase.UpdateProfile(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		h.logger.Error("Update profile failed", map[string]interface{}{"error": err.Error()})
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Profile updated successfully", Data: res})
}

// ChangePassword godoc
// @Summary      Alterar a própria senha
// @Description  Define uma nova senha para o usuário autenticado (também encerra o estado de senha temporária do primeiro acesso).
// @Tags         auth
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.ChangePasswordRequest  true  "Nova senha"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Router       /me/password [post]
func (h *AuthHandler) ChangePassword(c *gin.Context) {
	var req entities.ChangePasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.authUseCase.ChangePassword(c.Request.Context(), currentUserID(c), req.NewPassword)
	if err != nil {
		h.logger.Error("Change password failed", map[string]interface{}{"error": err.Error()})
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Password updated successfully", Data: res})
}
