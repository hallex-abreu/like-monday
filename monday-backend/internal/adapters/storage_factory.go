package adapters

import (
	"friday/internal/interfaces"
)

// StorageSettings reúne tudo que o factory precisa para decidir o backend.
type StorageSettings struct {
	MinIO MinIOConfig

	UploadDir     string
	PublicBaseURL string
}

// NewFileStorage escolhe o backend automaticamente: se todas as credenciais do
// MinIO estiverem presentes, usa MinIO; caso contrário cai para o disco local.
// Em caso de falha ao inicializar o MinIO (ex.: credenciais inválidas), também
// usa o local. Retorna a instância e o nome do backend escolhido (para log).
func NewFileStorage(s StorageSettings, logger interfaces.LoggerInterface) interfaces.FileStorage {
	if minioConfigured(s.MinIO) {
		storage, err := NewMinIOStorageAdapter(s.MinIO)
		if err == nil {
			logger.Info("file storage initialized", map[string]interface{}{
				"backend": "minio",
				"bucket":  s.MinIO.Bucket,
			})
			return storage
		}
		logger.Error("MinIO storage init failed, falling back to local disk", map[string]interface{}{
			"error": err.Error(),
		})
	}

	logger.Info("file storage initialized", map[string]interface{}{
		"backend":    "local",
		"upload_dir": s.UploadDir,
	})
	return NewLocalStorageAdapter(s.UploadDir, s.PublicBaseURL)
}

func minioConfigured(c MinIOConfig) bool {
	return c.Endpoint != "" && c.AccessKey != "" && c.SecretKey != "" && c.Bucket != "" && c.PublicURL != ""
}
