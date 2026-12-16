package handlers

import (
	"net/http"
	"strings"

	"friday/internal/utils"

	"github.com/gin-gonic/gin"
)

// AuthMiddleware valida o header Authorization: Bearer <token>
// e injeta o userID no contexto Gin.
func AuthMiddleware(jwtSecret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		auth := c.GetHeader("Authorization")
		if auth == "" || !strings.HasPrefix(strings.ToLower(auth), "bearer ") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, ErrorResponse{
				Error:   "unauthorized",
				Message: "missing or invalid Authorization header",
			})
			return
		}
		token := strings.TrimSpace(auth[len("Bearer "):])
		claims, err := utils.ParseAndVerifyJWTHS256(token, jwtSecret)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, ErrorResponse{
				Error:   "unauthorized",
				Message: err.Error(),
			})
			return
		}
		c.Set("userID", claims.Sub)
		c.Next()
	}
}

// OptionalAuthMiddleware injeta o userID quando há um Bearer token válido,
// mas NÃO aborta a requisição quando o token está ausente ou inválido.
// Usado em rotas públicas que mudam de comportamento se o visitante está logado
// (ex.: formulário com "Exigir login na monday.com").
func OptionalAuthMiddleware(jwtSecret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		auth := c.GetHeader("Authorization")
		if strings.HasPrefix(strings.ToLower(auth), "bearer ") {
			token := strings.TrimSpace(auth[len("Bearer "):])
			if claims, err := utils.ParseAndVerifyJWTHS256(token, jwtSecret); err == nil {
				c.Set("userID", claims.Sub)
			}
		}
		c.Next()
	}
}

// currentUserID extrai o userID injetado pelo AuthMiddleware.
func currentUserID(c *gin.Context) int {
	v, _ := c.Get("userID")
	id, _ := v.(int)
	return id
}
