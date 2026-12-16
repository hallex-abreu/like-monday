package adapters

import (
	"friday/internal/interfaces"
)

// NewEmailAdapter escolhe o backend de e-mail automaticamente: se as credenciais
// SMTP estiverem presentes, envia de verdade via SMTP; caso contrário, cai para o
// console adapter (imprime no log, útil em dev). Retorna a instância escolhida.
func NewEmailAdapter(cfg SMTPConfig, logger interfaces.LoggerInterface) interfaces.EmailAdapterInterface {
	if smtpConfigured(cfg) {
		logger.Info("email adapter initialized", map[string]interface{}{
			"backend": "smtp",
			"host":    cfg.Host,
		})
		return NewSMTPEmailAdapter(cfg)
	}

	logger.Info("email adapter initialized", map[string]interface{}{
		"backend": "console",
	})
	return NewConsoleEmailAdapter()
}

func smtpConfigured(c SMTPConfig) bool {
	return c.Host != "" && c.Port != "" && c.Username != "" && c.Password != "" && c.From != ""
}
