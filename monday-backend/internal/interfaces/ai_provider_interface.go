package interfaces

import (
	"context"
	"fmt"
)

// ProviderError representa uma resposta de erro do provedor de LLM, carregando o
// status HTTP para que a camada de apresentação traduza em uma mensagem amigável.
type ProviderError struct {
	Status int    // código HTTP devolvido pelo provedor (401, 429, 404…)
	Detail string // mensagem técnica original (para logs/depuração)
}

func (e *ProviderError) Error() string {
	return fmt.Sprintf("provedor respondeu %d: %s", e.Status, e.Detail)
}

// AIFile é um arquivo (imagem ou PDF) enviado à IA junto do prompt.
type AIFile struct {
	Data     []byte
	MimeType string
	Name     string
}

// AIProviderInterface abstrai a chamada ao provedor de LLM (OpenAI/Gemini/Anthropic).
// Recebe a API key já em texto puro (decifrada) e devolve o texto gerado.
type AIProviderInterface interface {
	Generate(ctx context.Context, provider, apiKey, model, prompt string) (string, error)
	// GenerateWithFile envia um arquivo (imagem/PDF) + prompt e devolve o texto.
	GenerateWithFile(ctx context.Context, provider, apiKey, model, prompt string, file AIFile) (string, error)
}
