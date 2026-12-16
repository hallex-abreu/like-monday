package handlers

import (
	"errors"
	"net/http"

	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

// AIHandler expõe as gerações de IA (assistente). Qualquer membro autenticado
// pode usar — a key é a da conta, resolvida no servidor.
type AIHandler struct {
	useCase   *usecases.AIUseCase
	validator *validator.Validate
	logger    interfaces.LoggerInterface
}

func NewAIHandler(useCase *usecases.AIUseCase, logger interfaces.LoggerInterface) *AIHandler {
	return &AIHandler{useCase: useCase, validator: validator.New(), logger: logger}
}

type generateRequest struct {
	Prompt string `json:"prompt" validate:"required,min=1,max=8000"`
}

type generateResponse struct {
	Text string `json:"text"`
}

// Generate godoc
// @Summary      Gerar texto com IA
// @Description  Envia um prompt ao provedor de LLM configurado na conta e devolve o texto gerado.
// @Tags         ai
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      handlers.generateRequest  true  "Prompt"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Router       /ai/generate [post]
func (h *AIHandler) Generate(c *gin.Context) {
	var req generateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "JSON inválido: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}

	text, err := h.useCase.Generate(c.Request.Context(), currentUserID(c), req.Prompt)
	if err != nil {
		h.respondAIError(c, err)
		return
	}

	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: generateResponse{Text: text}})
}

// friendlyProviderMessage traduz o status HTTP do provedor de IA em uma mensagem
// clara para o usuário final (leigo). O detalhe técnico vai só para os logs.
func friendlyProviderMessage(status int) string {
	switch status {
	case http.StatusUnauthorized, http.StatusForbidden: // 401 / 403
		return "A chave de API (token) do provedor de IA parece inválida ou sem permissão. Verifique o token na tela de IA (menu lateral)."
	case http.StatusPaymentRequired: // 402
		return "A conta do provedor de IA está sem créditos. Verifique o faturamento e o plano na conta do provedor."
	case http.StatusNotFound: // 404
		return "O modelo de IA configurado não foi encontrado. Verifique o nome do modelo na tela de IA, ou deixe o campo em branco para usar o padrão do provedor."
	case http.StatusTooManyRequests: // 429
		return "O limite de uso do provedor de IA foi atingido. Verifique o plano e os créditos da sua conta no provedor, ou tente novamente em alguns instantes."
	case http.StatusInternalServerError, http.StatusBadGateway, http.StatusServiceUnavailable, http.StatusGatewayTimeout:
		return "O provedor de IA está temporariamente indisponível. Tente novamente em instantes."
	default:
		return "Não foi possível gerar com a IA. Verifique o token e o plano do provedor na tela de IA (menu lateral)."
	}
}

// respondAIError centraliza a resposta de erro dos endpoints de IA, traduzindo
// erros do provedor em mensagens amigáveis e registrando o detalhe técnico.
func (h *AIHandler) respondAIError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, usecases.ErrAINotConfigured):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "ai_not_configured", Message: err.Error()})
	case errors.Is(err, usecases.ErrAIUnauthorized):
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "unauthorized", Message: err.Error()})
	default:
		// Erros do provedor (key inválida, cota, modelo inexistente, timeout).
		var pe *interfaces.ProviderError
		msg := "Não foi possível gerar com a IA. Verifique o token e o plano do provedor na tela de IA (menu lateral)."
		if errors.As(err, &pe) {
			msg = friendlyProviderMessage(pe.Status)
		}
		h.logger.Error("AI generation failed", map[string]interface{}{"error": err.Error()})
		c.JSON(http.StatusBadGateway, ErrorResponse{Error: "ai_provider_error", Message: msg})
	}
}

type generateFromFileRequest struct {
	Prompt string `json:"prompt" validate:"required,min=1,max=8000"`
	FileID int    `json:"file_id" validate:"required"`
}

// GenerateFromFile godoc
// @Summary      Extrair de arquivo com IA
// @Description  Envia um arquivo anexado (imagem/PDF) ao provedor configurado e devolve a informação extraída.
// @Tags         ai
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      handlers.generateFromFileRequest  true  "Prompt + id do arquivo"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Router       /ai/generate-from-file [post]
func (h *AIHandler) GenerateFromFile(c *gin.Context) {
	var req generateFromFileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "JSON inválido: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}

	text, err := h.useCase.GenerateFromFile(c.Request.Context(), currentUserID(c), req.Prompt, req.FileID)
	if err != nil {
		h.respondAIError(c, err)
		return
	}

	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: generateResponse{Text: text}})
}
