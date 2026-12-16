package adapters

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"friday/internal/interfaces"
)

type localStorageAdapter struct {
	uploadDir     string
	publicBaseURL string
}

// NewLocalStorageAdapter cria o fallback em disco. Os arquivos são gravados em
// <uploadDir>/<key> e servidos via rota estática "/uploads". A URL retornada é
// <publicBaseURL>/uploads/<key>.
func NewLocalStorageAdapter(uploadDir, publicBaseURL string) interfaces.FileStorage {
	return &localStorageAdapter{
		uploadDir:     uploadDir,
		publicBaseURL: strings.TrimRight(publicBaseURL, "/"),
	}
}

func (a *localStorageAdapter) Backend() string { return "local" }

func (a *localStorageAdapter) Save(_ context.Context, key string, data []byte, _ string) (string, error) {
	// key tem o formato "<prefixo>/<arquivo>"; preserva os subdiretórios.
	fullPath := filepath.Join(a.uploadDir, filepath.FromSlash(key))
	if err := os.MkdirAll(filepath.Dir(fullPath), 0o755); err != nil {
		return "", fmt.Errorf("failed to create upload directory: %w", err)
	}
	if err := os.WriteFile(fullPath, data, 0o644); err != nil {
		return "", fmt.Errorf("failed to write file: %w", err)
	}
	return fmt.Sprintf("%s/uploads/%s", a.publicBaseURL, key), nil
}

func (a *localStorageAdapter) Read(_ context.Context, key string) ([]byte, error) {
	fullPath := filepath.Join(a.uploadDir, filepath.FromSlash(key))
	data, err := os.ReadFile(fullPath)
	if err != nil {
		return nil, fmt.Errorf("failed to read file: %w", err)
	}
	return data, nil
}

func (a *localStorageAdapter) Delete(_ context.Context, key string) error {
	fullPath := filepath.Join(a.uploadDir, filepath.FromSlash(key))
	if err := os.Remove(fullPath); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("failed to delete file: %w", err)
	}
	return nil
}
