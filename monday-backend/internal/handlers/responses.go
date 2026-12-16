package handlers

// SuccessResponse é o envelope padrão de respostas de sucesso.
type SuccessResponse struct {
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

// ErrorResponse é o envelope padrão de respostas de erro.
type ErrorResponse struct {
	Error   string `json:"error"`
	Message string `json:"message"`
}
