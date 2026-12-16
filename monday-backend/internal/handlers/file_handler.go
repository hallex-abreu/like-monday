package handlers

import (
	"net/http"
	"strconv"
	"strings"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/usecases"

	"github.com/gin-gonic/gin"
)

// MaxUploadSize limita o tamanho de cada upload (25MB).
const MaxUploadSize = 25 << 20

type FileHandler struct {
	fileUseCase *usecases.FileUseCase
	boardRepo   interfaces.BoardRepositoryInterface
	userRepo    interfaces.UserRepositoryInterface
	logger      interfaces.LoggerInterface
}

func NewFileHandler(
	fileUseCase *usecases.FileUseCase,
	boardRepo interfaces.BoardRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
	logger interfaces.LoggerInterface,
) *FileHandler {
	return &FileHandler{
		fileUseCase: fileUseCase,
		boardRepo:   boardRepo,
		userRepo:    userRepo,
		logger:      logger,
	}
}

// limitBody aplica o limite de tamanho ao corpo do upload.
func (h *FileHandler) limitBody(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, MaxUploadSize)
}

// Me godoc
// @Summary      Usuário atual
// @Tags         me
// @Security     BearerAuth
// @Produce      json
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /me [get]
func (h *FileHandler) Me(c *gin.Context) {
	res, err := h.fileUseCase.GetMe(c.Request.Context(), currentUserID(c))
	if err != nil {
		h.respond(c, err, "Get current user failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// UploadAvatar godoc
// @Summary      Enviar foto do usuário
// @Tags         me
// @Security     BearerAuth
// @Accept       multipart/form-data
// @Produce      json
// @Param        file  formData  file  true  "Arquivo de imagem"
// @Success      200   {object}  handlers.SuccessResponse
// @Router       /me/photo [post]
func (h *FileHandler) UploadAvatar(c *gin.Context) {
	h.limitBody(c)
	fh, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "missing form field 'file'"})
		return
	}
	res, err := h.fileUseCase.UploadAvatar(c.Request.Context(), currentUserID(c), fh)
	if err != nil {
		h.respond(c, err, "Upload avatar failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "Photo updated", Data: res})
}

// Upload godoc
// @Summary      Upload genérico (coluna de arquivo)
// @Tags         files
// @Security     BearerAuth
// @Accept       multipart/form-data
// @Produce      json
// @Param        file  formData  file  true  "Arquivo"
// @Success      201   {object}  handlers.SuccessResponse
// @Router       /uploads [post]
func (h *FileHandler) Upload(c *gin.Context) {
	h.limitBody(c)
	fh, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "missing form field 'file'"})
		return
	}
	res, err := h.fileUseCase.Upload(c.Request.Context(), currentUserID(c), fh)
	if err != nil {
		h.respond(c, err, "Upload failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "File uploaded", Data: res})
}

// PublicUpload godoc
// @Summary      Upload de arquivo (rota unificada, com ou sem sessão)
// @Description  Quando o visitante está autenticado (Bearer), o upload vai
// @Description  para a conta do usuário — é o caminho usado pela coluna de
// @Description  arquivo dentro do app. Quando não há sessão, exige o token
// @Description  do formulário (header X-Form-Token ou campo form_token) e o
// @Description  upload é atribuído à conta do board do form.
// @Tags         files
// @Accept       multipart/form-data
// @Produce      json
// @Param        file        formData  file  true  "Arquivo"
// @Param        form_token  formData  string false "Token do formulário (obrigatório quando não há sessão)"
// @Success      201         {object}  handlers.SuccessResponse
// @Failure      400         {object}  handlers.ErrorResponse
// @Failure      404         {object}  handlers.ErrorResponse
// @Router       /uploads [post]
func (h *FileHandler) PublicUpload(c *gin.Context) {
	h.limitBody(c)

	// Cenário 1: usuário autenticado (caminho do app). Reusa o método Upload
	// original, que já valida papel e atribui UploaderID + AccountID pelo usuário.
	if actorID := currentUserID(c); actorID != 0 {
		fh, err := c.FormFile("file")
		if err != nil {
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "missing form field 'file'"})
			return
		}
		res, err := h.fileUseCase.Upload(c.Request.Context(), actorID, fh)
		if err != nil {
			h.respond(c, err, "Upload failed")
			return
		}
		c.JSON(http.StatusCreated, SuccessResponse{Message: "File uploaded", Data: res})
		return
	}

	// Cenário 2: visitante anônimo. Exige token do form e resolve a conta via view → board.
	token := strings.TrimSpace(c.GetHeader("X-Form-Token"))
	if token == "" {
		token = strings.TrimSpace(c.PostForm("form_token"))
	}
	if token == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "missing form_token"})
		return
	}

	view, err := h.boardRepo.GetViewByToken(c.Request.Context(), token)
	if err != nil || view == nil || view.Type != entities.ViewForm {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: "form not found"})
		return
	}

	board, err := h.boardRepo.GetBoard(c.Request.Context(), view.BoardID)
	if err != nil || board == nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "not_found", Message: "form board not found"})
		return
	}
	accountID := board.AccountID

	fh, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "missing form field 'file'"})
		return
	}
	res, err := h.fileUseCase.PublicUpload(c.Request.Context(), accountID, fh)
	if err != nil {
		h.respond(c, err, "Public upload failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "File uploaded", Data: res})
}

// GetFiles godoc
// @Summary      Resolver metadados por IDs
// @Description  ?ids=1,2,3
// @Tags         files
// @Security     BearerAuth
// @Produce      json
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /files [get]
func (h *FileHandler) GetFiles(c *gin.Context) {
	ids := parseIDs(c.Query("ids"))
	res, err := h.fileUseCase.GetFiles(c.Request.Context(), currentUserID(c), ids)
	if err != nil {
		h.respond(c, err, "Get files failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// DeleteFile godoc
// @Summary      Excluir arquivo
// @Tags         files
// @Security     BearerAuth
// @Produce      json
// @Param        id   path  int  true  "ID do arquivo"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /files/{id} [delete]
func (h *FileHandler) DeleteFile(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_id", Message: "invalid file id"})
		return
	}
	if err := h.fileUseCase.DeleteFile(c.Request.Context(), currentUserID(c), id); err != nil {
		h.respond(c, err, "Delete file failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "File deleted"})
}

// UploadItemFile godoc
// @Summary      Anexar arquivo a uma tarefa
// @Tags         files
// @Security     BearerAuth
// @Accept       multipart/form-data
// @Produce      json
// @Param        id      path      int   true  "ID do board"
// @Param        itemId  path      int   true  "ID do item"
// @Param        file    formData  file  true  "Arquivo"
// @Success      201     {object}  handlers.SuccessResponse
// @Router       /boards/{id}/items/{itemId}/files [post]
func (h *FileHandler) UploadItemFile(c *gin.Context) {
	itemID, err := strconv.Atoi(c.Param("itemId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_id", Message: "invalid item id"})
		return
	}
	h.limitBody(c)
	fh, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_request", Message: "missing form field 'file'"})
		return
	}
	res, err := h.fileUseCase.UploadItemFile(c.Request.Context(), currentUserID(c), itemID, fh)
	if err != nil {
		h.respond(c, err, "Upload item file failed")
		return
	}
	c.JSON(http.StatusCreated, SuccessResponse{Message: "File attached", Data: res})
}

// ListItemFiles godoc
// @Summary      Listar anexos de uma tarefa
// @Tags         files
// @Security     BearerAuth
// @Produce      json
// @Param        id      path  int  true  "ID do board"
// @Param        itemId  path  int  true  "ID do item"
// @Success      200     {object}  handlers.SuccessResponse
// @Router       /boards/{id}/items/{itemId}/files [get]
// ListBoardFiles godoc
// @Summary      Listar anexos de um board (view Arquivos)
// @Tags         files
// @Security     BearerAuth
// @Produce      json
// @Param        id  path  int  true  "ID do board"
// @Success      200  {object}  handlers.SuccessResponse
// @Router       /boards/{id}/files [get]
func (h *FileHandler) ListBoardFiles(c *gin.Context) {
	boardID, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_id", Message: "invalid board id"})
		return
	}
	res, err := h.fileUseCase.ListBoardFiles(c.Request.Context(), currentUserID(c), boardID)
	if err != nil {
		h.respond(c, err, "List board files failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

func (h *FileHandler) ListItemFiles(c *gin.Context) {
	itemID, err := strconv.Atoi(c.Param("itemId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_id", Message: "invalid item id"})
		return
	}
	res, err := h.fileUseCase.ListItemFiles(c.Request.Context(), currentUserID(c), itemID)
	if err != nil {
		h.respond(c, err, "List item files failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "ok", Data: res})
}

// DeleteItemFile godoc
// @Summary      Remover anexo de uma tarefa
// @Tags         files
// @Security     BearerAuth
// @Produce      json
// @Param        id      path  int  true  "ID do board"
// @Param        itemId  path  int  true  "ID do item"
// @Param        fileId  path  int  true  "ID do arquivo"
// @Success      200     {object}  handlers.SuccessResponse
// @Router       /boards/{id}/items/{itemId}/files/{fileId} [delete]
func (h *FileHandler) DeleteItemFile(c *gin.Context) {
	fileID, err := strconv.Atoi(c.Param("fileId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_id", Message: "invalid file id"})
		return
	}
	if err := h.fileUseCase.DeleteFile(c.Request.Context(), currentUserID(c), fileID); err != nil {
		h.respond(c, err, "Delete item file failed")
		return
	}
	c.JSON(http.StatusOK, SuccessResponse{Message: "File deleted"})
}

// respond mapeia o erro do usecase para HTTP e loga erros internos.
// Download godoc
// @Summary      Baixar arquivo
// @Description  Serve o conteúdo de um arquivo. Autoriza por URL assinada (exp+sig) ou por sessão da mesma conta.
// @Tags         files
// @Produce      octet-stream
// @Param        id   path      int     true   "ID do arquivo"
// @Param        exp  query     string  false  "Expiração (unix) da URL assinada"
// @Param        sig  query     string  false  "Assinatura HMAC da URL"
// @Success      200  {file}    binary
// @Failure      403  {object}  handlers.ErrorResponse
// @Failure      404  {object}  handlers.ErrorResponse
// @Router       /files/{id}/download [get]
func (h *FileHandler) Download(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid_id", Message: "invalid file id"})
		return
	}
	file, data, err := h.fileUseCase.Download(c.Request.Context(), currentUserID(c), id, c.Query("exp"), c.Query("sig"))
	if err != nil {
		h.respond(c, err, "Download file failed")
		return
	}
	c.Header("Content-Disposition", `inline; filename="`+strings.ReplaceAll(file.OriginalName, `"`, "")+`"`)
	c.Header("Cache-Control", "private, max-age=3600")
	contentType := file.MimeType
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	c.Data(http.StatusOK, contentType, data)
}

func (h *FileHandler) respond(c *gin.Context, err error, logMsg string) {
	status, code := mapFileError(err)
	if status == http.StatusInternalServerError {
		h.logger.Error(logMsg, map[string]interface{}{"error": err.Error()})
	}
	c.JSON(status, ErrorResponse{Error: code, Message: err.Error()})
}

func mapFileError(err error) (int, string) {
	switch err.Error() {
	case "forbidden":
		return http.StatusForbidden, "forbidden"
	case "unauthorized":
		return http.StatusUnauthorized, "unauthorized"
	case "not_found":
		return http.StatusNotFound, "not_found"
	default:
		return http.StatusInternalServerError, "internal_error"
	}
}

// parseIDs converte "1,2,3" numa lista de inteiros (ignora itens inválidos).
func parseIDs(raw string) []int {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	ids := make([]int, 0, len(parts))
	for _, p := range parts {
		if n, err := strconv.Atoi(strings.TrimSpace(p)); err == nil {
			ids = append(ids, n)
		}
	}
	return ids
}
