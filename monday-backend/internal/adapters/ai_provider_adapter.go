package adapters

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"friday/internal/entities"
	"friday/internal/interfaces"
)

// aiProviderAdapter implementa AIProviderInterface chamando a HTTP API de cada
// provedor de LLM. Cada provedor tem endpoint, autenticação e formato próprios.
type aiProviderAdapter struct {
	client *http.Client
}

func NewAIProviderAdapter() interfaces.AIProviderInterface {
	return &aiProviderAdapter{
		client: &http.Client{Timeout: 60 * time.Second},
	}
}

// Modelos padrão quando o usuário não define um na tela de config.
const (
	defaultOpenAIModel    = "gpt-4o-mini"
	defaultAnthropicModel = "claude-3-5-sonnet-latest"
	defaultGeminiModel    = "gemini-1.5-flash"
)

func (a *aiProviderAdapter) Generate(ctx context.Context, provider, apiKey, model, prompt string) (string, error) {
	if strings.TrimSpace(apiKey) == "" {
		return "", fmt.Errorf("API key não configurada")
	}
	switch provider {
	case entities.LLMProviderOpenAI:
		return a.generateOpenAI(ctx, apiKey, model, prompt)
	case entities.LLMProviderAnthropic:
		return a.generateAnthropic(ctx, apiKey, model, prompt)
	case entities.LLMProviderGemini:
		return a.generateGemini(ctx, apiKey, model, prompt)
	default:
		return "", fmt.Errorf("provedor de IA desconhecido: %q", provider)
	}
}

// doJSON executa uma request JSON e devolve o corpo bruto da resposta.
func (a *aiProviderAdapter) doJSON(ctx context.Context, method, url string, headers map[string]string, body any) ([]byte, int, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, 0, err
	}
	req, err := http.NewRequestWithContext(ctx, method, url, bytes.NewReader(raw))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	res, err := a.client.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer res.Body.Close()
	respBody, err := io.ReadAll(res.Body)
	if err != nil {
		return nil, res.StatusCode, err
	}
	return respBody, res.StatusCode, nil
}

// providerError extrai a mensagem técnica do corpo de erro do provedor e a
// embrulha em *interfaces.ProviderError (que carrega o status HTTP). A tradução
// para linguagem amigável ao usuário acontece na camada de handler.
func providerError(status int, body []byte) error {
	var parsed struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	detail := ""
	if json.Unmarshal(body, &parsed) == nil && parsed.Error.Message != "" {
		detail = parsed.Error.Message
	} else {
		detail = string(body)
	}
	if len(detail) > 400 {
		detail = detail[:400]
	}
	return &interfaces.ProviderError{Status: status, Detail: detail}
}

// ----- OpenAI (ChatGPT) -----

func (a *aiProviderAdapter) generateOpenAI(ctx context.Context, apiKey, model, prompt string) (string, error) {
	if model == "" {
		model = defaultOpenAIModel
	}
	body := map[string]any{
		"model": model,
		"messages": []map[string]string{
			{"role": "user", "content": prompt},
		},
	}
	headers := map[string]string{"Authorization": "Bearer " + apiKey}
	respBody, status, err := a.doJSON(ctx, http.MethodPost, "https://api.openai.com/v1/chat/completions", headers, body)
	if err != nil {
		return "", err
	}
	if status != http.StatusOK {
		return "", providerError(status, respBody)
	}
	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(respBody, &parsed); err != nil {
		return "", err
	}
	if len(parsed.Choices) == 0 {
		return "", fmt.Errorf("resposta vazia do provedor")
	}
	return strings.TrimSpace(parsed.Choices[0].Message.Content), nil
}

// ----- Anthropic (Claude) -----

func (a *aiProviderAdapter) generateAnthropic(ctx context.Context, apiKey, model, prompt string) (string, error) {
	if model == "" {
		model = defaultAnthropicModel
	}
	body := map[string]any{
		"model":      model,
		"max_tokens": 1024,
		"messages": []map[string]string{
			{"role": "user", "content": prompt},
		},
	}
	headers := map[string]string{
		"x-api-key":         apiKey,
		"anthropic-version": "2023-06-01",
	}
	respBody, status, err := a.doJSON(ctx, http.MethodPost, "https://api.anthropic.com/v1/messages", headers, body)
	if err != nil {
		return "", err
	}
	if status != http.StatusOK {
		return "", providerError(status, respBody)
	}
	var parsed struct {
		Content []struct {
			Text string `json:"text"`
		} `json:"content"`
	}
	if err := json.Unmarshal(respBody, &parsed); err != nil {
		return "", err
	}
	if len(parsed.Content) == 0 {
		return "", fmt.Errorf("resposta vazia do provedor")
	}
	return strings.TrimSpace(parsed.Content[0].Text), nil
}

// ----- Google Gemini -----

func (a *aiProviderAdapter) generateGemini(ctx context.Context, apiKey, model, prompt string) (string, error) {
	if model == "" {
		model = defaultGeminiModel
	}
	body := map[string]any{
		"contents": []map[string]any{
			{"parts": []map[string]string{{"text": prompt}}},
		},
	}
	url := fmt.Sprintf("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s", model, apiKey)
	respBody, status, err := a.doJSON(ctx, http.MethodPost, url, nil, body)
	if err != nil {
		return "", err
	}
	if status != http.StatusOK {
		return "", providerError(status, respBody)
	}
	var parsed struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}
	if err := json.Unmarshal(respBody, &parsed); err != nil {
		return "", err
	}
	if len(parsed.Candidates) == 0 || len(parsed.Candidates[0].Content.Parts) == 0 {
		return "", fmt.Errorf("resposta vazia do provedor")
	}
	return strings.TrimSpace(parsed.Candidates[0].Content.Parts[0].Text), nil
}

