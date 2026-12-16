package usecases

import (
	"context"
	"errors"
	"strings"

	"friday/internal/entities"
	"friday/internal/interfaces"
	"friday/internal/utils"
)

// Erros de domínio da configuração de IA. Mapeados para HTTP no handler.
var (
	ErrAIUnauthorized = errors.New("sessão inválida")
	ErrAIForbidden    = errors.New("apenas o dono pode configurar a IA")
	ErrAIKeyRequired  = errors.New("informe a API key do provedor")
)

// AISettingsUseCase orquestra a leitura/gravação da configuração de IA da conta.
// A conta é resolvida a partir do usuário autenticado (actorID), como no resto
// do sistema — o accountID não vem no JWT.
type AISettingsUseCase struct {
	repo     interfaces.AISettingsRepositoryInterface
	userRepo interfaces.UserRepositoryInterface
}

func NewAISettingsUseCase(
	repo interfaces.AISettingsRepositoryInterface,
	userRepo interfaces.UserRepositoryInterface,
) *AISettingsUseCase {
	return &AISettingsUseCase{repo: repo, userRepo: userRepo}
}

// resolveOwner carrega o ator e exige que seja o dono da conta.
func (uc *AISettingsUseCase) resolveOwner(ctx context.Context, actorID int) (*entities.User, error) {
	actor, err := uc.userRepo.GetByID(ctx, actorID)
	if err != nil || actor == nil {
		return nil, ErrAIUnauthorized
	}
	if actor.Role != entities.RoleOwner {
		return nil, ErrAIForbidden
	}
	return actor, nil
}

// Get devolve a config de IA da conta. Restrito ao dono — apenas ele vê e edita
// a tela de IA. Os demais membros usam a key da conta indiretamente, quando
// rodam as ferramentas de IA (resolução server-side via ResolveActiveKey), sem
// nunca acessar esta rota nem ver a chave.
func (uc *AISettingsUseCase) Get(ctx context.Context, actorID int) (*entities.AISettingsResponse, error) {
	actor, err := uc.resolveOwner(ctx, actorID)
	if err != nil {
		return nil, err
	}
	settings, err := uc.repo.GetByAccount(ctx, actor.AccountID)
	if err != nil {
		return nil, err
	}
	if settings == nil {
		// Sem config ainda: default vazio (provedor OpenAI só como sugestão inicial).
		return (&entities.AISettings{Provider: entities.LLMProviderOpenAI}).ToResponse(""), nil
	}
	plainKey, err := utils.Decrypt(settings.APIKeyCipher)
	if err != nil {
		// Key ilegível (ex.: ENCRYPTION_KEY mudou): trata como não configurada.
		plainKey = ""
	}
	return settings.ToResponse(plainKey), nil
}

// Save grava provedor + API key (cifrada). Apenas o dono. Se APIKey vier vazia
// num update mantém a chave atual — mas nunca permite trocar de provedor sem key.
func (uc *AISettingsUseCase) Save(ctx context.Context, actorID int, req *entities.SaveAISettingsRequest) (*entities.AISettingsResponse, error) {
	actor, err := uc.resolveOwner(ctx, actorID)
	if err != nil {
		return nil, err
	}

	existing, err := uc.repo.GetByAccount(ctx, actor.AccountID)
	if err != nil {
		return nil, err
	}

	newKey := strings.TrimSpace(req.APIKey)
	var cipherKey string

	switch {
	case newKey != "":
		// Nova key informada: cifra.
		cipherKey, err = utils.Encrypt(newKey)
		if err != nil {
			return nil, err
		}
	case existing != nil && existing.Provider == req.Provider && existing.APIKeyCipher != "":
		// Mesmo provedor, sem key nova: mantém a atual (permite editar só o modelo).
		cipherKey = existing.APIKeyCipher
	default:
		// Primeira configuração, ou troca de provedor: key é obrigatória.
		return nil, ErrAIKeyRequired
	}

	toSave := &entities.AISettings{
		AccountID:    actor.AccountID,
		Provider:     req.Provider,
		APIKeyCipher: cipherKey,
		Model:        strings.TrimSpace(req.Model),
	}
	saved, err := uc.repo.Upsert(ctx, toSave)
	if err != nil {
		return nil, err
	}

	plainKey, err := utils.Decrypt(saved.APIKeyCipher)
	if err != nil {
		plainKey = ""
	}
	return saved.ToResponse(plainKey), nil
}

// ResolveActiveKey devolve o provedor ativo, a API key em texto puro e o modelo
// da conta. Uso interno pelas features de IA (não exposto por HTTP). Retorna
// valores vazios se a conta ainda não configurou a IA.
func (uc *AISettingsUseCase) ResolveActiveKey(ctx context.Context, accountID int) (provider, apiKey, model string, err error) {
	settings, err := uc.repo.GetByAccount(ctx, accountID)
	if err != nil {
		return "", "", "", err
	}
	if settings == nil {
		return "", "", "", nil
	}
	plainKey, decErr := utils.Decrypt(settings.APIKeyCipher)
	if decErr != nil {
		return settings.Provider, "", settings.Model, nil
	}
	return settings.Provider, plainKey, settings.Model, nil
}
