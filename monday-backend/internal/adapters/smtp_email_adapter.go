package adapters

import (
	"crypto/tls"
	"fmt"
	"mime"
	"net/smtp"
	"time"

	"friday/internal/interfaces"
	"friday/internal/utils"
)

// SMTPConfig reúne as credenciais do servidor SMTP (ex.: Brevo, Gmail).
type SMTPConfig struct {
	Host        string
	Port        string
	Username    string
	Password    string
	From        string
	UseTLS      bool
	FrontendURL string
}

// smtpEmailAdapter envia e-mails transacionais via SMTP (STARTTLS na porta 587).
type smtpEmailAdapter struct {
	cfg SMTPConfig
}

// NewSMTPEmailAdapter cria o adapter SMTP a partir da configuração.
func NewSMTPEmailAdapter(cfg SMTPConfig) interfaces.EmailAdapterInterface {
	return &smtpEmailAdapter{cfg: cfg}
}

func (a *smtpEmailAdapter) SendPasswordRecoveryMail(code string, name string, email string) error {
	link := fmt.Sprintf("%s/reset-password?code=%s", a.cfg.FrontendURL, code)
	textBody := fmt.Sprintf("Olá %s,\n\nClique no link para redefinir sua senha (válido por 1h): %s\n\nSe você não solicitou, ignore este e-mail.", name, link)
	htmlBody := utils.BuildHTMLTemplate(
		"Redefinir senha",
		fmt.Sprintf("Olá %s,", name),
		"Clique no botão abaixo para redefinir sua senha com segurança. O link é válido por 1 hora.",
		"Redefinir senha",
		link,
		"Se você não solicitou esta ação, pode ignorar este e-mail.",
	)
	return a.send(email, "Friday - Recuperação de Senha", textBody, htmlBody)
}

func (a *smtpEmailAdapter) SendEmployeeInviteMail(tempPassword string, name string, email string) error {
	loginURL := a.cfg.FrontendURL + "/login"
	textBody := fmt.Sprintf("Olá %s,\n\nVocê foi convidado para a plataforma.\nAcesse: %s\nE-mail: %s\nSenha temporária: %s\n\nRecomendamos alterar a senha no primeiro acesso.", name, loginURL, email, tempPassword)
	htmlBody := utils.BuildHTMLTemplate(
		"Você foi convidado",
		fmt.Sprintf("Olá %s,", name),
		fmt.Sprintf("Você foi convidado para a plataforma. Use as credenciais abaixo para entrar:<br/><br/><strong>E-mail:</strong> %s<br/><strong>Senha temporária:</strong> %s", email, tempPassword),
		"Acessar plataforma",
		loginURL,
		"Por segurança, recomendamos alterar a senha no primeiro acesso.",
	)
	return a.send(email, "Friday - Convite para a plataforma", textBody, htmlBody)
}

func (a *smtpEmailAdapter) SendNotificationMail(name string, email string, subject string, message string) error {
	appURL := a.cfg.FrontendURL
	textBody := fmt.Sprintf("Olá %s,\n\n%s\n\nAcesse: %s", name, message, appURL)
	htmlBody := utils.BuildHTMLTemplate(
		subject,
		fmt.Sprintf("Olá %s,", name),
		message,
		"Abrir a plataforma",
		appURL,
		"Você pode desativar e-mails de notificação nas suas preferências.",
	)
	return a.send(email, "Friday - "+subject, textBody, htmlBody)
}

// send monta a mensagem multipart (texto + HTML) e despacha via SMTP.
func (a *smtpEmailAdapter) send(to, subject, textBody, htmlBody string) error {
	if a.cfg.Host == "" || a.cfg.Username == "" || a.cfg.Password == "" {
		return fmt.Errorf("smtp not configured: set SMTP_HOST/SMTP_USERNAME/SMTP_PASSWORD")
	}

	boundary := fmt.Sprintf("monday-boundary-%d", time.Now().UnixNano())
	msg := "From: " + a.cfg.From + "\r\n" +
		"To: " + to + "\r\n" +
		"Subject: " + encodeRFC2047(subject) + "\r\n" +
		"MIME-Version: 1.0\r\n" +
		"Content-Type: multipart/alternative; boundary=\"" + boundary + "\"\r\n\r\n" +
		"--" + boundary + "\r\n" +
		"Content-Type: text/plain; charset=UTF-8\r\n\r\n" +
		textBody + "\r\n\r\n" +
		"--" + boundary + "\r\n" +
		"Content-Type: text/html; charset=UTF-8\r\n\r\n" +
		htmlBody + "\r\n" +
		"--" + boundary + "--\r\n"

	recipient := []string{to}
	auth := smtp.PlainAuth("", a.cfg.Username, a.cfg.Password, a.cfg.Host)
	addr := a.cfg.Host + ":" + a.cfg.Port

	if a.cfg.UseTLS {
		return smtpSendMailStartTLS(addr, a.cfg.Host, auth, a.cfg.From, recipient, []byte(msg))
	}
	return smtp.SendMail(addr, auth, a.cfg.From, recipient, []byte(msg))
}

// smtpSendMailStartTLS envia com STARTTLS, com retry e backoff exponencial.
func smtpSendMailStartTLS(addr, host string, auth smtp.Auth, from string, to []string, msg []byte) error {
	maxRetries := 3
	baseDelay := 2 * time.Second
	var lastErr error

	for attempt := 0; attempt < maxRetries; attempt++ {
		if attempt > 0 {
			// Backoff exponencial: 2s, 4s, 8s
			delay := baseDelay * time.Duration(1<<uint(attempt-1))
			fmt.Printf("[SMTP] Tentativa %d/%d após %v...\n", attempt+1, maxRetries, delay)
			time.Sleep(delay)
		}

		if err := smtpSendMailStartTLSAttempt(addr, host, auth, from, to, msg); err != nil {
			lastErr = err
			fmt.Printf("[SMTP] Tentativa %d falhou: %v\n", attempt+1, err)
			continue
		}
		if attempt > 0 {
			fmt.Printf("[SMTP] Email enviado com sucesso na tentativa %d\n", attempt+1)
		}
		return nil
	}

	return fmt.Errorf("failed after %d attempts: %w", maxRetries, lastErr)
}

// smtpSendMailStartTLSAttempt realiza uma única tentativa de envio SMTP via STARTTLS.
func smtpSendMailStartTLSAttempt(addr, host string, auth smtp.Auth, from string, to []string, msg []byte) error {
	c, err := smtp.Dial(addr)
	if err != nil {
		return err
	}
	defer c.Close()

	if ok, _ := c.Extension("STARTTLS"); ok {
		config := &tls.Config{
			ServerName: host,
			MinVersion: tls.VersionTLS12,
		}
		if err = c.StartTLS(config); err != nil {
			return err
		}
	}

	if auth != nil {
		if ok, _ := c.Extension("AUTH"); ok {
			if err = c.Auth(auth); err != nil {
				return err
			}
		}
	}

	if err = c.Mail(from); err != nil {
		return err
	}
	for _, rcpt := range to {
		if err = c.Rcpt(rcpt); err != nil {
			return err
		}
	}
	wc, err := c.Data()
	if err != nil {
		return err
	}
	if _, err = wc.Write(msg); err != nil {
		return err
	}
	if err = wc.Close(); err != nil {
		return err
	}
	return c.Quit()
}

// encodeRFC2047 codifica o assunto para acentos renderizarem corretamente.
func encodeRFC2047(s string) string {
	return mime.QEncoding.Encode("UTF-8", s)
}
