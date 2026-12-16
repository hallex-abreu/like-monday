package handlers

import (
	"net/http"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type ItemUpdateHandler struct {
	useCase   *usecases.ItemUpdateUseCase
	validator *validator.Validate
	logger    interfaces.LoggerInterface
}

func NewItemUpdateHandler(useCase *usecases.ItemUpdateUseCase, logger interfaces.LoggerInterface) *ItemUpdateHandler {
	return &ItemUpdateHandler{useCase: useCase, validator: validator.New(), logger: logger}
}

// Create godoc
// @Summary      Criar comentário (update) em um item
// @Description  Adiciona um comentário a um item. Suporta @menções. Requer role owner/admin/member.
// @Tags         updates
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id      path      int                          true  "ID do board"
// @Param        itemId  path      int                          true  "ID do item"
// @Param        body    body      entities.CreateUpdateRequest  true  "Conteúdo do comentário"
// @Success      201     {object}  handlers.SuccessResponse
// @Failure      400     {object}  handlers.ErrorResponse
// @Failure      403     {object}  handlers.ErrorResponse
// @Router       /boards/{id}/items/{itemId}/updates [post]
func (h *ItemUpdateHandler) Create(c *gin.Context) {
	itemID, ok := paramInt(c, "itemId")
	if !ok {
		return
	}
	var req entities.CreateUpdateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.useCase.Create(c.Request.Context(), currentUserID(c), itemID, &req)
	if err != nil {
		status, code := mapBoardError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("Create update failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Update created", Data: res})
}

// List godoc
// @Summary      Listar comentários de um item
// @Tags         updates
// @Security     BearerAuth
// @Produce      json
// @Param        id      path      int  true  "ID do board"
// @Param        itemId  path      int  true  "ID do item"
// @Success      200     {object}  handlers.SuccessResponse
// @Failure      401     {object}  handlers.ErrorResponse
// @Router       /boards/{id}/items/{itemId}/updates [get]
func (h *ItemUpdateHandler) List(c *gin.Context) {
	itemID, ok := paramInt(c, "itemId")
	if !ok {
		return
	}
	res, err := h.useCase.List(c.Request.Context(), currentUserID(c), itemID)
	if err != nil {
		status, code := mapBoardError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("List updates failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}
