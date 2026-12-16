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

type DocHandler struct {
	docUseCase *usecases.DocUseCase
	validator  *validator.Validate
	logger     interfaces.LoggerInterface
}

func NewDocHandler(docUseCase *usecases.DocUseCase, logger interfaces.LoggerInterface) *DocHandler {
	return &DocHandler{
		docUseCase: docUseCase,
		validator:  validator.New(),
		logger:     logger,
	}
}

func (h *DocHandler) respond(c *gin.Context, err error, logMsg string) {
	status, code := mapBoardError(err)
	if status == http.StatusInternalServerError {
		h.logger.Error(logMsg, map[string]interface{}{"error": err.Error()})
	}
	c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
}

// Create godoc
// @Summary      Criar documento
// @Description  Cria um documento vazio dentro de um workspace. Requer role owner/admin.
// @Tags         docs
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.CreateDocRequest  true  "Dados do documento"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /docs [post]
func (h *DocHandler) Create(c *gin.Context) {
	var req entities.CreateDocRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.docUseCase.CreateDoc(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		h.respond(c, err, "Create doc failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Doc created", Data: res})
}

// Get godoc
// @Summary      Obter documento completo
// @Description  Retorna o documento com o conteúdo.
// @Tags         docs
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID do documento"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /docs/{id} [get]
func (h *DocHandler) Get(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	res, err := h.docUseCase.GetDoc(c.Request.Context(), currentUserID(c), id)
	if err != nil {
		h.respond(c, err, "Get doc failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// List godoc
// @Summary      Listar documentos de um workspace
// @Tags         docs
// @Security     BearerAuth
// @Produce      json
// @Param        workspace_id  query     int  true  "ID do workspace"
// @Success      200           {object}  handlers.SuccessResponse
// @Failure      400           {object}  handlers.ErrorResponse
// @Router       /docs [get]
func (h *DocHandler) List(c *gin.Context) {
	workspaceID, err := strconv.Atoi(c.Query("workspace_id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "missing or invalid workspace_id"})
		return
	}
	res, err := h.docUseCase.ListDocs(c.Request.Context(), currentUserID(c), workspaceID)
	if err != nil {
		h.respond(c, err, "List docs failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// Update godoc
// @Summary      Atualizar documento
// @Description  Atualiza título e/ou conteúdo (autosave). Requer role owner/admin/member.
// @Tags         docs
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                        true  "ID do documento"
// @Param        body  body      entities.UpdateDocRequest  true  "Campos a atualizar"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /docs/{id} [patch]
func (h *DocHandler) Update(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.UpdateDocRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	res, err := h.docUseCase.UpdateDoc(c.Request.Context(), currentUserID(c), id, &req)
	if err != nil {
		h.respond(c, err, "Update doc failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Doc updated", Data: res})
}

// Delete godoc
// @Summary      Excluir documento
// @Description  Remove um documento. Requer role owner/admin.
// @Tags         docs
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID do documento"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /docs/{id} [delete]
func (h *DocHandler) Delete(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	if err := h.docUseCase.DeleteDoc(c.Request.Context(), currentUserID(c), id); err != nil {
		h.respond(c, err, "Delete doc failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Doc deleted"})
}
