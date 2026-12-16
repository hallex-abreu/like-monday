package handlers

import (
	"errors"
	"net/http"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

// AISettingsHandler expõe a configuração de IA da conta (provedor de LLM + API key).
// Usado pela tela de Integrações/IA no frontend.
type AISettingsHandler struct {
	useCase   *usecases.AISettingsUseCase
	validator *validator.Validate
	logger    interfaces.LoggerInterface
}

func NewAISettingsHandler(useCase *usecases.AISettingsUseCase, logger interfaces.LoggerInterface) *AISettingsHandler {
	return &AISettingsHandler{
		useCase:   useCase,
		validator: validator.New(),
		logger:    logger,
	}
}

// mapAIError traduz erros de domínio da IA em status HTTP.
func mapAIError(err error) (int, string) {
	switch {
	case errors.Is(err, usecases.ErrAIUnauthorized):
		return http.StatusUnauthorized, "unauthorized"
	case errors.Is(err, usecases.ErrAIForbidden):
		return http.StatusForbidden, "forbidden"
	case errors.Is(err, usecases.ErrAIKeyRequired):
		return http.StatusBadRequest, "api_key_required"
	default:
		return http.StatusInternalServerError, "internal_error"
	}
}

// Get godoc
// @Summary      Configuração de IA da conta
// @Description  Retorna o provedor de LLM ativo e um preview mascarado da API key. Nunca devolve a chave em texto puro.
// @Tags         integrations
// @Security     BearerAuth
// @Produce      json
// @Success      200  {object}  handlers.SuccessResponse
// @Failure      401  {object}  handlers.ErrorResponse
// @Router       /integrations/llm [get]
func (h *AISettingsHandler) Get(c *gin.Context) {
	res, err := h.useCase.Get(c.Request.Context(), currentUserID(c))
	if err != nil {
		status, code := mapAIError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("Get AI settings failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// Save godoc
// @Summary      Salvar configuração de IA
// @Description  Define o provedor de LLM (openai/gemini/anthropic) e a API key da conta. A key é armazenada cifrada. Apenas o dono.
// @Tags         integrations
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.SaveAISettingsRequest  true  "Provedor + API key"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /integrations/llm [put]
func (h *AISettingsHandler) Save(c *gin.Context) {
	var req entities.SaveAISettingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "JSON inválido: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.useCase.Save(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		status, code := mapAIError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("Save AI settings failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Configuração de IA salva", Data: res})
}
