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

type EmployeeHandler struct {
	employeeUseCase *usecases.EmployeeUseCase
	validator       *validator.Validate
	logger          interfaces.LoggerInterface
}

func NewEmployeeHandler(employeeUseCase *usecases.EmployeeUseCase, logger interfaces.LoggerInterface) *EmployeeHandler {
	return &EmployeeHandler{
		employeeUseCase: employeeUseCase,
		validator:       validator.New(),
		logger:          logger,
	}
}

// Create godoc
// @Summary      Cadastrar funcionário
// @Description  Dono/admin cadastra um funcionário na conta (senha temporária enviada por e-mail). Requer role owner/admin.
// @Tags         employees
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.CreateEmployeeRequest  true  "Dados do funcionário"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Failure      409   {object}  handlers.ErrorResponse
// @Router       /employees [post]
func (h *EmployeeHandler) Create(c *gin.Context) {
	var req entities.CreateEmployeeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}

	res, err := h.employeeUseCase.CreateEmployee(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		status, code := mapEmployeeError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("Create employee failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Employee created successfully", Data: res})
}

// List godoc
// @Summary      Listar funcionários
// @Description  Lista os membros da conta do usuário autenticado.
// @Tags         employees
// @Security     BearerAuth
// @Produce      json
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      401   {object}  handlers.ErrorResponse
// @Router       /employees [get]
func (h *EmployeeHandler) List(c *gin.Context) {
	res, err := h.employeeUseCase.ListEmployees(c.Request.Context(), currentUserID(c))
	if err != nil {
		status, code := mapEmployeeError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("List employees failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// Delete godoc
// @Summary      Remover funcionário
// @Description  Remove um funcionário da conta. Requer role owner/admin; não permite remover o dono.
// @Tags         employees
// @Security     BearerAuth
// @Produce      json
// @Param        id    path      int  true  "ID do funcionário"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /employees/{id} [delete]
func (h *EmployeeHandler) Delete(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_id", Message: "Invalid employee ID"})
		return
	}
	if err := h.employeeUseCase.DeleteEmployee(c.Request.Context(), currentUserID(c), id); err != nil {
		status, code := mapEmployeeError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("Delete employee failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Employee removed successfully"})
}

// UpdateRole godoc
// @Summary      Alterar papel de um membro
// @Tags         employees
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int  true  "ID do membro"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /employees/{id}/role [patch]
func (h *EmployeeHandler) UpdateRole(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_id", Message: "Invalid employee ID"})
		return
	}
	var req struct {
		Role string `json:"role" validate:"required,oneof=admin member viewer guest"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.employeeUseCase.UpdateEmployeeRole(c.Request.Context(), currentUserID(c), id, req.Role)
	if err != nil {
		status, code := mapEmployeeError(err)
		if status == http.StatusInternalServerError {
			h.logger.Error("Update employee role failed", map[string]interface{}{"error": err.Error()})
		}
		c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Role updated", Data: res})
}

func mapEmployeeError(err error) (int, string) {
	switch err.Error() {
	case "forbidden", "cannot_delete_owner", "cannot_change_owner_role", "cannot_change_own_role":
		return http.StatusForbidden, err.Error()
	case "unauthorized":
		return http.StatusUnauthorized, "unauthorized"
	case "not_found":
		return http.StatusNotFound, "not_found"
	case "email_already_registered":
		return http.StatusConflict, "email_already_registered"
	default:
		return http.StatusInternalServerError, "internal_error"
	}
}
