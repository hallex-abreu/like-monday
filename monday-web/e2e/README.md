# E2E (Playwright)

Testes end-to-end. Cobrem os ajustes de S1 (link em comentário, doc toolbar,
Central da Conta) e os fluxos de regressão.

## Instalação (uma vez)

```bash
cd monday-web
npm i -D @playwright/test
npx playwright install chromium
```

Adicionar ao `package.json` (já tem o esqueleto):

```json
"scripts": {
  "test:e2e": "playwright test"
}
```

## Rodar

```bash
# Em um terminal: subir o ambiente
cd ../monday-backend && docker compose up -d && go run ./cmd/api
# Em outro:
cd monday-web && npm run dev

# Em um terceiro:
cd monday-web && npx playwright test
```

## Cobertura atual

| Arquivo | Cobre |
|---|---|
| `smoke.spec.ts` | Fluxo feliz completo: login → workspace → board → item → update com link (Ajustes 1, 2, 5) |
| `doc.spec.ts` (TODO) | Inserir tabela 3×3, link, salvar, reload (Ajuste 6) |
| `form.spec.ts` (TODO) | Form público: criar, abrir anônimo, submeter (Ajuste 7) |

## Notas

- O projeto **não tem** teste runner configurado ainda — esta pasta é
  intencionalmente isolada do build do Next.
- Os testes Go de unidade (`monday-backend/internal/{usecases,lib}/*_test.go`)
  são a base de regressão do backend e rodam sem browser.
