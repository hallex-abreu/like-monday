# monday — clone (Next.js + Go)

Clone do monday.com. Veja [ANALISE-MONDAY.md](ANALISE-MONDAY.md) para o levantamento de
funcionalidades e o plano de arquitetura.

## Demonstração

[![Demonstração do Friday: login, boards, automações, colunas e documentos](assets/demo.gif)](assets/demo.mp4)

▶️ [Assistir ao vídeo completo](assets/demo.mp4) (1min52, sem som)

## Projetos

| Pasta | Stack | Descrição |
|---|---|---|
| [`monday-backend/`](monday-backend/) | Go · Gin · GORM · MySQL | API em Clean Architecture (padrão `livify-backend`). |
| [`monday-web/`](monday-web/) | Next.js · TypeScript · Tailwind v4 · Zustand | Frontend componentizado, layout estilo monday. |

## MVP entregue: Auth + Equipe

- **Cadastro** cria a **conta** + usuário **dono**.
- **Login** com JWT HS256 (TTL 60 dias).
- **Recuperação de senha** (anti-enumeration) + **reset** por código.
- **Equipe**: o dono/admin **cadastra funcionários** (gera senha temporária enviada
  por e-mail), define função (admin/membro/visualizador) e remove membros.

## Subir o ambiente

```bash
# Backend
cd monday-backend
cp .env.example .env          # preencha DB_PASSWORD, DB_ROOT_PASSWORD e JWT_SECRET
docker compose up -d mysql    # MySQL
go run ./cmd/api              # http://localhost:8080

# Frontend (outro terminal)
cd monday-web
npm install
npm run dev                  # http://localhost:3000
```

Em modo dev os e-mails (link de recuperação / senha temporária do funcionário) são
**impressos no console do backend**.

## Funcionalidades implementadas

**Fase 1 — Auth & Equipe:** cadastro (conta + dono), login (JWT 60d), recuperação/reset
de senha, dono cadastra funcionários com papéis.

**Fase 2 — Work OS (core):** Workspaces → Boards → Groups → **Colunas tipadas**
(Status, Pessoa, Data, Número, Texto) → Items. Views **Tabela** e **Kanban**.

**Fase 3 — Extras:**
- **Updates** (comentários por item, com autor) + **Subitens** — painel lateral do item
- **Drag-and-drop** de itens entre grupos
- Views **Calendário** e **Timeline** (pela coluna de data)
- **Automações** — regra "quando status X → mover para grupo Y" (engine no backend)
- **Dashboards** — totais + distribuição por status + itens por board

## Próximos passos (não implementados)
Integrações externas (Slack/Gmail/webhooks), Docs colaborativos, notificações em tempo real,
permissões por board, reordenação persistente fina e Gantt com intervalo (start/end).
Detalhes do escopo em [ANALISE-MONDAY.md](ANALISE-MONDAY.md).



bash run.sh