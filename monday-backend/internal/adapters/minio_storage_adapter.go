package adapters

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	"friday/internal/interfaces"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

// MinIOConfig agrupa as credenciais e o destino do MinIO (S3-compatível).
type MinIOConfig struct {
	Endpoint  string // ex.: http://localhost:9000
	AccessKey string
	SecretKey string
	Bucket    string
	Region    string // padrão "us-east-1" se vazio
	PublicURL string // base pública dos arquivos, ex.: http://localhost:9000/friday
}

type minioStorageAdapter struct {
	client  *s3.Client
	bucket  string
	baseURL string
}

// NewMinIOStorageAdapter cria o adapter de MinIO (S3-compatível). Diferente do
// R2/AWS, o MinIO exige endpoint explícito e path-style addressing
// (http://host:9000/<bucket>/<key> em vez de virtual-hosted).
func NewMinIOStorageAdapter(cfg MinIOConfig) (interfaces.FileStorage, error) {
	if cfg.Endpoint == "" {
		return nil, errors.New("MinIO endpoint is required (MINIO_ENDPOINT)")
	}
	if cfg.AccessKey == "" || cfg.SecretKey == "" {
		return nil, errors.New("MinIO credentials are required (MINIO_ACCESS_KEY and MINIO_SECRET_KEY)")
	}
	if cfg.Bucket == "" {
		return nil, errors.New("MinIO bucket is required (MINIO_BUCKET)")
	}
	if cfg.PublicURL == "" {
		return nil, errors.New("MinIO public url is required (MINIO_PUBLIC_URL)")
	}

	region := cfg.Region
	if region == "" {
		region = "us-east-1"
	}

	awsCfg, err := awsconfig.LoadDefaultConfig(context.Background(),
		awsconfig.WithRegion(region),
		awsconfig.WithCredentialsProvider(credentials.NewStaticCredentialsProvider(
			cfg.AccessKey, cfg.SecretKey, "",
		)),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to load MinIO config: %w", err)
	}

	client := s3.NewFromConfig(awsCfg, func(o *s3.Options) {
		o.BaseEndpoint = aws.String(strings.TrimRight(cfg.Endpoint, "/"))
		o.Region = region
		o.UsePathStyle = true
	})

	return &minioStorageAdapter{
		client:  client,
		bucket:  cfg.Bucket,
		baseURL: strings.TrimRight(cfg.PublicURL, "/"),
	}, nil
}

func (a *minioStorageAdapter) Backend() string { return "minio" }

func (a *minioStorageAdapter) Save(ctx context.Context, key string, data []byte, contentType string) (string, error) {
	uploadCtx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	_, err := a.client.PutObject(uploadCtx, &s3.PutObjectInput{
		Bucket:       aws.String(a.bucket),
		Key:          aws.String(key),
		Body:         bytes.NewReader(data),
		ContentType:  aws.String(contentType),
		CacheControl: aws.String("public, max-age=31536000"),
	})
	if err != nil {
		return "", fmt.Errorf("failed to upload to MinIO: %w", err)
	}
	return fmt.Sprintf("%s/%s", a.baseURL, key), nil
}

func (a *minioStorageAdapter) Read(ctx context.Context, key string) ([]byte, error) {
	readCtx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	out, err := a.client.GetObject(readCtx, &s3.GetObjectInput{
		Bucket: aws.String(a.bucket),
		Key:    aws.String(key),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to read from MinIO: %w", err)
	}
	defer out.Body.Close()
	data, err := io.ReadAll(out.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read MinIO object body: %w", err)
	}
	return data, nil
}

func (a *minioStorageAdapter) Delete(ctx context.Context, key string) error {
	deleteCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()

	_, err := a.client.DeleteObject(deleteCtx, &s3.DeleteObjectInput{
		Bucket: aws.String(a.bucket),
		Key:    aws.String(key),
	})
	if err != nil {
		return fmt.Errorf("failed to delete from MinIO: %w", err)
	}
	return nil
}
