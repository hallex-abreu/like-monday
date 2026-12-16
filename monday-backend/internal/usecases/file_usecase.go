package usecases

import (
	"context"
	"errors"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"path/filepath"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/utils"

	"github.com/google/uuid"
)

// Prefixos (pastas) por contexto de uso.
const (
	prefixPhoto = "photos"
	prefixItem  = "items"
	prefixFile  = "files"
)

type FileUseCase struct {
	fileRepo  interfaces.FileRepositoryInterface
	storage   interfaces.FileStorage
	userRepo  interfaces.UserRepositoryInterface
	boardRepo interfaces.BoardRepositoryInterface
}

func NewFileUseCase(
	fileRepo interfaces.FileRepositoryInterface,
	storage interfaces.FileStorage,
	userRepo interfaces.UserRepositoryInterface,
	boardRepo interfaces.BoardRepositoryInterface,
) *FileUseCase {
	return &FileUseCase{
		fileRepo:  fileRepo,
		storage:   storage,
		userRepo:  userRepo,
		boardRepo: boardRepo,
	}
}

func (uc *FileUseCase) getActor(ctx context.Context, actorID int) (*entities.User, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil {
		return nil, fmt.Errorf("failed to get actor: %w", err)
	}
	if actor == nil {
		return nil, errors.New("unauthorized")
	}
	return actor, nil
}

// store grava o arquivo no storage e cria o registro em file_uploads.
// uploaderID é nil para envios anônimos (formulário público sem sessão).
func (uc *FileUseCase) store(ctx context.Context, accountID int, uploaderID *int, prefix string, itemID int, fh *multipart.FileHeader) (*entities.FileUpload, error) {
	src, err := fh.Open()
	if err != nil {
		return nil, fmt.Errorf("failed to open uploaded file: %w", err)
	}
	defer src.Close()

	data, err := io.ReadAll(src)
	if err != nil {
		return nil, fmt.Errorf("failed to read uploaded file: %w", err)
	}

	ext := filepath.Ext(fh.Filename)
	contentType := fh.Header.Get("Content-Type")
	if contentType == "" {
		if ext != "" {
			contentType = mime.TypeByExtension(ext)
		}
	}
	// Não confiamos no Content-Type do cliente: quando ausente ou genérico,
	// detecta pelo conteúdo (primeiros 512 bytes).
	if contentType == "" || contentType == "application/octet-stream" {
		contentType = http.DetectContentType(data)
	}

	key := fmt.Sprintf("%s/%s%s", prefix, uuid.New().String(), ext)

	url, err := uc.storage.Save(ctx, key, data, contentType)
	if err != nil {
		return nil, err
	}

	file := &entities.FileUpload{
		AccountID:    accountID,
		UploaderID:   uploaderID,
		ItemID:       itemID,
		OriginalName: fh.Filename,
		StorageKey:   key,
		URL:          url,
		Size:         fh.Size,
		MimeType:     contentType,
	}
	created, err := uc.fileRepo.Create(ctx, file)
	if err != nil {
		// Tenta limpar o objeto órfão no storage; ignora erro de limpeza.
		_ = uc.storage.Delete(ctx, key)
		return nil, fmt.Errorf("failed to persist file metadata: %w", err)
	}
	return created, nil
}

// Upload é o caminho genérico autenticado (usado pela coluna de arquivo no app). Não associa a item.
func (uc *FileUseCase) Upload(ctx context.Context, actorID int, fh *multipart.FileHeader) (*entities.FileUploadResponse, error) {
	actor, err := uc.getActor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	uploaderID := actor.ID
	created, err := uc.store(ctx, actor.AccountID, &uploaderID, prefixFile, 0, fh)
	if err != nil {
		return nil, err
	}
	return created.ToResponse(), nil
}

// PublicUpload é o caminho anônimo para a coluna de arquivo no formulário
// público. O accountID vem do token do form (handler resolve view → board →
// account). Se o visitante também estiver logado, o handler já garante que a
// conta da sessão bate com a conta do form — caso contrário, accountID tem
// prioridade.
func (uc *FileUseCase) PublicUpload(ctx context.Context, accountID int, fh *multipart.FileHeader) (*entities.FileUploadResponse, error) {
	created, err := uc.store(ctx, accountID, nil, prefixFile, 0, fh)
	if err != nil {
		return nil, err
	}
	return created.ToResponse(), nil
}

// GetMe retorna o usuário autenticado (inclui photo_url).
func (uc *FileUseCase) GetMe(ctx context.Context, actorID int) (*entities.UserResponse, error) {
	actor, err := uc.getActor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	return actor.ToResponse(), nil
}

// UploadAvatar sobe a foto do usuário e atualiza User.PhotoURL.
func (uc *FileUseCase) UploadAvatar(ctx context.Context, actorID int, fh *multipart.FileHeader) (*entities.UserResponse, error) {
	actor, err := uc.getActor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	uploaderID := actor.ID
	created, err := uc.store(ctx, actor.AccountID, &uploaderID, prefixPhoto, 0, fh)
	if err != nil {
		return nil, err
	}
	actor.PhotoURL = created.URL
	updated, err := uc.userRepo.Update(ctx, actor.ID, actor)
	if err != nil {
		return nil, fmt.Errorf("failed to update user photo: %w", err)
	}
	return updated.ToResponse(), nil
}

