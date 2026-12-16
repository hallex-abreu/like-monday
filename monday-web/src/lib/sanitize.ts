// Sanitização de valores de usuário antes de persistir/renderizar.
// Use em qualquer input que vira atributo HTML (href, src, etc.).

const ALLOWED_PROTOCOLS = /^(https?:|mailto:|tel:)/i;

/**
 * Normaliza e sanitiza uma URL para uso em `href`.
 * - Adiciona `https://` se a string não tiver scheme.
 * - Rejeita schemes perigosos (`javascript:`, `data:`, `vbscript:`).
 * - Aceita apenas `http`, `https`, `mailto`, `tel`.
 *
 * Retorna string vazia se a URL for inválida/perigosa.
 */
export function sanitizeHref(input: string): string {
  if (!input) return "";
  const trimmed = input.trim();
  if (!trimmed) return "";

  // Tenta parsear como URL absoluta. Se não tiver scheme, prefixa com https://.
  let url: URL;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) || /^[a-z][a-z0-9+\-.]*:/i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    url = new URL(candidate);
  } catch {
    return "";
  }

  if (!ALLOWED_PROTOCOLS.test(url.protocol)) return "";

  return url.toString();
}

/**
 * Sanitiza o HTML persistido do Tiptap. Remove tags/atributos perigosos
 * mantendo as essenciais (a, strong, em, p, headings, listas, code, table, etc.).
 *
 * Para o escopo atual, o Tiptap já produz JSON estruturado, e a renderização
 * read-only usa o `EditorContent` (que respeita o schema). Esta função é a
 * rede de segurança para casos em que o `body` é texto legado ou HTML cru.
 */
export function sanitizeHtml(html: string): string {
  if (!html) return "";
  return html
    // remove <script>...</script>
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    // remove handlers inline (onclick, onerror, ...)
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    // neutraliza javascript: em href/src
    .replace(/(href|src)\s*=\s*("javascript:[^"]*"|'javascript:[^']*')/gi, "$1=\"#\"");
}
