package handlers

import (
	"net/http"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type PermissionHandler struct {
	permUseCase *usecases.PermissionUseCase
	validator   *validator.Validate
	logger      interfaces.LoggerInterface
}

func NewPermissionHandler(permUseCase *usecases.PermissionUseCase, logger interfaces.LoggerInterface) *PermissionHandler {
	return &PermissionHandler{
		permUseCase: permUseCase,
		validator:   validator.New(),
		logger:      logger,
	}
}

func (h *PermissionHandler) respond(c *gin.Context, err error, logMsg string) {
	status, code := mapBoardError(err)
	if status == http.StatusInternalServerError {
		h.logger.Error(logMsg, map[string]interface{}{"error": err.Error()})
	}
	c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
}

// Matrix godoc
// @Summary      Matriz de permissões da conta
// @Description  Catálogo de permissões + valores efetivos por papel (member/viewer/guest). Owner/admin apenas.
// @Tags         permissions
// @Security     BearerAuth
// @Produce      json
// @Success      200  {object}  handlers.SuccessResponse
// @Failure      403  {object}  handlers.ErrorResponse
// @Router       /permissions [get]
func (h *PermissionHandler) Matrix(c *gin.Context) {
	res, err := h.permUseCase.Matrix(c.Request.Context(), currentUserID(c))
	if err != nil {
		h.respond(c, err, "Permission matrix failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Permissions", Data: res})
}

// Mine godoc
// @Summary      Permissões efetivas do usuário autenticado
// @Description  Mapa chave->bool das permissões do próprio usuário (matriz da conta aplicada).
// @Tags         permissions
// @Security     BearerAuth
// @Produce      json
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /me/permissions [get]
func (h *PermissionHandler) Mine(c *gin.Context) {
	res, err := h.permUseCase.Mine(c.Request.Context(), currentUserID(c))
	if err != nil {
		h.respond(c, err, "My permissions failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "My permissions", Data: res})
}

// Set godoc
// @Summary      Alterar uma permissão de um papel
// @Description  Grava um override da matriz para member/viewer/guest. Owner/admin apenas.
// @Tags         permissions
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body  entities.SetPermissionRequest  true  "Papel, chave e valor"
// @Success      200  {object}  handlers.SuccessResponse
// @Failure      403  {object}  handlers.ErrorResponse
// @Router       /permissions [put]
func (h *PermissionHandler) Set(c *gin.Context) {
	var req entities.SetPermissionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	if err := h.permUseCase.Set(c.Request.Context(), currentUserID(c), &req); err != nil {
		h.respond(c, err, "Set permission failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Permission updated"})
}
