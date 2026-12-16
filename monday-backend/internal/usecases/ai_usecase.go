package usecases

import (
	"context"
	"errors"
	"strings"

	"friday/internal/interfaces"
)

// ErrAINotConfigured indica que a conta ainda não salvou provedor + API key.
var ErrAINotConfigured = errors.New("a IA ainda não foi configurada; peça ao dono da conta para configurar em Integrações › IA")

// AIUseCase executa gerações de IA usando a config da conta do usuário.
// Disponível para qualquer membro autenticado — todos usam a key da conta,
// resolvida internamente (o membro nunca vê a chave).
type AIUseCase struct {
	aiSettings  *AISettingsUseCase
	userRepo    interfaces.UserRepositoryInterface
	provider    interfaces.AIProviderInterface
	fileRepo    interfaces.FileRepositoryInterface
	fileStorage interfaces.FileStorage
}

func NewAIUseCase(
	aiSettings *AISettingsUseCase,
	userRepo interfaces.UserRepositoryInterface,
	provider interfaces.AIProviderInterface,
	fileRepo interfaces.FileRepositoryInterface,
	fileStorage interfaces.FileStorage,
) *AIUseCase {
	return &AIUseCase{
		aiSettings:  aiSettings,
		userRepo:    userRepo,
		provider:    provider,
		fileRepo:    fileRepo,
		fileStorage: fileStorage,
	}
}

// Generate resolve a conta do ator, pega provedor/key/modelo e chama o LLM.
func (uc *AIUseCase) Generate(ctx context.Context, actorID int, prompt string) (string, error) {
	if strings.TrimSpace(prompt) == "" {
		return "", errors.New("informe um pedido para a IA")
	}
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil || actor == nil {
		return "", ErrAIUnauthorized
	}

	providerName, apiKey, model, err := uc.aiSettings.ResolveActiveKey(ctx, actor.AccountID)
	if err != nil {
		return "", err
	}
	if providerName == "" || apiKey == "" {
		return "", ErrAINotConfigured
	}

	return uc.provider.Generate(ctx, providerName, apiKey, model, prompt)
}

// GenerateFromFile lê um arquivo anexado (por ID) e o envia à IA junto do prompt.
// Valida que o arquivo pertence à conta do ator antes de ler os bytes.
func (uc *AIUseCase) GenerateFromFile(ctx context.Context, actorID int, prompt string, fileID int) (string, error) {
	if strings.TrimSpace(prompt) == "" {
		return "", errors.New("informe o que extrair do arquivo")
	}
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil || actor == nil {
		return "", ErrAIUnauthorized
	}

	providerName, apiKey, model, err := uc.aiSettings.ResolveActiveKey(ctx, actor.AccountID)
	if err != nil {
		return "", err
	}
	if providerName == "" || apiKey == "" {
		return "", ErrAINotConfigured
	}

	file, err := uc.fileRepo.GetByID(ctx, fileID)
	if err != nil {
		return "", err
	}
	if file == nil || file.AccountID != actor.AccountID {
		return "", errors.New("arquivo não encontrado")
	}

	data, err := uc.fileStorage.Read(ctx, file.StorageKey)
	if err != nil {
		return "", errors.New("não foi possível ler o arquivo do armazenamento")
	}

	return uc.provider.GenerateWithFile(ctx, providerName, apiKey, model, prompt, interfaces.AIFile{
		Data:     data,
		MimeType: file.MimeType,
		Name:     file.OriginalName,
	})
}
