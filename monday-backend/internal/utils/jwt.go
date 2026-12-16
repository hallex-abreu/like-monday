package utils

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

// SignJWTHS256 monta um JWT HS256 mínimo com as claims informadas.
func SignJWTHS256(secret string, sub int, email, name string, ttl time.Duration) (string, error) {
	header := base64URLEncode([]byte(`{"alg":"HS256","typ":"JWT"}`))
	exp := time.Now().Add(ttl).Unix()
	payloadStr := fmt.Sprintf(`{"sub":%d,"email":"%s","name":"%s","exp":%d}`, sub, email, escapeJSON(name), exp)
	payload := base64URLEncode([]byte(payloadStr))
	signingInput := header + "." + payload
	sig := hmacSHA256(signingInput, secret)
	return signingInput + "." + sig, nil
}

// Claims representa o conjunto mínimo de claims assinadas nos nossos JWTs.
type Claims struct {
	Sub   int    `json:"sub"`
	Email string `json:"email"`
	Name  string `json:"name"`
	Exp   int64  `json:"exp"`
}

// ParseAndVerifyJWTHS256 verifica um JWT compacto assinado com HS256
// e retorna suas claims se válido.
func ParseAndVerifyJWTHS256(token string, secret string) (*Claims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, errors.New("invalid_token_format")
	}

	headerB, err := base64URLDecode(parts[0])
	if err != nil {
		return nil, errors.New("invalid_token_header")
	}
	if !strings.Contains(string(headerB), "\"alg\":\"HS256\"") {
		return nil, errors.New("unsupported_algorithm")
	}

	payloadB, err := base64URLDecode(parts[1])
	if err != nil {
		return nil, errors.New("invalid_token_payload")
	}

	signingInput := parts[0] + "." + parts[1]
	expectedSig := hmacSHA256(signingInput, secret)
	if !hmac.Equal([]byte(expectedSig), []byte(parts[2])) {
		return nil, errors.New("invalid_signature")
	}

	var claims Claims
	if err := json.Unmarshal(payloadB, &claims); err != nil {
		return nil, errors.New("invalid_claims")
	}
	if time.Now().Unix() > claims.Exp {
		return nil, errors.New("token_expired")
	}
	return &claims, nil
}

func base64URLEncode(b []byte) string {
	enc := make([]byte, base64.URLEncoding.EncodedLen(len(b)))
	base64.URLEncoding.Encode(enc, b)
	s := strings.TrimRight(strings.NewReplacer("+", "-", "/", "_").Replace(string(enc)), "=")
	return s
}

func base64URLDecode(s string) ([]byte, error) {
	s = strings.NewReplacer("-", "+", "_", "/").Replace(s)
	switch len(s) % 4 {
	case 2:
		s += "=="
	case 3:
		s += "="
	}
	return base64.URLEncoding.DecodeString(s)
}

func hmacSHA256(data string, secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(data))
	sum := mac.Sum(nil)
	return base64URLEncode(sum)
}

func escapeJSON(s string) string {
	r := strings.NewReplacer("\\", "\\\\", "\"", "\\\"", "\n", "\\n", "\r", "\\r", "\t", "\\t")
	return r.Replace(s)
}
