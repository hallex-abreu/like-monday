package handlers

import (
	"net/http"

	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type AIFeaturesHandler struct {
	uc        *usecases.AIFeaturesUseCase
	logger    interfaces.LoggerInterface
	validator *validator.Validate
}

func NewAIFeaturesHandler(uc *usecases.AIFeaturesUseCase, logger interfaces.LoggerInterface) *AIFeaturesHandler {
	return &AIFeaturesHandler{uc: uc, logger: logger, validator: validator.New()}
}

func (h *AIFeaturesHandler) respond(c *gin.Context, err error, logMsg string) {
	switch err.Error() {
	case "unauthorized":
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "unauthorized", Message: err.Error()})
	case "forbidden":
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "forbidden", Message: err.Error()})
	case "not_found":
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: err.Error()})
	default:
		h.logger.Error(logMsg, map[string]interface{}{"error": err.Error()})
		// Erros de IA (config ausente, formato inesperado) são "esperados" e
		// devolvidos como 422 com a mensagem amigável.
		c.JSON(http.StatusUnprocessableEntity, ErrorResponse{Error: "ai_error", Message: err.Error()})
	}
}

// GenerateBoard godoc
// @Summary      Criar board por prompt (IA)
// @Tags         ai
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Success      201  {object}  handlers.SuccessResponse
// @Router       /ai/generate-board [post]
func (h *AIFeaturesHandler) GenerateBoard(c *gin.Context) {
	var req struct {
		WorkspaceID int    `json:"workspace_id" validate:"required"`
		Prompt      string `json:"prompt" validate:"required,min=5,max=2000"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.uc.GenerateBoard(c.Request.Context(), currentUserID(c), req.WorkspaceID, req.Prompt)
	if err != nil {
		h.respond(c, err, "AI generate board failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Board created", Data: res})
}

// SummarizeBoard godoc
// @Summary      Resumo executivo do board (IA)
// @Tags         ai
// @Security     BearerAuth
// @Produce      json
// @Param        id  path  int  true  "ID do board"
// @Success      200 {object} handlers.SuccessResponse
// @Router       /ai/boards/{id}/summary [post]
func (h *AIFeaturesHandler) SummarizeBoard(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	res, err := h.uc.SummarizeBoard(c.Request.Context(), currentUserID(c), boardID)
	if err != nil {
		h.respond(c, err, "AI summarize board failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: gin.H{"summary": res}})
}

// AutomationDraft godoc
// @Summary      Rascunho de automação por linguagem natural (IA)
// @Tags         ai
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id  path  int  true  "ID do board"
// @Success      200 {object} handlers.SuccessResponse
// @Router       /ai/boards/{id}/automation-draft [post]
func (h *AIFeaturesHandler) AutomationDraft(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req struct {
		Prompt string `json:"prompt" validate:"required,min=5,max=1000"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.uc.AutomationFromPrompt(c.Request.Context(), currentUserID(c), boardID, req.Prompt)
	if err != nil {
		h.respond(c, err, "AI automation draft failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}
