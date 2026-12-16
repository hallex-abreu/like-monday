package interfaces

import "context"

// FileStorage abstrai o backend de armazenamento de arquivos. Há duas
// implementações: MinIO (S3-compatível) e disco local (fallback quando as
// credenciais do MinIO não estão configuradas).
//
// key é a chave completa do objeto no formato "<prefixo>/<uuid><ext>"
// (prefixos: "photos/", "items/", "files/"). Save retorna a URL pública final.
type FileStorage interface {
	Save(ctx context.Context, key string, data []byte, contentType string) (url string, err error)
	// Read devolve os bytes do objeto (usado para enviar arquivos à IA).
	Read(ctx context.Context, key string) ([]byte, error)
	Delete(ctx context.Context, key string) error
	// Backend identifica a implementação ativa ("minio" ou "local"), usado em logs.
	Backend() string
}
