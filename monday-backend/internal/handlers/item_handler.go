package handlers

import (
	"errors"
	"net/http"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ItemHandler expõe endpoints relacionados a itens que não estão acoplados
// a um board específico na URL (ex: lookup por id, usado pelo mirror).
type ItemHandler struct {
	boardRepo     interfaces.BoardRepositoryInterface
	userRepo      interfaces.UserRepositoryInterface
	workspaceRepo interfaces.WorkspaceRepositoryInterface
}

func NewItemHandler(
	boardRepo interfaces.BoardRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
	workspaceRepo interfaces.WorkspaceRepositoryInterface,
) *ItemHandler {
	return &ItemHandler{boardRepo: boardRepo, userRepo: userRepo, workspaceRepo: workspaceRepo}
}

// itemResponse enxuto usado por GET /items/:id (lookup do mirror).
type itemResponse struct {
	ID        int    `json:"id"`
	BoardID   int    `json:"board_id"`
	GroupID   int    `json:"group_id"`
	Name      string `json:"name"`
	Position  int    `json:"position"`
	ParentID  int    `json:"parent_id"`
	CreatedAt string `json:"created_at"`
}

// GetItem godoc
// @Summary      Buscar item por id
// @Description  Retorna dados básicos de um item (usado pela coluna Connect/Mirror).
// @Tags         items
// @Security     BearerAuth
// @Produce      json
// @Param        id   path      int  true  "ID do item"
// @Success      200  {object}  handlers.SuccessResponse
// @Failure      404  {object}  handlers.ErrorResponse
// @Router       /items/{id} [get]
func (h *ItemHandler) GetItem(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	item, err := h.boardRepo.GetItem(c.Request.Context(), id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: "Item não encontrado"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	if item == nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: "Item não encontrado"})
		return
	}
	// Verifica que o usuário autenticado tem acesso (mesma account).
	board, err := h.boardRepo.GetBoard(c.Request.Context(), item.BoardID)
	if err != nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: "Item não encontrado"})
		return
	}
	if board == nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: "Item não encontrado"})
		return
	}
	actor, err := h.userRepo.GetByID(c.Request.Context(), currentUserID(c))
	if err != nil || actor == nil || actor.AccountID != board.AccountID {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: "Item não encontrado"})
		return
	}
	resp := itemResponse{
		ID:        item.ID,
		BoardID:   item.BoardID,
		GroupID:   item.GroupID,
		Name:      item.Name,
		Position:  item.Position,
		ParentID:  item.ParentID,
		CreatedAt: item.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Item found", Data: resp})
}

// ensure interface usage to silence linter when entity unused in dev
var _ = entities.Item{}
