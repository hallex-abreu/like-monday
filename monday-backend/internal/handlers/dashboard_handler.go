package handlers

import (
	"net/http"

	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
)

type DashboardHandler struct {
	useCase *usecases.DashboardUseCase
	logger  interfaces.LoggerInterface
}

func NewDashboardHandler(useCase *usecases.DashboardUseCase, logger interfaces.LoggerInterface) *DashboardHandler {
	return &DashboardHandler{useCase: useCase, logger: logger}
}

// Get godoc
// @Summary      Dashboard
// @Description  Retorna os dados agregados do dashboard da conta.
// @Tags         dashboard
// @Security     BearerAuth
// @Produce      json
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Router       /dashboard [get]
func (h *DashboardHandler) Get(c *gin.Context) {
	res, err := h.useCase.Get(c.Request.Context(), currentUserID(c))
	if err != nil {
		status, code := mapBoardError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("Dashboard failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}
