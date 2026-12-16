package handlers

import (
	"net/http"
	"strconv"
	"strings"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type BoardHandler struct {
	boardUseCase *usecases.BoardUseCase
	validator    *validator.Validate
	logger       interfaces.LoggerInterface
}

func NewBoardHandler(boardUseCase *usecases.BoardUseCase, logger interfaces.LoggerInterface) *BoardHandler {
	return &BoardHandler{
		boardUseCase: boardUseCase,
		validator:    validator.New(),
		logger:       logger,
	}
}

func mapBoardError(err error) (int, string) {
	msg := err.Error()
	// Erros de validação de valores carregam detalhe após o prefixo.
	if strings.HasPrefix(msg, "invalid_value") {
		return http.StatusBadRequest, "invalid_value"
	}
	switch msg {
	case "invalid_column", "invalid_parent", "invalid_trigger_column",
		"invalid_trigger_group", "invalid_action_column", "invalid_action_group",
		"invalid_action_value", "invalid_action_user", "invalid_action_board",
		"automation_limit", "button_not_configured":
		return http.StatusBadRequest, msg
	}
	switch err.Error() {
	case "unauthorized":
		return http.StatusUnauthorized, "unauthorized"
	case "not_found":
		return http.StatusNotFound, "not_found"
	case "forbidden":
		return http.StatusForbidden, "forbidden"
	case "last_view":
		return http.StatusBadRequest, "last_view"
	case "form_inactive":
		return http.StatusForbidden, "form_inactive"
	case "invalid_password":
		return http.StatusUnauthorized, "invalid_password"
	case "login_required":
		return http.StatusUnauthorized, "login_required"
	case "invalid_group":
		return http.StatusBadRequest, "invalid_group"
	case "empty_update":
		return http.StatusBadRequest, "empty_update"
	default:
		return http.StatusInternalServerError, "internal_error"
	}
}

func paramInt(c *gin.Context, key string) (int, bool) {
	id, err := strconv.Atoi(c.Param(key))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_id", Message: "Invalid " + key})
		return 0, false
	}
	return id, true
}

func (h *BoardHandler) respond(c *gin.Context, err error, logMsg string) {
	status, code := mapBoardError(err)
	if status == http.StatusInternalServerError {
		h.logger.Error(logMsg, map[string]interface{}{"error": err.Error()})
	}
	c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
}

// Create godoc
// @Summary      Criar board
// @Description  Cria um board com colunas e grupo padrão. Requer role owner/admin.
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.CreateBoardRequest  true  "Dados do board"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /boards [post]
func (h *BoardHandler) Create(c *gin.Context) {
	var req entities.CreateBoardRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.CreateBoard(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		h.respond(c, err, "Create board failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Board created", Data: res})
}

