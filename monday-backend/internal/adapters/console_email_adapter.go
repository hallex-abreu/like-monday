package adapters

import (
	"log"

	"friday/internal/interfaces"
	"friday/internal/utils"
)

// consoleEmailAdapter imprime os e-mails no console (modo dev).
// Em produção, troque por um adapter SMTP real implementando a mesma interface
// (mesmo padrão do livify-backend: smtp_email_adapter.go).
type consoleEmailAdapter struct {
	frontendURL string
}

func NewConsoleEmailAdapter() interfaces.EmailAdapterInterface {
	return &consoleEmailAdapter{
		frontendURL: utils.GetEnv("FRONTEND_URL", "http://localhost:3000"),
	}
}

func (a *consoleEmailAdapter) SendPasswordRecoveryMail(code string, name string, email string) error {
	link := a.frontendURL + "/reset-password?code=" + code
	log.Printf("\n========== E-MAIL: Recuperação de senha ==========\nPara: %s <%s>\nLink: %s\n==================================================\n", name, email, link)
	return nil
}

func (a *consoleEmailAdapter) SendEmployeeInviteMail(tempPassword string, name string, email string) error {
	log.Printf("\n========== E-MAIL: Convite de funcionário ==========\nPara: %s <%s>\nAcesse %s/login\nSenha temporária: %s\n====================================================\n", name, email, a.frontendURL, tempPassword)
	return nil
}

func (a *consoleEmailAdapter) SendNotificationMail(name string, email string, subject string, message string) error {
	log.Printf("\n========== E-MAIL: %s ==========\nPara: %s <%s>\n%s\n====================================================\n", subject, name, email, message)
	return nil
}
