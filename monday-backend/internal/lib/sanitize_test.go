package lib

import (
	"strings"
	"testing"
)

// Garante que o backend rejeita schemes perigosos em campos href
// (link em comentário, link em doc, etc.).
func TestSanitizeHref(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"", ""},
		{"   ", ""},
		{"https://example.com", "https://example.com"},
		{"http://example.com", "http://example.com"},
		{"mailto:a@b.com", "mailto:a@b.com"},
		{"tel:+5511999999999", "tel:+5511999999999"},
		{"javascript:alert(1)", ""},
		{"JAVASCRIPT:alert(1)", ""},
		{"  javascript:alert(1)  ", ""},
		{"data:text/html,<script>x</script>", ""},
		{"vbscript:msgbox(1)", ""},
		{"file:///etc/passwd", ""},
		// Schemes relativos (sem scheme) são OK — o caller decide.
		{"/boards/123", "/boards/123"},
	}
	for _, c := range cases {
		t.Run(c.in, func(t *testing.T) {
			got := SanitizeHref(c.in)
			if got != c.want {
				t.Errorf("SanitizeHref(%q) = %q, want %q", c.in, got, c.want)
			}
		})
	}
}

func TestSanitizeHTML(t *testing.T) {
	cases := []struct {
		name     string
		in       string
		mustKeep []string
		mustDrop []string
	}{
		{
			name:     "remove script",
			in:       `<p>oi</p><script>alert(1)</script>`,
			mustKeep: []string{"<p>oi</p>"},
			mustDrop: []string{"<script>", "alert(1)"},
		},
		{
			name:     "remove event handler",
			in:       `<p onclick="alert(1)">oi</p>`,
			mustKeep: []string{"oi"},
			mustDrop: []string{"onclick"},
		},
		{
			name:     "remove href javascript",
			in:       `<a href="javascript:alert(1)">x</a>`,
			mustDrop: []string{"javascript:"},
		},
		{
			name:     "preserva formatação básica",
			in:       `<p><strong>negrito</strong> <em>itálico</em></p><ul><li>a</li></ul>`,
			mustKeep: []string{"<strong>negrito</strong>", "<em>itálico</em>", "<li>a</li>"},
		},
		{
			name:     "preserva link seguro",
			in:       `<a href="https://example.com">x</a>`,
			mustKeep: []string{`href="https://example.com"`},
		},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got := SanitizeHTML(c.in)
			for _, keep := range c.mustKeep {
				if !strings.Contains(got, keep) {
					t.Errorf("SanitizeHTML(%q) = %q; esperava conter %q", c.in, got, keep)
				}
			}
			for _, drop := range c.mustDrop {
				if strings.Contains(got, drop) {
					t.Errorf("SanitizeHTML(%q) = %q; não podia conter %q", c.in, got, drop)
				}
			}
		})
	}
}

func TestSanitizeDocContent(t *testing.T) {
	// JSON do Tiptap: href perigoso em mark de link deve ser esvaziado.
	in := `{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"x","marks":[{"type":"link","attrs":{"href":"javascript:alert(1)"}}]}]}]}`
	got := SanitizeDocContent(in)
	if strings.Contains(got, "javascript:") {
		t.Errorf("SanitizeDocContent manteve href perigoso: %q", got)
	}
	// href seguro é preservado.
	safe := `{"type":"doc","content":[{"type":"text","text":"x","marks":[{"type":"link","attrs":{"href":"https://ok.com"}}]}]}`
	got = SanitizeDocContent(safe)
	if !strings.Contains(got, "https://ok.com") {
		t.Errorf("SanitizeDocContent removeu href seguro: %q", got)
	}
	// Conteúdo legado em HTML passa pelo sanitizador de HTML.
	legacy := `<p>oi</p><script>alert(1)</script>`
	got = SanitizeDocContent(legacy)
	if strings.Contains(got, "<script>") {
		t.Errorf("SanitizeDocContent manteve script em HTML legado: %q", got)
	}
}
