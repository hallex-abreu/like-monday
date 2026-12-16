# monday-backend

API em Go seguindo a Clean Architecture do `livify-backend` (Gin + GORM + MySQL).

## Camadas

```
cmd/api/main.go        composition root (wire DB → repos → usecases → handlers → rotas)
internal/
  entities/            structs de domínio + DTOs (tags validate)
  interfaces/          ports (interfaces de repos e adapters)
  repositories/        implementações MySQL (GORM)
  usecases/            regras de negócio
  handlers/            handlers Gin + middleware (JWT)
  adapters/            logger e e-mail (console em dev; trocar por SMTP em prod)
  utils/               jwt (HS256), crypto (bcrypt), env
```

## Como rodar

```bash
# 1. Configurar env (preencha DB_PASSWORD, DB_ROOT_PASSWORD e JWT_SECRET)
cp .env.example .env

# 2. Subir o MySQL
docker compose up -d mysql

# 3. Rodar (faz AutoMigrate na subida)
go run ./cmd/api
```

Servidor em `http://localhost:8080`.

## Endpoints

| Método | Rota | Auth | Descrição |
|---|---|---|---|
| POST | `/api/v1/auth/register` | — | Cria conta + usuário **dono** |
| POST | `/api/v1/auth/login` | — | Login (JWT HS256, TTL 60 dias) |
| POST | `/api/v1/auth/password-recovery` | — | Solicita recuperação (anti-enumeration) |
| POST | `/api/v1/auth/reset-password` | — | Reseta senha via `code` |
| GET | `/api/v1/employees` | Bearer | Lista funcionários da conta |
| POST | `/api/v1/employees` | Bearer | **Dono/admin cadastra funcionário** |
| DELETE | `/api/v1/employees/:id` | Bearer | Remove funcionário |

### Papéis
`owner` (cria a conta) · `admin` · `member` · `viewer`. Apenas `owner`/`admin`
cadastram e removem funcionários. O dono não pode ser removido.

### Fluxo "dono cadastra funcionário"
1. Dono faz `POST /employees` com `{name, email, role}`.
2. Backend cria o usuário com `status: pending` + senha temporária.
3. A senha temporária é enviada por e-mail (impressa no console em dev).
4. Funcionário faz login e (idealmente) troca a senha.

## Exemplos

```bash
# Cadastro do dono
curl -X POST localhost:8080/api/v1/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Hallex","email":"dono@acme.com","password":"123456","account_name":"Acme"}'

# Login
curl -X POST localhost:8080/api/v1/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"dono@acme.com","password":"123456"}'

# Cadastrar funcionário (use o token retornado no login)
curl -X POST localhost:8080/api/v1/employees -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <TOKEN>' \
  -d '{"name":"Maria","email":"maria@acme.com","role":"member"}'
```
