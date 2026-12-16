package interfaces

// EmailAdapterInterface abstrai o envio de e-mails transacionais.
type EmailAdapterInterface interface {
	SendPasswordRecoveryMail(code string, name string, email string) error
	// SendEmployeeInviteMail é enviado quando o dono/admin cadastra um funcionário.
	SendEmployeeInviteMail(tempPassword string, name string, email string) error
	// SendNotificationMail envia um e-mail de notificação de produto
	// (menção, atribuição, automação, prazo).
	SendNotificationMail(name string, email string, subject string, message string) error
}
