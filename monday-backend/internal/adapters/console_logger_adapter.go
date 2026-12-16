package adapters

import (
	"encoding/json"
	"log"

	"friday/internal/interfaces"
)

type consoleLoggerAdapter struct{}

func NewConsoleLoggerAdapter() interfaces.LoggerInterface {
	return &consoleLoggerAdapter{}
}

func (l *consoleLoggerAdapter) Error(msg string, fields map[string]interface{}) {
	l.print("ERROR", msg, fields)
}

func (l *consoleLoggerAdapter) Info(msg string, fields map[string]interface{}) {
	l.print("INFO", msg, fields)
}

func (l *consoleLoggerAdapter) print(level, msg string, fields map[string]interface{}) {
	if len(fields) == 0 {
		log.Printf("[%s] %s", level, msg)
		return
	}
	b, _ := json.Marshal(fields)
	log.Printf("[%s] %s %s", level, msg, string(b))
}
