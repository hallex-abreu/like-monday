package utils

import "os"

// GetEnv retorna a variável de ambiente ou um valor padrão.
func GetEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
