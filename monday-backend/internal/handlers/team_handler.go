package handlers

import (
	"net/http"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

type TeamHandler struct {
	teamUseCase *usecases.TeamUseCase
	validator   *validator.Validate
	logger      interfaces.LoggerInterface
}

func NewTeamHandler(teamUseCase *usecases.TeamUseCase, logger interfaces.LoggerInterface) *TeamHandler {
	return &TeamHandler{
		teamUseCase: teamUseCase,
		validator:   validator.New(),
		logger:      logger,
	}
}

func (h *TeamHandler) respond(c *gin.Context, err error, logMsg string) {
	status, code := mapBoardError(err)
	if status == http.StatusInternalServerError {
		h.logger.Error(logMsg, map[string]interface{}{"error": err.Error()})
	}
	c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
}

// Create godoc
// @Summary      Criar equipe
// @Description  Cria uma equipe na conta. Requer role owner/admin.
// @Tags         teams
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body      entities.CreateTeamRequest  true  "Dados da equipe"
// @Success      201   {object}  handlers.SuccessResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /teams [post]
func (h *TeamHandler) Create(c *gin.Context) {
	var req entities.CreateTeamRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.teamUseCase.CreateTeam(c.Request.Context(), currentUserID(c), &req)
	if err != nil {
		h.respond(c, err, "Create team failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "Team created", Data: res})
}

// List godoc
// @Summary      Listar equipes
// @Description  Lista as equipes da conta com os ids dos membros.
// @Tags         teams
// @Security     BearerAuth
// @Produce      json
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /teams [get]
func (h *TeamHandler) List(c *gin.Context) {
	res, err := h.teamUseCase.ListTeams(c.Request.Context(), currentUserID(c))
	if err != nil {
		h.respond(c, err, "List teams failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Teams", Data: res})
}

// Update godoc
// @Summary      Renomear equipe
// @Tags         teams
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                         true  "ID da equipe"
// @Param        body  body      entities.UpdateTeamRequest  true  "Novo nome"
// @Success      200   {object}  handlers.SuccessResponse
// @Router       /teams/{id} [patch]
func (h *TeamHandler) Update(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.UpdateTeamRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	res, err := h.teamUseCase.UpdateTeam(c.Request.Context(), currentUserID(c), id, &req)
	if err != nil {
		h.respond(c, err, "Update team failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Team updated", Data: res})
}

// Delete godoc
// @Summary      Excluir equipe
// @Tags         teams
// @Security     BearerAuth
// @Produce      json
// @Param        id  path  int  true  "ID da equipe"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /teams/{id} [delete]
func (h *TeamHandler) Delete(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	if err := h.teamUseCase.DeleteTeam(c.Request.Context(), currentUserID(c), id); err != nil {
		h.respond(c, err, "Delete team failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Team deleted"})
}

// AddMember godoc
// @Summary      Adicionar membro à equipe
// @Tags         teams
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        id    path      int                            true  "ID da equipe"
// @Param        body  body      entities.AddTeamMemberRequest  true  "Usuário"
// @Success      200   {object}  handlers.SuccessResponse
// @Router       /teams/{id}/members [post]
func (h *TeamHandler) AddMember(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	var req entities.AddTeamMemberRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "Invalid JSON: " + err.Error()})
		return
	}
	if err := h.validator.Struct(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "validation_error", Message: err.Error()})
		return
	}
	if err := h.teamUseCase.AddMember(c.Request.Context(), currentUserID(c), id, req.UserID); err != nil {
		h.respond(c, err, "Add team member failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Member added"})
}

// RemoveMember godoc
// @Summary      Remover membro da equipe
// @Tags         teams
// @Security     BearerAuth
// @Produce      json
// @Param        id      path  int  true  "ID da equipe"
// @Param        userId  path  int  true  "ID do usuário"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /teams/{id}/members/{userId} [delete]
func (h *TeamHandler) RemoveMember(c *gin.Context) {
	id, ok := paramInt(c, "id")
	if !ok {
		return
	}
	userID, ok := paramInt(c, "userId")
	if !ok {
		return
	}
	if err := h.teamUseCase.RemoveMember(c.Request.Context(), currentUserID(c), id, userID); err != nil {
		h.respond(c, err, "Remove team member failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Member removed"})
}
