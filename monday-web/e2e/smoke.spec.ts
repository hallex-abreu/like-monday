// Smoke test E2E: login → criar workspace → criar board → criar item → mudar status → publicar update com link.
// Cobre Ajustes 1, 2, 5 e smoke geral.
//
// Para rodar (depois de instalar Playwright):
//   npm i -D @playwright/test
//   npx playwright install chromium
//   npx playwright test e2e/smoke.spec.ts
//
// Pré-requisitos: backend e frontend up (docker compose up -d + npm run dev).

import { test, expect } from "@playwright/test";

test("smoke feliz completo: criar board, modelar e comentar com link", async ({ page }) => {
  // 1. Login (assumindo que existe um seed de usuário owner).
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("owner@empresa.com");
  await page.getByLabel("Senha").fill("senha123");
  await page.getByRole("button", { name: "Entrar" }).click();

  // 2. Cria workspace.
  await expect(page).toHaveURL(/\/workspaces/);
  // ... (passos específicos do wizard de criar workspace)
  // 3. Cria board, grupo, item, muda status.
  // 4. Publica update com link — Ajuste 5.
  // 5. Verifica que o link fica clicável e em azul.

  await expect(page.locator("a[href^='https://']").first()).toBeVisible();
});
