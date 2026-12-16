package handlers

import (
	"net/http"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type OkrHandler struct {
	okrUseCase *usecases.OkrUseCase
	validator  *validator.Validate
	logger     interfaces.LoggerInterface
}

func NewOkrHandler(okrUseCase *usecases.OkrUseCase, logger interfaces.LoggerInterface) *OkrHandler {
	return &OkrHandler{
		okrUseCase: okrUseCase,
		validator:  validator.New(),
		logger:     logger,
	}
}

func (h *OkrHandler) respond(c *gin.Context, err error, logMsg string) {
	status, code := mapBoardError(err)
	if status == http.StatusInternalServerError {
		h.logger.Error(logMsg, map[string]interface{}{"error": err.Error()})
	}
	c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
}

// bindAndValidate lê o JSON e valida; responde 400 e devolve false em erro.
func (h *OkrHandler) bindAndValidate(c *gin.Context, req interface{}) bool {
	if err := c.ShouldBindJSON(req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return false
	}
	if err := h.validator.Struct(req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return false
	}
	return true
}

// Overview godoc
// @Summary      Visão geral de OKRs
// @Description  Pastas (áreas) + objetivos com key results da conta.
// @Tags         okrs
// @Security     BearerAuth
// @Produce      json
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /okrs [get]
func (h *OkrHandler) Overview(c *gin.Context) {
	res, err := h.okrUseCase.Overview(c.Request.Context(), currentUserID(c))
	if err != nil {
		h.respond(c, err, "OKR overview failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "OKRs", Data: res})
}

// CreateFolder godoc
// @Summary      Criar pasta (área) de OKRs
// @Tags         okrs
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body  entities.CreateOkrFolderRequest  true  "Dados da pasta"
// @Success      201  {object}  handlers.SuccessResponse
// @Router       /okrs/folders [post]
func (h *OkrHandler) CreateFolder(c *gin.Context) {
	var req entities.CreateOkrFolderRequest
	if !h.bindAndValidate(c, &req) {
		return
	}
	res, err := h.okrUseCase.CreateFolder(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		h.respond(c, err, "Create OKR folder failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Folder created", Data: res})
}

// UpdateFolder godoc
// @Summary      Renomear pasta de OKRs
// @Tags         okrs
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path  int                              true  "ID da pasta"
// @Param        body  body  entities.UpdateOkrFolderRequest  true  "Novo nome"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /okrs/folders/{id} [patch]
func (h *OkrHandler) UpdateFolder(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.UpdateOkrFolderRequest
	if !h.bindAndValidate(c, &req) {
		return
	}
	res, err := h.okrUseCase.UpdateFolder(c.Request.Context(), currentUserID(c), id, &req)
	if err != nil {
		h.respond(c, err, "Update OKR folder failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Folder updated", Data: res})
}

// DeleteFolder godoc
// @Summary      Excluir pasta de OKRs
// @Description  Os objetivos da pasta são movidos para "sem pasta".
// @Tags         okrs
// @Security     BearerAuth
// @Produce      json
// @Param        id  path  int  true  "ID da pasta"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /okrs/folders/{id} [delete]
func (h *OkrHandler) DeleteFolder(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	if err := h.okrUseCase.DeleteFolder(c.Request.Context(), currentUserID(c), id); err != nil {
		h.respond(c, err, "Delete OKR folder failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Folder deleted"})
}

// CreateObjective godoc
// @Summary      Criar objetivo
// @Tags         okrs
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body  entities.CreateObjectiveRequest  true  "Dados do objetivo"
// @Success      201  {object}  handlers.SuccessResponse
// @Router       /okrs/objectives [post]
func (h *OkrHandler) CreateObjective(c *gin.Context) {
	var req entities.CreateObjectiveRequest
	if !h.bindAndValidate(c, &req) {
		return
	}
	res, err := h.okrUseCase.CreateObjective(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		h.respond(c, err, "Create objective failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Objective created", Data: res})
}

// UpdateObjective godoc
// @Summary      Editar objetivo
// @Tags         okrs
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path  int                              true  "ID do objetivo"
// @Param        body  body  entities.UpdateObjectiveRequest  true  "Campos a alterar"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /okrs/objectives/{id} [patch]
func (h *OkrHandler) UpdateObjective(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.UpdateObjectiveRequest
	if !h.bindAndValidate(c, &req) {
		return
	}
	res, err := h.okrUseCase.UpdateObjective(c.Request.Context(), currentUserID(c), id, &req)
	if err != nil {
		h.respond(c, err, "Update objective failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Objective updated", Data: res})
}

// DeleteObjective godoc
// @Summary      Excluir objetivo (e seus key results)
// @Tags         okrs
// @Security     BearerAuth
// @Produce      json
// @Param        id  path  int  true  "ID do objetivo"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /okrs/objectives/{id} [delete]
func (h *OkrHandler) DeleteObjective(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	if err := h.okrUseCase.DeleteObjective(c.Request.Context(), currentUserID(c), id); err != nil {
		h.respond(c, err, "Delete objective failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Objective deleted"})
}

// CreateKeyResult godoc
// @Summary      Criar key result
// @Tags         okrs
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path  int                              true  "ID do objetivo"
// @Param        body  body  entities.CreateKeyResultRequest  true  "Dados do KR"
// @Success      201  {object}  handlers.SuccessResponse
// @Router       /okrs/objectives/{id}/key-results [post]
func (h *OkrHandler) CreateKeyResult(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.CreateKeyResultRequest
	if !h.bindAndValidate(c, &req) {
		return
	}
	res, err := h.okrUseCase.CreateKeyResult(c.Request.Context(), currentUserID(c), id, &req)
	if err != nil {
		h.respond(c, err, "Create key result failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Key result created", Data: res})
}

// UpdateKeyResult godoc
// @Summary      Editar key result (título/progresso)
// @Tags         okrs
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path  int                              true  "ID do objetivo"
// @Param        krId  path  int                              true  "ID do key result"
// @Param        body  body  entities.UpdateKeyResultRequest  true  "Campos a alterar"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /okrs/objectives/{id}/key-results/{krId} [patch]
func (h *OkrHandler) UpdateKeyResult(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	krID, ok := paramInt(c, "krId")
	if !ok {
		return
	}
	var req entities.UpdateKeyResultRequest
	if !h.bindAndValidate(c, &req) {
		return
	}
	res, err := h.okrUseCase.UpdateKeyResult(c.Request.Context(), currentUserID(c), id, krID, &req)
	if err != nil {
		h.respond(c, err, "Update key result failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Key result updated", Data: res})
}

// DeleteKeyResult godoc
// @Summary      Excluir key result
// @Tags         okrs
// @Security     BearerAuth
// @Produce      json
// @Param        id    path  int  true  "ID do objetivo"
// @Param        krId  path  int  true  "ID do key result"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /okrs/objectives/{id}/key-results/{krId} [delete]
func (h *OkrHandler) DeleteKeyResult(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	krID, ok := paramInt(c, "krId")
	if !ok {
		return
	}
	if err := h.okrUseCase.DeleteKeyResult(c.Request.Context(), currentUserID(c), id, krID); err != nil {
		h.respond(c, err, "Delete key result failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Key result deleted"})
}
