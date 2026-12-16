package handlers

import (
	"fmt"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// rateLimiter é um token bucket em memória por chave (IP ou usuário).
// Suficiente para uma única instância da API; se um dia houver múltiplas
// réplicas, trocar por um backend compartilhado (Redis) atrás desta mesma API.
type rateLimiter struct {
	mu      sync.Mutex
	buckets map[string]*tokenBucket
	rate    float64 // tokens repostos por segundo
	burst   float64 // capacidade máxima do balde
}

type tokenBucket struct {
	tokens   float64
	lastSeen time.Time
}

func newRateLimiter(perMinute, burst int) *rateLimiter {
	rl := &rateLimiter{
		buckets: make(map[string]*tokenBucket),
		rate:    float64(perMinute) / 60.0,
		burst:   float64(burst),
	}
	go rl.cleanupLoop()
	return rl
}

// cleanupLoop remove baldes ociosos para o mapa não crescer indefinidamente.
func (rl *rateLimiter) cleanupLoop() {
	ticker := time.NewTicker(5 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		cutoff := time.Now().Add(-15 * time.Minute)
		rl.mu.Lock()
		for k, b := range rl.buckets {
			if b.lastSeen.Before(cutoff) {
				delete(rl.buckets, k)
			}
		}
		rl.mu.Unlock()
	}
}

func (rl *rateLimiter) allow(key string) bool {
	now := time.Now()
	rl.mu.Lock()
	defer rl.mu.Unlock()
	b, ok := rl.buckets[key]
	if !ok {
		rl.buckets[key] = &tokenBucket{tokens: rl.burst - 1, lastSeen: now}
		return true
	}
	b.tokens += now.Sub(b.lastSeen).Seconds() * rl.rate
	if b.tokens > rl.burst {
		b.tokens = rl.burst
	}
	b.lastSeen = now
	if b.tokens < 1 {
		return false
	}
	b.tokens--
	return true
}

func rateLimitedResponse(c *gin.Context) {
	c.AbortWithStatusJSON(http.StatusTooManyRequests, ErrorResponse{
		Error:   "rate_limited",
		Message: "Muitas tentativas. Aguarde um instante e tente novamente.",
	})
}

// RateLimitByIP limita requisições por IP de origem. Use em rotas públicas
// (login, recuperação de senha, formulários públicos).
func RateLimitByIP(perMinute, burst int) gin.HandlerFunc {
	rl := newRateLimiter(perMinute, burst)
	return func(c *gin.Context) {
		if !rl.allow(c.ClientIP()) {
			rateLimitedResponse(c)
			return
		}
		c.Next()
	}
}

// RateLimitByUser limita por usuário autenticado, com fallback para o IP
// quando não há sessão. Deve rodar DEPOIS do AuthMiddleware.
func RateLimitByUser(perMinute, burst int) gin.HandlerFunc {
	rl := newRateLimiter(perMinute, burst)
	return func(c *gin.Context) {
		key := c.ClientIP()
		if id := currentUserID(c); id != 0 {
			key = fmt.Sprintf("u:%d", id)
		}
		if !rl.allow(key) {
			rateLimitedResponse(c)
			return
		}
		c.Next()
	}
}
