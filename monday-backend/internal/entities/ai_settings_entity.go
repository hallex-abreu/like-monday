package entities

import "time"

// Provedores de LLM suportados pela configuração de IA da conta.
const (
	LLMProviderOpenAI    = "openai"    // ChatGPT / OpenAI
	LLMProviderGemini    = "gemini"    // Google Gemini
	LLMProviderAnthropic = "anthropic" // Claude / Anthropic
)

// AISettings guarda a configuração de IA de UMA conta (1 linha por conta).
// A API key é armazenada cifrada (AES-GCM) em APIKeyCipher — nunca em texto puro
// e nunca devolvida ao frontend.
type AISettings struct {
	ID           int       `json:"id" gorm:"primaryKey"`
	AccountID    int       `json:"account_id" gorm:"uniqueIndex;not null"`
	Provider     string    `json:"provider" gorm:"size:32;not null;default:openai"`
	APIKeyCipher string    `json:"-" gorm:"type:text"`
	Model        string    `json:"model" gorm:"size:128"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

func (AISettings) TableName() string { return "ai_settings" }

// SaveAISettingsRequest é o payload da tela de configuração.
// APIKey vazia num update mantém a chave já salva (útil para trocar só o modelo).
type SaveAISettingsRequest struct {
	Provider string `json:"provider" validate:"required,oneof=openai gemini anthropic"`
	APIKey   string `json:"api_key" validate:"max=500"`
	Model    string `json:"model" validate:"max=128"`
}

// AISettingsResponse é o que volta para o frontend. NUNCA inclui a API key em
// texto puro — só um preview mascarado dos últimos caracteres.
type AISettingsResponse struct {
	Provider   string `json:"provider"`
	Configured bool   `json:"configured"`
	KeyPreview string `json:"key_preview"`
	Model      string `json:"model"`
}

// maskKey devolve um preview seguro da API key (só os 4 últimos caracteres).
func maskKey(key string) string {
	if key == "" {
		return ""
	}
	if len(key) <= 4 {
		return "••••"
	}
	return "••••" + key[len(key)-4:]
}

// ToResponse monta o DTO seguro. Recebe a key já decifrada só para gerar o
// preview mascarado; ela não é serializada.
func (s *AISettings) ToResponse(plainKey string) *AISettingsResponse {
	return &AISettingsResponse{
		Provider:   s.Provider,
		Configured: plainKey != "",
		KeyPreview: maskKey(plainKey),
		Model:      s.Model,
	}
}
