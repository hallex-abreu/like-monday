package utils

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strconv"
	"time"
)

// Assinador de URLs de download de arquivos. O bucket é privado; o acesso é
// feito por URLs assinadas (HMAC + expiração) servidas pela própria API —
// funciona em <img src> sem header Authorization.

var fileSignKey []byte

// InitFileSigner deriva a chave de assinatura a partir do segredo da aplicação.
// Deve ser chamado uma vez no boot.
func InitFileSigner(secret string) {
	sum := sha256.Sum256([]byte("filesign:" + secret))
	fileSignKey = sum[:]
}

func fileSigPayload(fileID int, exp int64) string {
	return fmt.Sprintf("file:%d:%d", fileID, exp)
}

// SignFileURL devolve o caminho assinado de download de um arquivo
// (relativo à origem, ex.: /api/v1/files/12/download?exp=...&sig=...).
// Retorna "" se o signer não foi inicializado.
func SignFileURL(fileID int, ttl time.Duration) string {
	if len(fileSignKey) == 0 {
		return ""
	}
	exp := time.Now().Add(ttl).Unix()
	mac := hmac.New(sha256.New, fileSignKey)
	mac.Write([]byte(fileSigPayload(fileID, exp)))
	sig := hex.EncodeToString(mac.Sum(nil))
	return fmt.Sprintf("/api/v1/files/%d/download?exp=%d&sig=%s", fileID, exp, sig)
}

// VerifyFileSig valida assinatura e expiração de uma URL de download.
func VerifyFileSig(fileID int, expStr, sig string) bool {
	if len(fileSignKey) == 0 || expStr == "" || sig == "" {
		return false
	}
	exp, err := strconv.ParseInt(expStr, 10, 64)
	if err != nil || time.Now().Unix() > exp {
		return false
	}
	mac := hmac.New(sha256.New, fileSignKey)
	mac.Write([]byte(fileSigPayload(fileID, exp)))
	want := hex.EncodeToString(mac.Sum(nil))
	return hmac.Equal([]byte(want), []byte(sig))
}
