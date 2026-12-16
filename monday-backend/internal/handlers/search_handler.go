package handlers

import (
	"net/http"
	"strconv"

	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
)

type SearchHandler struct {
	searchUseCase *usecases.SearchUseCase
	logger        interfaces.LoggerInterface
}

func NewSearchHandler(searchUseCase *usecases.SearchUseCase, logger interfaces.LoggerInterface) *SearchHandler {
	return &SearchHandler{searchUseCase: searchUseCase, logger: logger}
}

// Search godoc
// @Summary      Busca global
// @Description  Busca itens, boards e docs por título dentro da conta.
// @Tags         search
// @Security     BearerAuth
// @Produce      json
// @Param        q         query     string  true   "Termo de busca (mín. 2 caracteres)"
// @Param        board_id  query     int     false  "Restringir a um board"
// @Param        limit     query     int     false  "Máx. de itens (padrão 20)"
// @Param        offset    query     int     false  "Offset de paginação dos itens"
// @Success      200       {object}  handlers.SuccessResponse
// @Router       /search [get]
func (h *SearchHandler) Search(c *gin.Context) {
	q := c.Query("q")
	boardID, _ := strconv.Atoi(c.DefaultQuery("board_id", "0"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))

	res, err := h.searchUseCase.Search(c.Request.Context(), currentUserID(c), q, boardID, limit, offset)
	if err != nil {
		if err.Error() == "unauthorized" {
			c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "unauthorized", Message: err.Error()})
			return
		}
		h.logger.Error("Search failed", map[string]interface{}{"error": err.Error()})
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}
