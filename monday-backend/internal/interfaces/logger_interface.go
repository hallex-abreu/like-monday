package interfaces

// LoggerInterface abstrai o logger usado pelos handlers/usecases.
type LoggerInterface interface {
	Error(msg string, fields map[string]interface{})
	Info(msg string, fields map[string]interface{})
}