// assertItemWrite garante que o item existe, pertence à conta do ator e que o
// papel dele permite editar conteúdo. Retorna o item.
func (uc *FileUseCase) assertItemWrite(ctx context.Context, actor *entities.User, itemID int) (*entities.Item, error) {
	item, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil {
		return nil, fmt.Errorf("failed to get item: %w", err)
	}
	if item == nil {
		return nil, errors.New("not_found")
	}
	board, err := uc.boardRepo.GetBoard(ctx, item.BoardID)
	if err != nil {
		return nil, fmt.Errorf("failed to get board: %w", err)
	}
	if board == nil || board.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	if !canEditContent(ctx, actor) {
		return nil, errors.New("forbidden")
	}
	return item, nil
}

// UploadItemFile anexa um arquivo a um item (tarefa).
func (uc *FileUseCase) UploadItemFile(ctx context.Context, actorID, itemID int, fh *multipart.FileHeader) (*entities.FileUploadResponse, error) {
	actor, err := uc.getActor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if _, err := uc.assertItemWrite(ctx, actor, itemID); err != nil {
		return nil, err
	}
	uploaderID := actor.ID
	created, err := uc.store(ctx, actor.AccountID, &uploaderID, prefixItem, itemID, fh)
	if err != nil {
		return nil, err
	}
	return created.ToResponse(), nil
}

// ListItemFiles lista os anexos de um item.
func (uc *FileUseCase) ListItemFiles(ctx context.Context, actorID, itemID int) ([]*entities.FileUploadResponse, error) {
	actor, err := uc.getActor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	// Reusa a verificação de acesso à conta do board (leitura).
	item, err := uc.boardRepo.GetItem(ctx, itemID)
	if err != nil {
		return nil, fmt.Errorf("failed to get item: %w", err)
	}
	if item == nil {
		return nil, errors.New("not_found")
	}
	board, err := uc.boardRepo.GetBoard(ctx, item.BoardID)
	if err != nil {
		return nil, fmt.Errorf("failed to get board: %w", err)
	}
	if board == nil || board.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}

	files, err := uc.fileRepo.ListByItem(ctx, itemID)
	if err != nil {
		return nil, fmt.Errorf("failed to list files: %w", err)
	}
	return toFileResponses(files), nil
}

// ListBoardFiles lista os anexos de todos os itens de um board (view Arquivos).
func (uc *FileUseCase) ListBoardFiles(ctx context.Context, actorID, boardID int) ([]*entities.FileUploadResponse, error) {
	actor, err := uc.getActor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	board, err := uc.boardRepo.GetBoard(ctx, boardID)
	if err != nil {
		return nil, fmt.Errorf("failed to get board: %w", err)
	}
	if board == nil || board.AccountID != actor.AccountID {
		return nil, errors.New("not_found")
	}
	files, err := uc.fileRepo.ListByBoard(ctx, boardID)
	if err != nil {
		return nil, fmt.Errorf("failed to list board files: %w", err)
	}
	return toFileResponses(files), nil
}

// GetFiles resolve metadados por IDs (usado para renderizar a coluna de arquivo),
// filtrando para a conta do ator.
func (uc *FileUseCase) GetFiles(ctx context.Context, actorID int, ids []int) ([]*entities.FileUploadResponse, error) {
	actor, err := uc.getActor(ctx, actorID)
	if err != nil {
		return nil, err
	}
	files, err := uc.fileRepo.GetByIDs(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("failed to get files: %w", err)
	}
	out := make([]*entities.FileUploadResponse, 0, len(files))
	for _, f := range files {
		if f.AccountID == actor.AccountID {
			out = append(out, f.ToResponse())
		}
	}
	return out, nil
}

// Download autoriza e devolve os bytes de um arquivo. O acesso é liberado por
// URL assinada (exp+sig) OU por sessão autenticada da mesma conta do arquivo.
func (uc *FileUseCase) Download(ctx context.Context, actorID, fileID int, exp, sig string) (*entities.FileUpload, []byte, error) {
	file, err := uc.fileRepo.GetByID(ctx, fileID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to get file: %w", err)
	}
	if file == nil {
		return nil, nil, errors.New("not_found")
	}
	authorized := utils.VerifyFileSig(fileID, exp, sig)
	if !authorized && actorID != 0 {
		if actor, aErr := uc.userRepo.GetByID(ctx, actorID); aErr == nil && actor != nil && actor.AccountID == file.AccountID {
			authorized = true
		}
	}
	if !authorized {
		return nil, nil, errors.New("forbidden")
	}
	data, err := uc.storage.Read(ctx, file.StorageKey)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to read file from storage: %w", err)
	}
	return file, data, nil
}

// DeleteFile remove um arquivo do storage e do banco (mesma conta + papel de edição).
func (uc *FileUseCase) DeleteFile(ctx context.Context, actorID, fileID int) error {
	actor, err := uc.getActor(ctx, actorID)
	if err != nil {
		return err
	}
	file, err := uc.fileRepo.GetByID(ctx, fileID)
	if err != nil {
		return fmt.Errorf("failed to get file: %w", err)
	}
	if file == nil || file.AccountID != actor.AccountID {
		return errors.New("not_found")
	}
	if !canEditContent(ctx, actor) {
		return errors.New("forbidden")
	}
	if err := uc.storage.Delete(ctx, file.StorageKey); err != nil {
		return fmt.Errorf("failed to delete from storage: %w", err)
	}
	if err := uc.fileRepo.Delete(ctx, fileID); err != nil {
		return fmt.Errorf("failed to delete file metadata: %w", err)
	}
	return nil
}

func toFileResponses(files []*entities.FileUpload) []*entities.FileUploadResponse {
	out := make([]*entities.FileUploadResponse, 0, len(files))
	for _, f := range files {
		out = append(out, f.ToResponse())
	}
	return out
}
