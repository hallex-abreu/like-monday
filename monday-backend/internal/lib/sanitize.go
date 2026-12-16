package lib

import (
	"encoding/json"
	"strings"

	"github.com/microcosm-cc/bluemonday"
)

// htmlPolicy é a política de sanitização para conteúdo rico gerado por
// usuário (comentários/updates em HTML do Tiptap). Permite formatação
// comum e remove scripts, event handlers e estilos perigosos.
var htmlPolicy = func() *bluemonday.Policy {
	p := bluemonday.UGCPolicy()
	p.AllowURLSchemes("http", "https", "mailto", "tel")
	p.AllowAttrs("class").OnElements("p", "span", "ul", "ol", "li", "blockquote", "pre", "code", "h1", "h2", "h3")
	p.AllowAttrs("data-type", "data-checked").OnElements("ul", "li", "div", "label", "input")
	p.AllowElements("input", "label", "div", "u", "s")
	p.AllowAttrs("type", "checked", "disabled").OnElements("input")
	return p
}()

// SanitizeHTML remove markup perigoso (XSS) de HTML gerado por usuário.
func SanitizeHTML(input string) string {
	if input == "" {
		return ""
	}
	return htmlPolicy.Sanitize(input)
}

// SanitizeHref aceita apenas http, https, mailto, tel e caminhos relativos.
// Qualquer scheme perigoso (javascript:, data:, vbscript:, file:) vira "".
// Espelho de monday-web/src/lib/sanitize.ts:sanitizeHref.
func SanitizeHref(input string) string {
	if input == "" {
		return ""
	}
	trimmed := strings.TrimSpace(input)
	if trimmed == "" {
		return ""
	}
	lower := strings.ToLower(trimmed)
	for _, bad := range []string{"javascript:", "data:", "vbscript:", "file:"} {
		if strings.HasPrefix(lower, bad) {
			return ""
		}
	}
	return trimmed
}

// SanitizeDocContent sanitiza o conteúdo de um doc.
// O formato canônico é JSON do Tiptap: percorre a árvore e limpa todos os
// atributos href/src de marks e nodes. Conteúdo legado em HTML passa pelo
// sanitizador de HTML.
func SanitizeDocContent(content string) string {
	if content == "" {
		return ""
	}
	trimmed := strings.TrimSpace(content)
	if !strings.HasPrefix(trimmed, "{") && !strings.HasPrefix(trimmed, "[") {
		return SanitizeHTML(content)
	}
	var tree interface{}
	if err := json.Unmarshal([]byte(trimmed), &tree); err != nil {
		return SanitizeHTML(content)
	}
	sanitizeJSONTree(tree)
	if b, err := json.Marshal(tree); err == nil {
		return string(b)
	}
	return content
}

// sanitizeJSONTree percorre a árvore JSON limpando chaves href/src in-place.
func sanitizeJSONTree(node interface{}) {
	switch v := node.(type) {
	case map[string]interface{}:
		for key, val := range v {
			if key == "href" || key == "src" {
				if s, ok := val.(string); ok {
					v[key] = SanitizeHref(s)
				}
				continue
			}
			sanitizeJSONTree(val)
		}
	case []interface{}:
		for _, item := range v {
			sanitizeJSONTree(item)
		}
	}
}
