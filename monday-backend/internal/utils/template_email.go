package utils

import (
	"fmt"
	"time"
)

// BuildHTMLTemplate monta o template HTML padrão dos e-mails transacionais.
// Recebe título, saudação, descrição, rótulo/URL do botão (CTA) e nota de rodapé.
func BuildHTMLTemplate(title, greeting, description, ctaLabel, ctaURL, footerNote string) string {
	return fmt.Sprintf(`<!doctype html>
<html lang="pt-br">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>%s</title>
	<style>
		body { background:#f6f7fb; margin:0; padding:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif; color:#323338; }
		.container { max-width: 560px; margin: 24px auto; padding: 0 12px; }
		.card { background:#ffffff; border-radius:12px; box-shadow:0 2px 8px rgba(0,0,0,0.06); overflow:hidden; }
		.header { background:linear-gradient(135deg,#363b52,#1e2138); padding:20px 24px; color:#fff; }
		.header h1 { margin:0; font-size:20px; font-weight:700; }
		.content { padding:24px; }
		.greeting { font-size:16px; margin:0 0 8px 0; }
		.desc { font-size:14px; line-height:1.6; margin:0 0 20px 0; color:#4b5563; }
		.cta { display:inline-block; background:#ff642e; color:#fff !important; text-decoration:none; padding:12px 18px; border-radius:8px; font-weight:600; }
		.cta:hover { background:#e85a28; }
		.footer { font-size:12px; color:#6b7280; padding:16px 24px; border-top:1px solid #e5e7eb; }
		a { color:#ff642e; }
	</style>
	</head>
	<body>
		<div class="container">
			<div class="card">
				<div class="header">
					<h1>%s</h1>
				</div>
				<div class="content">
					<p class="greeting">%s</p>
					<p class="desc">%s</p>
					<p style="margin: 0 0 16px 0;">
						<a class="cta" href="%s" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#ff642e;color:#ffffff !important;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:600;">%s</a>
					</p>
					<p class="desc" style="margin-top:16px;">%s</p>
				</div>
				<div class="footer">
					<p>© %d Friday. Todos os direitos reservados.</p>
				</div>
			</div>
		</div>
	</body>
</html>`,
		title, title, greeting, description, ctaURL, ctaLabel, footerNote, time.Now().Year())
}
