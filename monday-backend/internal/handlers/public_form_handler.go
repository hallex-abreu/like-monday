package handlers

import (
	"net/http"

	"friday/internal/entities"

	"github.com/gin-gonic/gin"
)

// GetPublicForm godoc
// @Summary      Obter formulário público (sem autenticação)
// @Tags         public
// @Produce      json
// @Param        token  path      string  true  "Token do link público do formulário"
// @Success      200    {object}  handlers.SuccessResponse
// @Failure      403    {object}  handlers.ErrorResponse
// @Failure      404    {object}  handlers.ErrorResponse
// @Router       /public/forms/{token} [get]
func (h *BoardHandler) GetPublicForm(c *gin.Context) {
	token := c.Param("token")
	if token == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_token", Message: "Token ausente"})
		return
	}
	res, err := h.boardUseCase.GetPublicForm(c.Request.Context(), token)
	if err != nil {
		h.respond(c, err, "Get public form failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Form", Data: res})
}

// SubmitPublicForm godoc
// @Summary      Enviar resposta do formulário público (sem autenticação)
// @Tags         public
// @Accept       json
// @Produce      json
// @Param        token  path      string                            true  "Token do link público"
// @Param        body   body      entities.PublicFormSubmitRequest  true  "Resposta do formulário"
// @Success      201    {object}  handlers.SuccessResponse
// @Failure      401    {object}  handlers.ErrorResponse
// @Failure      403    {object}  handlers.ErrorResponse
// @Failure      404    {object}  handlers.ErrorResponse
// @Router       /public/forms/{token}/submit [post]
func (h *BoardHandler) SubmitPublicForm(c *gin.Context) {
	token := c.Param("token")
	if token == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_token", Message: "Token ausente"})
		return
	}
	var req entities.PublicFormSubmitRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.boardUseCase.SubmitPublicForm(c.Request.Context(), currentUserID(c), token, &req)
	if err != nil {
		h.respond(c, err, "Submit public form failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Item criado", Data: res})
}
