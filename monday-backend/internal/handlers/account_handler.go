package handlers

import (
	"errors"
	"net/http"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// AccountHandler expõe ações sensíveis da conta que só o owner pode executar.
// Aplica-se a Central da Conta (/account no frontend).
type AccountHandler struct {
	userRepo      interfaces.UserRepositoryInterface
	accountRepo   interfaces.AccountRepositoryInterface
	boardRepo     interfaces.BoardRepositoryInterface
	workspaceRepo interfaces.WorkspaceRepositoryInterface
}

func NewAccountHandler(
	userRepo interfaces.UserRepositoryInterface,
	accountRepo interfaces.AccountRepositoryInterface,
	boardRepo interfaces.BoardRepositoryInterface,
	workspaceRepo interfaces.WorkspaceRepositoryInterface,
) *AccountHandler {
	return &AccountHandler{
		userRepo:      userRepo,
		accountRepo:   accountRepo,
		boardRepo:     boardRepo,
		workspaceRepo: workspaceRepo,
	}
}

type transferOwnershipRequest struct {
	TargetEmail string `json:"target_email" validate:"required,email,max=255"`
	Password    string `json:"password" validate:"required,min=6,max=255"`
}

// TransferOwnership godoc
// @Summary      Transferir propriedade da conta
// @Description  Transfere a conta para outro membro. Apenas o owner pode executar.
// @Tags         accounts
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body  handlers.transferOwnershipRequest  true  "Email do novo dono + senha do owner atual"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Failure      404   {object}  handlers.ErrorResponse
// @Router       /accounts/transfer [post]
func (h *AccountHandler) TransferOwnership(c *gin.Context) {
	actorID := currentUserID(c)
	actor, err := h.userRepo.GetByID(c.Request.Context(), actorID)
	if err != nil || actor == nil {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "unauthorized", Message: "Sessão inválida"})
		return
	}
	if actor.Role != entities.RoleOwner {
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "forbidden", Message: "Apenas o dono pode transferir a propriedade"})
		return
	}

	var req transferOwnershipRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}

	// Verifica senha do owner atual.
	if err := utils.CheckPasswordHash(actor.Password, req.Password); err != nil {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "invalid_password", Message: "Senha incorreta"})
		return
	}

	// Busca o novo dono (precisa ser da mesma conta).
	target, err := h.userRepo.GetByEmail(c.Request.Context(), req.TargetEmail)
	if err != nil || target == nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: "Usuário destino não encontrado"})
		return
	}
	if target.AccountID != actor.AccountID {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: "Usuário destino não pertence a esta conta"})
		return
	}
	if target.ID == actor.ID {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "self_transfer", Message: "Você já é o dono"})
		return
	}

	// Transfere.
	if err := h.accountRepo.UpdateOwner(c.Request.Context(), actor.AccountID, target.ID); err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	// Owner atual vira admin; novo owner vira owner.
	actor.Role = entities.RoleAdmin
	if _, err := h.userRepo.Update(c.Request.Context(), actor.ID, actor); err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	target.Role = entities.RoleOwner
	if _, err := h.userRepo.Update(c.Request.Context(), target.ID, target); err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}

	c.JSON(http.StatusOK, SuccessResponse{Message: "Propriedade transferida com sucesso"})
}

type closeAccountRequest struct {
	Confirmation string `json:"confirmation" validate:"required,min=1,max=20"`
}

// CloseAccount godoc
// @Summary      Encerrar conta
// @Description  Encerra a conta, removendo workspaces, boards, itens, atualizações e membros. Apenas o owner pode executar. Requer que o body tenha `{"confirmation":"EXCLUIR"}`.
// @Tags         accounts
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body  body  handlers.closeAccountRequest  true  "Confirmação textual"
// @Success      200   {object}  handlers.SuccessResponse
// @Failure      400   {object}  handlers.ErrorResponse
// @Failure      403   {object}  handlers.ErrorResponse
// @Router       /accounts/close [post]
func (h *AccountHandler) CloseAccount(c *gin.Context) {
	actorID := currentUserID(c)
	actor, err := h.userRepo.GetByID(c.Request.Context(), actorID)
	if err != nil || actor == nil {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "unauthorized", Message: "Sessão inválida"})
		return
	}
	if actor.Role != entities.RoleOwner {
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "forbidden", Message: "Apenas o dono pode encerrar a conta"})
		return
	}

	var req closeAccountRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	if req.Confirmation != "EXCLUIR" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_confirmation", Message: "Digite EXCLUIR para confirmar"})
		return
	}

	// Remove em cascata: workspaces da conta → seus boards (cascata via boardRepo.DeleteBoard).
	// Membros da conta → cada um é removido.
	workspaces, err := h.workspaceRepo.ListByAccount(c.Request.Context(), actor.AccountID)
	if err == nil {
		for _, w := range workspaces {
			boards, _ := h.boardRepo.ListBoardsByWorkspace(c.Request.Context(), w.ID)
			for _, b := range boards {
				_ = h.boardRepo.DeleteBoard(c.Request.Context(), b.ID)
			}
			_ = h.workspaceRepo.Delete(c.Request.Context(), w.ID)
		}
	}

	members, err := h.userRepo.ListByAccount(c.Request.Context(), actor.AccountID)
	if err == nil {
		for _, m := range members {
			_ = h.userRepo.Delete(c.Request.Context(), m.ID)
		}
	}

	c.JSON(http.StatusOK, SuccessResponse{Message: "Conta encerrada com sucesso"})
}

// silencia linter
var _ = gorm.ErrRecordNotFound
var _ = errors.New