// ===== Envio de arquivo (imagem/PDF) =====

func isImageMime(m string) bool { return strings.HasPrefix(m, "image/") }
func isPDFMime(m string) bool {
	return m == "application/pdf" || strings.HasSuffix(m, "/pdf")
}

func (a *aiProviderAdapter) GenerateWithFile(ctx context.Context, provider, apiKey, model, prompt string, file interfaces.AIFile) (string, error) {
	if strings.TrimSpace(apiKey) == "" {
		return "", fmt.Errorf("API key não configurada")
	}
	if len(file.Data) == 0 {
		return "", fmt.Errorf("arquivo vazio ou não encontrado")
	}
	switch provider {
	case entities.LLMProviderAnthropic:
		return a.generateFileAnthropic(ctx, apiKey, model, prompt, file)
	case entities.LLMProviderGemini:
		return a.generateFileGemini(ctx, apiKey, model, prompt, file)
	case entities.LLMProviderOpenAI:
		return a.generateFileOpenAI(ctx, apiKey, model, prompt, file)
	default:
		return "", fmt.Errorf("provedor de IA desconhecido: %q", provider)
	}
}

func (a *aiProviderAdapter) generateFileAnthropic(ctx context.Context, apiKey, model, prompt string, file interfaces.AIFile) (string, error) {
	if model == "" {
		model = defaultAnthropicModel
	}
	b64 := base64.StdEncoding.EncodeToString(file.Data)
	var block map[string]any
	switch {
	case isImageMime(file.MimeType):
		block = map[string]any{"type": "image", "source": map[string]any{"type": "base64", "media_type": file.MimeType, "data": b64}}
	case isPDFMime(file.MimeType):
		block = map[string]any{"type": "document", "source": map[string]any{"type": "base64", "media_type": "application/pdf", "data": b64}}
	default:
		return "", fmt.Errorf("tipo de arquivo não suportado pela IA: %s (use imagem ou PDF)", file.MimeType)
	}
	body := map[string]any{
		"model":      model,
		"max_tokens": 1024,
		"messages": []map[string]any{
			{"role": "user", "content": []any{block, map[string]any{"type": "text", "text": prompt}}},
		},
	}
	headers := map[string]string{"x-api-key": apiKey, "anthropic-version": "2023-06-01"}
	respBody, status, err := a.doJSON(ctx, http.MethodPost, "https://api.anthropic.com/v1/messages", headers, body)
	if err != nil {
		return "", err
	}
	if status != http.StatusOK {
		return "", providerError(status, respBody)
	}
	var parsed struct {
		Content []struct {
			Text string `json:"text"`
		} `json:"content"`
	}
	if err := json.Unmarshal(respBody, &parsed); err != nil {
		return "", err
	}
	if len(parsed.Content) == 0 {
		return "", fmt.Errorf("resposta vazia do provedor")
	}
	return strings.TrimSpace(parsed.Content[0].Text), nil
}

func (a *aiProviderAdapter) generateFileGemini(ctx context.Context, apiKey, model, prompt string, file interfaces.AIFile) (string, error) {
	if model == "" {
		model = defaultGeminiModel
	}
	if !isImageMime(file.MimeType) && !isPDFMime(file.MimeType) {
		return "", fmt.Errorf("tipo de arquivo não suportado pela IA: %s (use imagem ou PDF)", file.MimeType)
	}
	b64 := base64.StdEncoding.EncodeToString(file.Data)
	body := map[string]any{
		"contents": []map[string]any{
			{"parts": []any{
				map[string]any{"inline_data": map[string]any{"mime_type": file.MimeType, "data": b64}},
				map[string]any{"text": prompt},
			}},
		},
	}
	url := fmt.Sprintf("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s", model, apiKey)
	respBody, status, err := a.doJSON(ctx, http.MethodPost, url, nil, body)
	if err != nil {
		return "", err
	}
	if status != http.StatusOK {
		return "", providerError(status, respBody)
	}
	var parsed struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}
	if err := json.Unmarshal(respBody, &parsed); err != nil {
		return "", err
	}
	if len(parsed.Candidates) == 0 || len(parsed.Candidates[0].Content.Parts) == 0 {
		return "", fmt.Errorf("resposta vazia do provedor")
	}
	return strings.TrimSpace(parsed.Candidates[0].Content.Parts[0].Text), nil
}

func (a *aiProviderAdapter) generateFileOpenAI(ctx context.Context, apiKey, model, prompt string, file interfaces.AIFile) (string, error) {
	if model == "" {
		model = defaultOpenAIModel
	}
	if !isImageMime(file.MimeType) {
		return "", fmt.Errorf("o ChatGPT (OpenAI) por aqui só lê imagens; para PDF, use Claude ou Gemini")
	}
	b64 := base64.StdEncoding.EncodeToString(file.Data)
	dataURL := fmt.Sprintf("data:%s;base64,%s", file.MimeType, b64)
	body := map[string]any{
		"model": model,
		"messages": []map[string]any{
			{"role": "user", "content": []any{
				map[string]any{"type": "text", "text": prompt},
				map[string]any{"type": "image_url", "image_url": map[string]any{"url": dataURL}},
			}},
		},
	}
	headers := map[string]string{"Authorization": "Bearer " + apiKey}
	respBody, status, err := a.doJSON(ctx, http.MethodPost, "https://api.openai.com/v1/chat/completions", headers, body)
	if err != nil {
		return "", err
	}
	if status != http.StatusOK {
		return "", providerError(status, respBody)
	}
	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(respBody, &parsed); err != nil {
		return "", err
	}
	if len(parsed.Choices) == 0 {
		return "", fmt.Errorf("resposta vazia do provedor")
	}
	return strings.TrimSpace(parsed.Choices[0].Message.Content), nil
}
