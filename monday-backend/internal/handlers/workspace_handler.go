package handlers

import (
	"net/http"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type WorkspaceHandler struct {
	workspaceUseCase *usecases.WorkspaceUseCase
	validator        *validator.Validate
	logger           interfaces.LoggerInterface
}

func NewWorkspaceHandler(workspaceUseCase *usecases.WorkspaceUseCase, logger interfaces.LoggerInterface) *WorkspaceHandler {
	return &WorkspaceHandler{
		workspaceUseCase: workspaceUseCase,
		validator:        validator.New(),
		logger:           logger,
	}
}

// Create godoc
// @Summary      Criar workspace
// @Description  Cria um workspace na conta do usuário. Requer role owner/admin.
// @Tags         workspaces
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.CreateWorkspaceRequest  true  "Dados do workspace"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /workspaces [post]
func (h *WorkspaceHandler) Create(c *gin.Context) {
	var req entities.CreateWorkspaceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.workspaceUseCase.Create(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		status, code := mapBoardError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("Create workspace failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Workspace created", Data: res})
}

// List godoc
// @Summary      Listar workspaces
// @Description  Retorna os workspaces da conta, cada um com seus boards.
// @Tags         workspaces
// @Security     BearerAuth
// @Produce      json
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Router       /workspaces [get]
func (h *WorkspaceHandler) List(c *gin.Context) {
	res, err := h.workspaceUseCase.List(c.Request.Context(), currentUserID(c))
	if err != nil {
		status, code := mapBoardError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("List workspaces failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// UpdateWorkspace godoc
// @Summary      Renomear workspace
// @Description  Atualiza o nome de um workspace. Requer role owner/admin.
// @Tags         workspaces
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                              true  "ID do workspace"
// @Param        body  body      entities.UpdateWorkspaceRequest  true  "Novo nome"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /workspaces/{id} [patch]
func (h *WorkspaceHandler) UpdateWorkspace(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.UpdateWorkspaceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.workspaceUseCase.UpdateWorkspace(c.Request.Context(), currentUserID(c), id, &req)
	if err != nil {
		status, code := mapBoardError(err)
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Workspace updated", Data: res})
}

// DeleteWorkspace godoc
// @Summary      Excluir workspace
// @Description  Remove um workspace. Requer role owner/admin.
// @Tags         workspaces
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID do workspace"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /workspaces/{id} [delete]
func (h *WorkspaceHandler) DeleteWorkspace(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	if err := h.workspaceUseCase.DeleteWorkspace(c.Request.Context(), currentUserID(c), id); err != nil {
		status, code := mapBoardError(err)
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Workspace deleted"})
}

// UpdateBoard godoc
// @Summary      Renomear board
// @Description  Atualiza o nome de um board. Requer role owner/admin.
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                          true  "ID do board"
// @Param        body  body      entities.UpdateBoardRequest  true  "Novo nome"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /boards/{id}/rename [patch]
func (h *WorkspaceHandler) UpdateBoard(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.UpdateBoardRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.workspaceUseCase.UpdateBoard(c.Request.Context(), currentUserID(c), id, &req)
	if err != nil {
		status, code := mapBoardError(err)
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Board updated", Data: res})
}

// DeleteBoard godoc
// @Summary      Excluir board
// @Description  Remove um board. Requer role owner/admin.
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID do board"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /boards/{id} [delete]
func (h *WorkspaceHandler) DeleteBoard(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	if err := h.workspaceUseCase.DeleteBoard(c.Request.Context(), currentUserID(c), id); err != nil {
		status, code := mapBoardError(err)
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Board deleted"})
}

// MoveBoard godoc
// @Summary      Mover board
// @Description  Move um board para outro workspace. Requer role owner/admin. Body: {workspace_id, name?}
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                          true  "ID do board"
// @Param        body  body      entities.UpdateBoardRequest  true  "Novo workspace_id (e opcionalmente novo nome)"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /boards/{id} [patch]
func (h *WorkspaceHandler) MoveBoard(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.UpdateBoardRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	if req.WorkspaceID == 0 && req.Name == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "empty_update", Message: "Nenhum campo a atualizar"})
		return
	}
	res, err := h.workspaceUseCase.UpdateBoard(c.Request.Context(), currentUserID(c), id, &req)
	if err != nil {
		status, code := mapBoardError(err)
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Board updated", Data: res})
}

// DuplicateBoard godoc
// @Summary      Duplicar board
// @Description  Cria uma cópia do board no mesmo workspace, sem itens nem atualizações. Requer role owner/admin.
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id   path      int  true  "ID do board"
// @Success      201  {object}  handlers.SuccessResponse
// @Failure      403  {object}  handlers.ErrorResponse
// @Failure      404  {object}  handlers.ErrorResponse
// @Router       /boards/{id}/duplicate [post]
func (h *WorkspaceHandler) DuplicateBoard(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	res, err := h.workspaceUseCase.DuplicateBoard(c.Request.Context(), currentUserID(c), id)
	if err != nil {
		status, code := mapBoardError(err)
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Board duplicated", Data: res})
}