// Get godoc
// @Summary      Obter board completo
// @Description  Retorna o board com grupos, colunas e itens.
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID do board"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /boards/{id} [get]
func (h *BoardHandler) Get(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	res, err := h.boardUseCase.GetBoardFull(c.Request.Context(), currentUserID(c), id)
	if err != nil {
		h.respond(c, err, "Get board failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// CreateGroup godoc
// @Summary      Criar grupo no board
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                          true  "ID do board"
// @Param        body  body      entities.CreateGroupRequest  true  "Dados do grupo"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /boards/{id}/groups [post]
func (h *BoardHandler) CreateGroup(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.CreateGroupRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.CreateGroup(c.Request.Context(), currentUserID(c), boardID, &req)
	if err != nil {
		h.respond(c, err, "Create group failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Group created", Data: res})
}

// UpdateGroup godoc
// @Summary      Atualizar grupo
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id       path      int                          true  "ID do board"
// @Param        groupId  path      int                          true  "ID do grupo"
// @Param        body     body      entities.UpdateGroupRequest  true  "Campos a atualizar"
// @Success      200      {object}  handlers.SuccessResponse
// @Failure      400      {object}  handlers.ErrorResponse
// @Failure      403      {object}  handlers.ErrorResponse
// @Router       /boards/{id}/groups/{groupId} [patch]
func (h *BoardHandler) UpdateGroup(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	groupID, ok := paramInt(c, "groupId")
	if !ok {
		return
	}
	var req entities.UpdateGroupRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.UpdateGroup(c.Request.Context(), currentUserID(c), boardID, groupID, &req)
	if err != nil {
		h.respond(c, err, "Update group failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Group updated", Data: res})
}

// CreateColumn godoc
// @Summary      Criar coluna no board
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                           true  "ID do board"
// @Param        body  body      entities.CreateColumnRequest  true  "Dados da coluna"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /boards/{id}/columns [post]
func (h *BoardHandler) CreateColumn(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.CreateColumnRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.CreateColumn(c.Request.Context(), currentUserID(c), boardID, &req)
	if err != nil {
		h.respond(c, err, "Create column failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Column created", Data: res})
}

// PressButton godoc
// @Summary      Executa a ação de uma coluna button sobre um item
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id        path      int                          true  "ID do board"
// @Param        columnId  path      int                          true  "ID da coluna button"
// @Param        body      body      entities.PressButtonRequest  true  "Item alvo"
// @Success      200       {object}  handlers.SuccessResponse
// @Failure      400       {object}  handlers.ErrorResponse
// @Failure      403       {object}  handlers.ErrorResponse
// @Router       /boards/{id}/columns/{columnId}/press [post]
func (h *BoardHandler) PressButton(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	columnID, ok := paramInt(c, "columnId")
	if !ok {
		return
	}
	var req entities.PressButtonRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.PressButton(c.Request.Context(), currentUserID(c), boardID, columnID, req.ItemID)
	if err != nil {
		h.respond(c, err, "Press button failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Button pressed", Data: res})
}

// CreateItem godoc
// @Summary      Criar item no board
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                         true  "ID do board"
// @Param        body  body      entities.CreateItemRequest  true  "Dados do item"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /boards/{id}/items [post]
func (h *BoardHandler) CreateItem(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.CreateItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.CreateItem(c.Request.Context(), currentUserID(c), boardID, &req)
	if err != nil {
		h.respond(c, err, "Create item failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Item created", Data: res})
}

// UpdateItem godoc
// @Summary      Atualizar item
// @Description  Atualiza nome e/ou valores de colunas do item. Dispara automações.
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id      path      int                         true  "ID do board"
// @Param        itemId  path      int                         true  "ID do item"
// @Param        body    body      entities.UpdateItemRequest  true  "Campos a atualizar"
// @Success      200     {object}  handlers.SuccessResponse
// @Failure      400     {object}  handlers.ErrorResponse
// @Failure      403     {object}  handlers.ErrorResponse
// @Router       /boards/{id}/items/{itemId} [patch]
func (h *BoardHandler) UpdateItem(c *gin.Context) {
	itemID, ok := paramInt(c, "itemId")
	if !ok {
		return
	}
	var req entities.UpdateItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	res, err := h.boardUseCase.UpdateItem(c.Request.Context(), currentUserID(c), itemID, &req)
	if err != nil {
		h.respond(c, err, "Update item failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Item updated", Data: res})
}

// DeleteItem godoc
// @Summary      Excluir item
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id      path      int  true  "ID do board"
// @Param        itemId  path      int  true  "ID do item"
// @Success      200     {object}  handlers.SuccessResponse
// @Failure      403     {object}  handlers.ErrorResponse
// @Router       /boards/{id}/items/{itemId} [delete]
func (h *BoardHandler) DeleteItem(c *gin.Context) {
	itemID, ok := paramInt(c, "itemId")
	if !ok {
		return
	}
	if err := h.boardUseCase.DeleteItem(c.Request.Context(), currentUserID(c), itemID); err != nil {
		h.respond(c, err, "Delete item failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Item deleted"})
}

// MoveItem godoc
// @Summary      Mover item (drag-and-drop)
// @Description  Altera o grupo e a posição de um item.
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id      path      int                       true  "ID do board"
// @Param        itemId  path      int                       true  "ID do item"
// @Param        body    body      entities.MoveItemRequest  true  "Destino"
// @Success      200     {object}  handlers.SuccessResponse
// @Failure      400     {object}  handlers.ErrorResponse
// @Failure      403     {object}  handlers.ErrorResponse
// @Router       /boards/{id}/items/{itemId}/move [patch]
func (h *BoardHandler) MoveItem(c *gin.Context) {
	itemID, ok := paramInt(c, "itemId")
	if !ok {
		return
	}
	var req entities.MoveItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.MoveItem(c.Request.Context(), currentUserID(c), itemID, &req)
	if err != nil {
		h.respond(c, err, "Move item failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Item moved", Data: res})
}

// CreateAutomation godoc
// @Summary      Criar automação no board
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                               true  "ID do board"
// @Param        body  body      entities.CreateAutomationRequest  true  "Regra de automação"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /boards/{id}/automations [post]
func (h *BoardHandler) CreateAutomation(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.CreateAutomationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.CreateAutomation(c.Request.Context(), currentUserID(c), boardID, &req)
	if err != nil {
		h.respond(c, err, "Create automation failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Automation created", Data: res})
}

// ListAutomations godoc
// @Summary      Listar automações do board
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID do board"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /boards/{id}/automations [get]
func (h *BoardHandler) ListAutomations(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	res, err := h.boardUseCase.ListAutomations(c.Request.Context(), currentUserID(c), boardID)
	if err != nil {
		h.respond(c, err, "List automations failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// ArchiveItem godoc
// @Summary      Arquivar/restaurar item
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id      path      int  true  "ID do board"
// @Param        itemId  path      int  true  "ID do item"
// @Success      200     {object}  handlers.SuccessResponse
// @Router       /boards/{id}/items/{itemId}/archive [post]
func (h *BoardHandler) ArchiveItem(c *gin.Context) {
	h.setItemArchived(c, true)
}

func (h *BoardHandler) UnarchiveItem(c *gin.Context) {
	h.setItemArchived(c, false)
}

func (h *BoardHandler) setItemArchived(c *gin.Context, archived bool) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	itemID, ok := paramInt(c, "itemId")
	if !ok {
		return
	}
	if err := h.boardUseCase.SetItemArchived(c.Request.Context(), currentUserID(c), boardID, itemID, archived); err != nil {
		h.respond(c, err, "Archive item failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok"})
}

// ListArchivedItems godoc
// @Summary      Itens arquivados do board
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id  path      int  true  "ID do board"
// @Success      200 {object}  handlers.SuccessResponse
// @Router       /boards/{id}/items-archived [get]
func (h *BoardHandler) ListArchivedItems(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	res, err := h.boardUseCase.ListArchivedItems(c.Request.Context(), currentUserID(c), boardID)
	if err != nil {
		h.respond(c, err, "List archived items failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// ArchiveBoard godoc
// @Summary      Arquivar/restaurar board
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id  path      int  true  "ID do board"
// @Success      200 {object}  handlers.SuccessResponse
// @Router       /boards/{id}/archive [post]
func (h *BoardHandler) ArchiveBoard(c *gin.Context) {
	h.setBoardArchived(c, true)
}

func (h *BoardHandler) UnarchiveBoard(c *gin.Context) {
	h.setBoardArchived(c, false)
}

func (h *BoardHandler) setBoardArchived(c *gin.Context, archived bool) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	if err := h.boardUseCase.SetBoardArchived(c.Request.Context(), currentUserID(c), boardID, archived); err != nil {
		h.respond(c, err, "Archive board failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok"})
}

// ListArchivedBoards godoc
// @Summary      Boards arquivados da conta
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Success      200 {object}  handlers.SuccessResponse
// @Router       /boards-archived [get]
func (h *BoardHandler) ListArchivedBoards(c *gin.Context) {
	res, err := h.boardUseCase.ListArchivedBoards(c.Request.Context(), currentUserID(c))
	if err != nil {
		h.respond(c, err, "List archived boards failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// UpdateAutomation godoc
// @Summary      Editar automação (inclui habilitar/desabilitar)
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id            path      int                                true  "ID do board"
// @Param        automationId  path      int                                true  "ID da automação"
// @Param        body          body      entities.UpdateAutomationRequest   true  "Campos a alterar"
// @Success      200           {object}  handlers.SuccessResponse
// @Failure      400           {object}  handlers.ErrorResponse
// @Router       /boards/{id}/automations/{automationId} [patch]
func (h *BoardHandler) UpdateAutomation(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	automationID, ok := paramInt(c, "automationId")
	if !ok {
		return
	}
	var req entities.UpdateAutomationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.UpdateAutomation(c.Request.Context(), currentUserID(c), boardID, automationID, &req)
	if err != nil {
		h.respond(c, err, "Update automation failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Automation updated", Data: res})
}

// ListAutomationRuns godoc
// @Summary      Log de execuções de uma automação
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id            path      int  true  "ID do board"
// @Param        automationId  path      int  true  "ID da automação"
// @Success      200           {object}  handlers.SuccessResponse
// @Failure      404           {object}  handlers.ErrorResponse
// @Router       /boards/{id}/automations/{automationId}/runs [get]
func (h *BoardHandler) ListAutomationRuns(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	automationID, ok := paramInt(c, "automationId")
	if !ok {
		return
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	res, err := h.boardUseCase.ListAutomationRuns(c.Request.Context(), currentUserID(c), boardID, automationID, limit)
	if err != nil {
		h.respond(c, err, "List automation runs failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// DeleteAutomation godoc
// @Summary      Excluir automação
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id            path      int  true  "ID do board"
// @Param        automationId  path      int  true  "ID da automação"
// @Success      200           {object}  handlers.SuccessResponse
// @Failure      403           {object}  handlers.ErrorResponse
// @Router       /boards/{id}/automations/{automationId} [delete]
func (h *BoardHandler) DeleteAutomation(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	automationID, ok := paramInt(c, "automationId")
	if !ok {
		return
	}
	if err := h.boardUseCase.DeleteAutomation(c.Request.Context(), currentUserID(c), boardID, automationID); err != nil {
		h.respond(c, err, "Delete automation failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Automation deleted"})
}

// DeleteGroup godoc
// @Summary      Excluir grupo
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id       path      int  true  "ID do board"
// @Param        groupId  path      int  true  "ID do grupo"
// @Success      200      {object}  handlers.SuccessResponse
// @Failure      403      {object}  handlers.ErrorResponse
// @Router       /boards/{id}/groups/{groupId} [delete]
func (h *BoardHandler) DeleteGroup(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	groupID, ok := paramInt(c, "groupId")
	if !ok {
		return
	}
	if err := h.boardUseCase.DeleteGroup(c.Request.Context(), currentUserID(c), boardID, groupID); err != nil {
		h.respond(c, err, "Delete group failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Group deleted"})
}

// DeleteColumn godoc
// @Summary      Excluir coluna
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id        path      int  true  "ID do board"
// @Param        columnId  path      int  true  "ID da coluna"
// @Success      200       {object}  handlers.SuccessResponse
// @Failure      403       {object}  handlers.ErrorResponse
// @Router       /boards/{id}/columns/{columnId} [delete]
func (h *BoardHandler) DeleteColumn(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	columnID, ok := paramInt(c, "columnId")
	if !ok {
		return
	}
	if err := h.boardUseCase.DeleteColumn(c.Request.Context(), currentUserID(c), boardID, columnID); err != nil {
		h.respond(c, err, "Delete column failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Column deleted"})
}

// UpdateColumn godoc
// @Summary      Atualizar coluna
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id        path      int                           true  "ID do board"
// @Param        columnId  path      int                           true  "ID da coluna"
// @Param        body      body      entities.UpdateColumnRequest  true  "Campos a atualizar"
// @Success      200       {object}  handlers.SuccessResponse
// @Failure      400       {object}  handlers.ErrorResponse
// @Failure      403       {object}  handlers.ErrorResponse
// @Router       /boards/{id}/columns/{columnId} [patch]
func (h *BoardHandler) UpdateColumn(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	columnID, ok := paramInt(c, "columnId")
	if !ok {
		return
	}
	var req entities.UpdateColumnRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.UpdateColumn(c.Request.Context(), currentUserID(c), boardID, columnID, &req)
	if err != nil {
		h.respond(c, err, "Update column failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Column updated", Data: res})
}

// CreateView godoc
// @Summary      Criar visualização (view) no board
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                              true  "ID do board"
// @Param        body  body      entities.CreateBoardViewRequest  true  "Dados da view"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /boards/{id}/views [post]
func (h *BoardHandler) CreateView(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.CreateBoardViewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.CreateView(c.Request.Context(), currentUserID(c), boardID, &req)
	if err != nil {
		h.respond(c, err, "Create view failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "View created", Data: res})
}

// UpdateView godoc
// @Summary      Atualizar visualização (renomear / settings)
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id      path      int                              true  "ID do board"
// @Param        viewId  path      int                              true  "ID da view"
// @Param        body    body      entities.UpdateBoardViewRequest  true  "Campos a atualizar"
// @Success      200     {object}  handlers.SuccessResponse
// @Failure      400     {object}  handlers.ErrorResponse
// @Failure      403     {object}  handlers.ErrorResponse
// @Router       /boards/{id}/views/{viewId} [patch]
func (h *BoardHandler) UpdateView(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	viewID, ok := paramInt(c, "viewId")
	if !ok {
		return
	}
	var req entities.UpdateBoardViewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.UpdateView(c.Request.Context(), currentUserID(c), boardID, viewID, &req)
	if err != nil {
		h.respond(c, err, "Update view failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "View updated", Data: res})
}

// DeleteView godoc
// @Summary      Remover visualização do board
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id      path      int  true  "ID do board"
// @Param        viewId  path      int  true  "ID da view"
// @Success      200     {object}  handlers.SuccessResponse
// @Failure      400     {object}  handlers.ErrorResponse
// @Failure      403     {object}  handlers.ErrorResponse
// @Router       /boards/{id}/views/{viewId} [delete]
func (h *BoardHandler) DeleteView(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	viewID, ok := paramInt(c, "viewId")
	if !ok {
		return
	}
	if err := h.boardUseCase.DeleteView(c.Request.Context(), currentUserID(c), boardID, viewID); err != nil {
		h.respond(c, err, "Delete view failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "View deleted"})
}

// DuplicateItem godoc
// @Summary      Duplicar item
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id      path      int  true  "ID do board"
// @Param        itemId  path      int  true  "ID do item"
// @Success      201     {object}  handlers.SuccessResponse
// @Failure      403     {object}  handlers.ErrorResponse
// @Router       /boards/{id}/items/{itemId}/duplicate [post]
func (h *BoardHandler) DuplicateItem(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	itemID, ok := paramInt(c, "itemId")
	if !ok {
		return
	}
	res, err := h.boardUseCase.DuplicateItem(c.Request.Context(), currentUserID(c), boardID, itemID)
	if err != nil {
		h.respond(c, err, "Duplicate item failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Item duplicated", Data: res})
}

// ListStatusOptions godoc
// @Summary      Listar opções de status de uma coluna
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id        path      int  true  "ID do board"
// @Param        columnId  path      int  true  "ID da coluna"
// @Success      200       {object}  handlers.SuccessResponse
// @Failure      404       {object}  handlers.ErrorResponse
// @Router       /boards/{id}/columns/{columnId}/status-options [get]
func (h *BoardHandler) ListStatusOptions(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	columnID, ok := paramInt(c, "columnId")
	if !ok {
		return
	}
	res, err := h.boardUseCase.ListStatusOptions(c.Request.Context(), currentUserID(c), boardID, columnID)
	if err != nil {
		h.respond(c, err, "List status options failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// CreateStatusOption godoc
// @Summary      Criar opção de status
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id        path      int                                 true  "ID do board"
// @Param        columnId  path      int                                 true  "ID da coluna"
// @Param        body      body      entities.CreateStatusOptionRequest  true  "Opção de status"
// @Success      201       {object}  handlers.SuccessResponse
// @Failure      400       {object}  handlers.ErrorResponse
// @Failure      403       {object}  handlers.ErrorResponse
// @Router       /boards/{id}/columns/{columnId}/status-options [post]
func (h *BoardHandler) CreateStatusOption(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	columnID, ok := paramInt(c, "columnId")
	if !ok {
		return
	}
	var req entities.CreateStatusOptionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.CreateStatusOption(c.Request.Context(), currentUserID(c), boardID, columnID, &req)
	if err != nil {
		h.respond(c, err, "Create status option failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Status option created", Data: res})
}

// UpdateStatusOption godoc
// @Summary      Atualizar opção de status
// @Tags         boards
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id        path      int                                 true  "ID do board"
// @Param        columnId  path      int                                 true  "ID da coluna"
// @Param        optionId  path      int                                 true  "ID da opção"
// @Param        body      body      entities.UpdateStatusOptionRequest  true  "Campos a atualizar"
// @Success      200       {object}  handlers.SuccessResponse
// @Failure      400       {object}  handlers.ErrorResponse
// @Failure      403       {object}  handlers.ErrorResponse
// @Router       /boards/{id}/columns/{columnId}/status-options/{optionId} [patch]
func (h *BoardHandler) UpdateStatusOption(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	columnID, ok := paramInt(c, "columnId")
	if !ok {
		return
	}
	optID, ok := paramInt(c, "optionId")
	if !ok {
		return
	}
	var req entities.UpdateStatusOptionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.UpdateStatusOption(c.Request.Context(), currentUserID(c), boardID, columnID, optID, &req)
	if err != nil {
		h.respond(c, err, "Update status option failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Status option updated", Data: res})
}

// DeleteStatusOption godoc
// @Summary      Excluir opção de status
// @Tags         boards
// @Security     BearerAuth
// @Produce      json
// @Param        id        path      int  true  "ID do board"
// @Param        columnId  path      int  true  "ID da coluna"
// @Param        optionId  path      int  true  "ID da opção"
// @Success      200       {object}  handlers.SuccessResponse
// @Failure      403       {object}  handlers.ErrorResponse
// @Router       /boards/{id}/columns/{columnId}/status-options/{optionId} [delete]
func (h *BoardHandler) DeleteStatusOption(c *gin.Context) {
	boardID, ok := paramInt(c, "id")
	if !ok {
		return
	}
	columnID, ok := paramInt(c, "columnId")
	if !ok {
		return
	}
	optID, ok := paramInt(c, "optionId")
	if !ok {
		return
	}
	if err := h.boardUseCase.DeleteStatusOption(c.Request.Context(), currentUserID(c), boardID, columnID, optID); err != nil {
		h.respond(c, err, "Delete status option failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Status option deleted"})
}
