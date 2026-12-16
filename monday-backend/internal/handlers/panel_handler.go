package handlers

import (
	"net/http"
	"strconv"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type PanelHandler struct {
	panelUseCase *usecases.PanelUseCase
	validator    *validator.Validate
	logger       interfaces.LoggerInterface
}

func NewPanelHandler(panelUseCase *usecases.PanelUseCase, logger interfaces.LoggerInterface) *PanelHandler {
	return &PanelHandler{
		panelUseCase: panelUseCase,
		validator:    validator.New(),
		logger:       logger,
	}
}

func (h *PanelHandler) respond(c *gin.Context, err error, logMsg string) {
	status, code := mapBoardError(err)
	if status == http.StatusInternalServerError {
		h.logger.Error(logMsg, map[string]interface{}{"error": err.Error()})
	}
	c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
}

// Create godoc
// @Summary      Criar painel
// @Description  Cria um painel vazio dentro de um workspace. Requer role owner/admin.
// @Tags         panels
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.CreatePanelRequest  true  "Dados do painel"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /panels [post]
func (h *PanelHandler) Create(c *gin.Context) {
	var req entities.CreatePanelRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.panelUseCase.CreatePanel(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		h.respond(c, err, "Create panel failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Panel created", Data: res})
}

// Get godoc
// @Summary      Obter painel completo
// @Description  Retorna o painel com a config dos widgets.
// @Tags         panels
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID do painel"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /panels/{id} [get]
func (h *PanelHandler) Get(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	res, err := h.panelUseCase.GetPanel(c.Request.Context(), currentUserID(c), id)
	if err != nil {
		h.respond(c, err, "Get panel failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// List godoc
// @Summary      Listar painéis de um workspace
// @Tags         panels
// @Security     BearerAuth
// @Produce      json
// @Param        workspace_id  query     int  true  "ID do workspace"
// @Success      200           {object}  handlers.SuccessResponse
// @Failure      400           {object}  handlers.ErrorResponse
// @Router       /panels [get]
func (h *PanelHandler) List(c *gin.Context) {
	workspaceID, err := strconv.Atoi(c.Query("workspace_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "missing or invalid workspace_id"})
		return
	}
	res, err := h.panelUseCase.ListPanels(c.Request.Context(), currentUserID(c), workspaceID)
	if err != nil {
		h.respond(c, err, "List panels failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// Update godoc
// @Summary      Atualizar painel
// @Description  Atualiza nome e/ou config dos widgets (autosave). Requer role owner/admin/member.
// @Tags         panels
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                          true  "ID do painel"
// @Param        body  body      entities.UpdatePanelRequest  true  "Campos a atualizar"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /panels/{id} [patch]
func (h *PanelHandler) Update(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.UpdatePanelRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	res, err := h.panelUseCase.UpdatePanel(c.Request.Context(), currentUserID(c), id, &req)
	if err != nil {
		h.respond(c, err, "Update panel failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Panel updated", Data: res})
}

// Delete godoc
// @Summary      Excluir painel
// @Description  Remove um painel. Requer role owner/admin.
// @Tags         panels
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID do painel"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /panels/{id} [delete]
func (h *PanelHandler) Delete(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	if err := h.panelUseCase.DeletePanel(c.Request.Context(), currentUserID(c), id); err != nil {
		h.respond(c, err, "Delete panel failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Panel deleted"})
}
