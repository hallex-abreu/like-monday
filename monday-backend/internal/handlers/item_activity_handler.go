package handlers

import (
	"net/http"

	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
)

type ItemActivityHandler struct {
	useCase *usecases.ItemActivityUseCase
	logger  interfaces.LoggerInterface
}

func NewItemActivityHandler(useCase *usecases.ItemActivityUseCase, logger interfaces.LoggerInterface) *ItemActivityHandler {
	return &ItemActivityHandler{useCase: useCase, logger: logger}
}

// List godoc
// @Summary      Histórico de atividades do item
// @Description  Retorna o Activity Log do item (criação, renome, mudanças de coluna, mover).
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id      path      int  true  "ID do board"
// @Param        itemId  path      int  true  "ID do item"
// @Success      200     {object}  handlers.SuccessResponse
// @Failure      404     {object}  handlers.ErrorResponse
// @Router       /boards/{id}/items/{itemId}/activities [get]
func (h *ItemActivityHandler) List(c *gin.Context) {
	itemID, ok := paramInt(c, "itemId")
	if !ok {
		return
	}
	res, err := h.useCase.List(c.Request.Context(), currentUserID(c), itemID)
	if err != nil {
		status, code := mapBoardError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("List activities failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}
