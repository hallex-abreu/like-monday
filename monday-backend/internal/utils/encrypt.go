package utils

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"io"
)

// Criptografia simétrica (AES-256-GCM) para segredos que precisam ser
// recuperados em texto puro — como as API keys de LLM que o app usa para
// chamar o provedor. Diferente de bcrypt (senhas), aqui a operação é reversível.
//
// A chave de 32 bytes vem de ENCRYPTION_KEY (64 caracteres hex). Se não estiver
// definida, derivamos uma chave estável a partir do JWT_SECRET (que já é
// obrigatório e >= 32 chars), via SHA-256 — assim o app funciona sem exigir
// nova variável de ambiente, e a criptografia permanece consistente entre boots.
//
// ATENÇÃO: trocar ENCRYPTION_KEY/JWT_SECRET torna ilegíveis os segredos já
// cifrados — o usuário só precisa reinserir a API key.

var errNoCipherText = errors.New("texto cifrado inválido")

// encryptionKey resolve a chave AES de 32 bytes usada por Encrypt/Decrypt.
func encryptionKey() []byte {
	if raw := GetEnv("ENCRYPTION_KEY", ""); raw != "" {
		if b, err := hex.DecodeString(raw); err == nil && len(b) == 32 {
			return b
		}
		// ENCRYPTION_KEY definida mas malformada: cai no fallback derivado.
	}
	sum := sha256.Sum256([]byte(GetEnv("JWT_SECRET", "")))
	return sum[:]
}

// Encrypt cifra um texto puro e devolve base64(nonce || ciphertext).
// String vazia entra e sai vazia (representa "sem segredo").
func Encrypt(plaintext string) (string, error) {
	if plaintext == "" {
		return "", nil
	}
	block, err := aes.NewCipher(encryptionKey())
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, []byte(plaintext), nil)
	return base64.StdEncoding.EncodeToString(sealed), nil
}

// Decrypt reverte o Encrypt. String vazia entra e sai vazia.
func Decrypt(encoded string) (string, error) {
	if encoded == "" {
		return "", nil
	}
	raw, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(encryptionKey())
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(raw) < gcm.NonceSize() {
		return "", errNoCipherText
	}
	nonce, ciphertext := raw[:gcm.NonceSize()], raw[gcm.NonceSize():]
	plaintext, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", err
	}
	return string(plaintext), nil
}
