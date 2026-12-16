package handlers

import (
	"net/http"
	"strconv"

	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type NotificationHandler struct {
	notifUseCase *usecases.NotificationUseCase
	validator    *validator.Validate
	logger       interfaces.LoggerInterface
}

func NewNotificationHandler(uc *usecases.NotificationUseCase, logger interfaces.LoggerInterface) *NotificationHandler {
	return &NotificationHandler{notifUseCase: uc, validator: validator.New(), logger: logger}
}

// List godoc
// @Summary      Listar notificações
// @Tags         notifications
// @Security     BearerAuth
// @Produce      json
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Router       /notifications [get]
func (h *NotificationHandler) List(c *gin.Context) {
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "30"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))
	res, err := h.notifUseCase.List(c.Request.Context(), currentUserID(c), limit, offset)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// UpdatePreferences godoc
// @Summary      Preferências de notificação do usuário
// @Tags         notifications
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /me/preferences [patch]
func (h *NotificationHandler) UpdatePreferences(c *gin.Context) {
	var req struct {
		NotifyEmail *bool `json:"notify_email"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if req.NotifyEmail != nil {
		if err := h.notifUseCase.SetEmailPreference(c.Request.Context(), currentUserID(c), *req.NotifyEmail); err != nil {
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
			return
		}
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Preferences updated"})
}

// MarkRead godoc
// @Summary      Marcar notificação como lida
// @Tags         notifications
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID da notificação"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Router       /notifications/{id}/read [patch]
func (h *NotificationHandler) MarkRead(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	if err := h.notifUseCase.MarkRead(c.Request.Context(), currentUserID(c), id); err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok"})
}

// MarkAllRead godoc
// @Summary      Marcar todas as notificações como lidas
// @Tags         notifications
// @Security     BearerAuth
// @Produce      json
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Router       /notifications/mark-all-read [post]
func (h *NotificationHandler) MarkAllRead(c *gin.Context) {
	if err := h.notifUseCase.MarkAllRead(c.Request.Context(), currentUserID(c)); err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok"})
}

// CountUnread godoc
// @Summary      Contar notificações não lidas
// @Tags         notifications
// @Security     BearerAuth
// @Produce      json
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Router       /notifications/unread-count [get]
func (h *NotificationHandler) CountUnread(c *gin.Context) {
	count, err := h.notifUseCase.CountUnread(c.Request.Context(), currentUserID(c))
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: gin.H{"count": count}})
}
