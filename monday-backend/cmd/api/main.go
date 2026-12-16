package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	_ "friday/docs"
	"friday/internal/adapters"
	"friday/internal/entities"
	"friday/internal/events"
	"friday/internal/handlers"
	"friday/internal/queue"
	"friday/internal/repositories"
	"friday/internal/usecases"
	"friday/internal/utils"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

// @title                       Friday API
// @version                     1.0
// @description                 API do Friday (Gin + GORM/MySQL). Autenticação via JWT Bearer.
// @BasePath                    /api/v1
// @securityDefinitions.apikey  BearerAuth
// @in                          header
// @name                        Authorization
func main() {
	_ = godotenv.Load()

	// ----- Config -----
	port := utils.GetEnv("PORT", "8080")
	jwtSecret := utils.GetEnv("JWT_SECRET", "")
	if len(jwtSecret) < 32 {
		log.Fatal("JWT_SECRET é obrigatório e deve ter ao menos 32 caracteres (gere com: openssl rand -hex 32)")
	}
	frontendURL := utils.GetEnv("FRONTEND_URL", "http://localhost:3000")
	googleClientID := utils.GetEnv("GOOGLE_CLIENT_ID", "")

	// URLs assinadas de download de arquivos (bucket privado).
	utils.InitFileSigner(jwtSecret)

	uploadDir := utils.GetEnv("UPLOAD_DIR", "./uploads")
	publicBaseURL := utils.GetEnv("PUBLIC_BASE_URL", "http://localhost:"+port)

	dsn := fmt.Sprintf(
		"%s:%s@tcp(%s:%s)/%s?charset=utf8mb4&parseTime=True&loc=Local",
		utils.GetEnv("DB_USER", "friday"),
		utils.GetEnv("DB_PASSWORD", ""),
		utils.GetEnv("DB_HOST", "127.0.0.1"),
		utils.GetEnv("DB_PORT", "3306"),
		utils.GetEnv("DB_NAME", "friday"),
	)

	// ----- DB -----
	db, err := gorm.Open(mysql.Open(dsn), &gorm.Config{})
	if err != nil {
		log.Fatalf("failed to connect to database: %v", err)
	}
	if err := db.AutoMigrate(
		&entities.Account{}, &entities.User{},
		&entities.Workspace{}, &entities.Board{},
		&entities.Group{}, &entities.Column{}, &entities.Item{},
		&entities.ItemUpdate{}, &entities.Automation{},
		&entities.StatusOption{}, &entities.Notification{},
		&entities.FileUpload{}, &entities.Doc{},
		&entities.ItemActivity{}, &entities.Panel{},
		&entities.BoardView{}, &entities.AISettings{},
		&entities.Event{}, &entities.Job{},
		&entities.AutomationRun{},
		&entities.Team{}, &entities.TeamMember{},
		&entities.OkrFolder{}, &entities.Objective{}, &entities.KeyResult{},
		&entities.RolePermission{},
	); err != nil {
		log.Fatalf("failed to run migrations: %v", err)
	}

	// Migração de dados: automações do modelo achatado antigo → modelo novo
	// (trigger_type + configs JSON). Idempotente.
	migrateLegacyAutomations(db)

	// ----- Adapters -----
	logger := adapters.NewConsoleLoggerAdapter()
	emailAdapter := adapters.NewEmailAdapter(adapters.SMTPConfig{
		Host:        utils.GetEnv("SMTP_HOST", ""),
		Port:        utils.GetEnv("SMTP_PORT", "587"),
		Username:    utils.GetEnv("SMTP_USERNAME", ""),
		Password:    utils.GetEnv("SMTP_PASSWORD", ""),
		From:        utils.GetEnv("SMTP_FROM", ""),
		UseTLS:      utils.GetEnv("SMTP_USE_TLS", "true") == "true",
		FrontendURL: frontendURL,
	}, logger)
	aiProvider := adapters.NewAIProviderAdapter()
	fileStorage := adapters.NewFileStorage(adapters.StorageSettings{
		MinIO: adapters.MinIOConfig{
			Endpoint:  utils.GetEnv("MINIO_ENDPOINT", ""),
			AccessKey: utils.GetEnv("MINIO_ACCESS_KEY", ""),
			SecretKey: utils.GetEnv("MINIO_SECRET_KEY", ""),
			Bucket:    utils.GetEnv("MINIO_BUCKET", ""),
			Region:    utils.GetEnv("MINIO_REGION", ""),
			PublicURL: utils.GetEnv("MINIO_PUBLIC_URL", ""),
		},
		UploadDir:     uploadDir,
		PublicBaseURL: publicBaseURL,
	}, logger)

	// ----- Repositories -----
	accountRepo := repositories.NewMySQLAccountRepository(db)
	userRepo := repositories.NewMySQLUserRepository(db)
	workspaceRepo := repositories.NewMySQLWorkspaceRepository(db)
	boardRepo := repositories.NewMySQLBoardRepository(db)
	itemUpdateRepo := repositories.NewMySQLItemUpdateRepository(db)
	automationRepo := repositories.NewMySQLAutomationRepository(db)
	notificationRepo := repositories.NewMySQLNotificationRepository(db)
	fileRepo := repositories.NewMySQLFileRepository(db)
	docRepo := repositories.NewMySQLDocRepository(db)
	teamRepo := repositories.NewMySQLTeamRepository(db)
	okrRepo := repositories.NewMySQLOkrRepository(db)
	permRepo := repositories.NewMySQLPermissionRepository(db)
	activityRepo := repositories.NewMySQLItemActivityRepository(db)
	panelRepo := repositories.NewMySQLPanelRepository(db)
	aiSettingsRepo := repositories.NewMySQLAISettingsRepository(db)
	eventRepo := repositories.NewMySQLEventRepository(db)
	jobRepo := repositories.NewMySQLJobRepository(db)
	searchRepo := repositories.NewMySQLSearchRepository(db)

	// ----- Eventos + fila -----
	publisher := events.NewPublisher(eventRepo, jobRepo, logger)

	// ----- UseCases -----
	authUseCase := usecases.NewAuthUseCase(accountRepo, userRepo, emailAdapter, jwtSecret, googleClientID)
	employeeUseCase := usecases.NewEmployeeUseCase(userRepo, emailAdapter)
	teamUseCase := usecases.NewTeamUseCase(teamRepo, userRepo)
	okrUseCase := usecases.NewOkrUseCase(okrRepo, userRepo)
	permUseCase := usecases.NewPermissionUseCase(permRepo, userRepo)
	// A matriz configurável passa a valer para todas as checagens de RBAC.
	usecases.SetPermissionResolver(permUseCase)
	workspaceUseCase := usecases.NewWorkspaceUseCase(workspaceRepo, boardRepo, docRepo, panelRepo, userRepo)
	boardUseCase := usecases.NewBoardUseCase(boardRepo, workspaceRepo, userRepo, automationRepo, itemUpdateRepo, activityRepo, publisher)
	docUseCase := usecases.NewDocUseCase(docRepo, workspaceRepo, userRepo, notificationRepo, jobRepo)
	panelUseCase := usecases.NewPanelUseCase(panelRepo, workspaceRepo, userRepo)
	itemUpdateUseCase := usecases.NewItemUpdateUseCase(itemUpdateRepo, boardRepo, userRepo, notificationRepo, fileRepo, publisher, jobRepo)
	itemActivityUseCase := usecases.NewItemActivityUseCase(activityRepo, boardRepo, userRepo)
	notificationUseCase := usecases.NewNotificationUseCase(notificationRepo, userRepo)
	dashboardUseCase := usecases.NewDashboardUseCase(workspaceRepo, boardRepo, userRepo)
	fileUseCase := usecases.NewFileUseCase(fileRepo, fileStorage, userRepo, boardRepo)
	aiSettingsUseCase := usecases.NewAISettingsUseCase(aiSettingsRepo, userRepo)
	aiUseCase := usecases.NewAIUseCase(aiSettingsUseCase, userRepo, aiProvider, fileRepo, fileStorage)
	searchUseCase := usecases.NewSearchUseCase(searchRepo, userRepo)
	aiFeaturesUseCase := usecases.NewAIFeaturesUseCase(
		aiUseCase, aiSettingsUseCase, aiProvider, userRepo, boardRepo, workspaceRepo, jobRepo, logger,
	)

	// ----- Handlers -----
	authHandler := handlers.NewAuthHandler(authUseCase, logger)
	employeeHandler := handlers.NewEmployeeHandler(employeeUseCase, logger)
	teamHandler := handlers.NewTeamHandler(teamUseCase, logger)
	okrHandler := handlers.NewOkrHandler(okrUseCase, logger)
	permHandler := handlers.NewPermissionHandler(permUseCase, logger)
	workspaceHandler := handlers.NewWorkspaceHandler(workspaceUseCase, logger)
	boardHandler := handlers.NewBoardHandler(boardUseCase, logger)
	itemHandler := handlers.NewItemHandler(boardRepo, userRepo, workspaceRepo)
	accountHandler := handlers.NewAccountHandler(userRepo, accountRepo, boardRepo, workspaceRepo)
	itemUpdateHandler := handlers.NewItemUpdateHandler(itemUpdateUseCase, logger)
	notificationHandler := handlers.NewNotificationHandler(notificationUseCase, logger)
	dashboardHandler := handlers.NewDashboardHandler(dashboardUseCase, logger)
	fileHandler := handlers.NewFileHandler(fileUseCase, boardRepo, userRepo, logger)
	docHandler := handlers.NewDocHandler(docUseCase, logger)
	itemActivityHandler := handlers.NewItemActivityHandler(itemActivityUseCase, logger)
	panelHandler := handlers.NewPanelHandler(panelUseCase, logger)
	aiSettingsHandler := handlers.NewAISettingsHandler(aiSettingsUseCase, logger)
	aiHandler := handlers.NewAIHandler(aiUseCase, logger)
	searchHandler := handlers.NewSearchHandler(searchUseCase, logger)
	aiFeaturesHandler := handlers.NewAIFeaturesHandler(aiFeaturesUseCase, logger)

	// ----- Engine de automações -----
	automationEngine := usecases.NewAutomationEngine(
		automationRepo, boardRepo, userRepo, notificationRepo,
		itemUpdateRepo, activityRepo, jobRepo, logger,
	)
	// Eventos disparam a avaliação de automações.
	publisher.AddListener(automationEngine.OnEvent)
	// Triagem de IA para submissões de formulário.
	publisher.AddListener(aiFeaturesUseCase.OnEvent)
	// Scheduler dos gatilhos de data (prazo chegou/venceu).
	automationEngine.StartScheduler(context.Background())

	// ----- Workers (fila de jobs) -----
	notificationDispatcher := usecases.NewNotificationDispatcher(
		notificationRepo, userRepo, boardRepo, jobRepo, emailAdapter, logger,
	)
	worker := queue.NewWorker(jobRepo, logger, 4)
	worker.Register(entities.JobMentionScan, itemUpdateUseCase.HandleMentionScan)
	worker.Register(entities.JobAutomationRun, automationEngine.HandleAutomationRun)
	worker.Register(entities.JobNotify, notificationDispatcher.HandleNotify)
	worker.Register(entities.JobSendEmail, notificationDispatcher.HandleSendEmail)
	worker.Register(entities.JobAITriage, aiFeaturesUseCase.HandleAITriage)
	worker.Start(context.Background())

	// ----- Router -----
	router := gin.Default()

	corsCfg := cors.DefaultConfig()
	allowedOrigins := []string{"http://localhost:3000", "http://localhost:3001"}
	if frontendURL != "http://localhost:3000" && frontendURL != "http://localhost:3001" {
		allowedOrigins = append(allowedOrigins, frontendURL)
	}
	corsCfg.AllowOrigins = allowedOrigins
	corsCfg.AllowHeaders = []string{"Origin", "Content-Type", "Authorization", "X-Form-Token"}
	corsCfg.AllowMethods = []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}
	corsCfg.MaxAge = 12 * time.Hour
	router.Use(cors.New(corsCfg))

	router.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok"})
	})

	// Servir arquivos do fallback local (no modo MinIO a pasta fica vazia).
	router.Static("/uploads", uploadDir)

	// Swagger UI: http://localhost:<PORT>/swagger/index.html
	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	api := router.Group("/api/v1")
	{
		// Rate limit por IP nas rotas de autenticação (anti brute-force).
		auth := api.Group("/auth")
		auth.Use(handlers.RateLimitByIP(20, 10))
		{
			auth.POST("/register", authHandler.Register)
			auth.POST("/login", authHandler.Login)
			auth.POST("/google", authHandler.GoogleLogin)
			auth.POST("/password-recovery", authHandler.RequestPasswordRecovery)
			auth.POST("/reset-password", authHandler.ResetPassword)
		}

		// Formulários públicos: link compartilhável. Auth opcional para suportar
		// o "Exigir login" (o token, se presente, identifica o usuário).
		public := api.Group("/public")
		public.Use(handlers.RateLimitByIP(30, 15), handlers.OptionalAuthMiddleware(jwtSecret))
		{
			public.GET("/forms/:token", boardHandler.GetPublicForm)
			public.POST("/forms/:token/submit", boardHandler.SubmitPublicForm)
		}

		// Upload unificado: mesma URL aceita com sessão (app autenticado) ou
		// sem sessão + X-Form-Token (visitante anônimo do formulário público).
		// Fica no nível do /api (não em /public) porque o frontend chama /uploads.
		uploads := api.Group("/uploads")
		uploads.Use(handlers.RateLimitByIP(30, 10), handlers.OptionalAuthMiddleware(jwtSecret))
		uploads.POST("", fileHandler.PublicUpload)

		// Download de arquivos: autoriza por URL assinada (funciona em <img src>)
		// ou por sessão autenticada da mesma conta.
		api.GET("/files/:id/download", handlers.OptionalAuthMiddleware(jwtSecret), fileHandler.Download)

		// Rotas protegidas por JWT.
		protected := api.Group("")
		protected.Use(handlers.AuthMiddleware(jwtSecret))
		{
			// Usuário atual e foto de perfil.
			protected.GET("/me", fileHandler.Me)
			protected.POST("/me/photo", fileHandler.UploadAvatar)
			protected.PATCH("/me", authHandler.UpdateProfile)
			protected.GET("/me/permissions", permHandler.Mine)
			protected.POST("/me/password", authHandler.ChangePassword)
			protected.PATCH("/me/preferences", notificationHandler.UpdatePreferences)

			// Upload genérico (coluna de arquivo) e resolução de metadados.
			// POST /uploads é público (ver grupo `public` acima) — aceita com ou sem
			// sessão; a conta é resolvida via token do form.
			protected.GET("/files", fileHandler.GetFiles)
			protected.DELETE("/files/:id", fileHandler.DeleteFile)

			employees := protected.Group("/employees")
			{
				employees.POST("", employeeHandler.Create)
				employees.GET("", employeeHandler.List)
				employees.PATCH("/:id/role", employeeHandler.UpdateRole)
				employees.DELETE("/:id", employeeHandler.Delete)
			}

			permissions := protected.Group("/permissions")
			{
				permissions.GET("", permHandler.Matrix)
				permissions.PUT("", permHandler.Set)
			}

			okrs := protected.Group("/okrs")
			{
				okrs.GET("", okrHandler.Overview)
				okrs.POST("/folders", okrHandler.CreateFolder)
				okrs.PATCH("/folders/:id", okrHandler.UpdateFolder)
				okrs.DELETE("/folders/:id", okrHandler.DeleteFolder)
				okrs.POST("/objectives", okrHandler.CreateObjective)
				okrs.PATCH("/objectives/:id", okrHandler.UpdateObjective)
				okrs.DELETE("/objectives/:id", okrHandler.DeleteObjective)
				okrs.POST("/objectives/:id/key-results", okrHandler.CreateKeyResult)
				okrs.PATCH("/objectives/:id/key-results/:krId", okrHandler.UpdateKeyResult)
				okrs.DELETE("/objectives/:id/key-results/:krId", okrHandler.DeleteKeyResult)
			}

			teams := protected.Group("/teams")
			{
				teams.POST("", teamHandler.Create)
				teams.GET("", teamHandler.List)
				teams.PATCH("/:id", teamHandler.Update)
				teams.DELETE("/:id", teamHandler.Delete)
				teams.POST("/:id/members", teamHandler.AddMember)
				teams.DELETE("/:id/members/:userId", teamHandler.RemoveMember)
			}

			workspaces := protected.Group("/workspaces")
			{
				workspaces.POST("", workspaceHandler.Create)
				workspaces.GET("", workspaceHandler.List)
				workspaces.PATCH("/:id", workspaceHandler.UpdateWorkspace)
				workspaces.DELETE("/:id", workspaceHandler.DeleteWorkspace)
			}

			boards := protected.Group("/boards")
			{
				boards.POST("", boardHandler.Create)
				boards.GET("/:id", boardHandler.Get)
				boards.PATCH("/:id", workspaceHandler.MoveBoard)
				boards.PATCH("/:id/rename", workspaceHandler.UpdateBoard)
				boards.DELETE("/:id", workspaceHandler.DeleteBoard)
				boards.POST("/:id/duplicate", workspaceHandler.DuplicateBoard)
				boards.POST("/:id/groups", boardHandler.CreateGroup)
				boards.PATCH("/:id/groups/:groupId", boardHandler.UpdateGroup)
				boards.DELETE("/:id/groups/:groupId", boardHandler.DeleteGroup)
				boards.POST("/:id/columns", boardHandler.CreateColumn)
				boards.PATCH("/:id/columns/:columnId", boardHandler.UpdateColumn)
				boards.DELETE("/:id/columns/:columnId", boardHandler.DeleteColumn)
				boards.POST("/:id/columns/:columnId/press", boardHandler.PressButton)
				boards.POST("/:id/views", boardHandler.CreateView)
				boards.PATCH("/:id/views/:viewId", boardHandler.UpdateView)
				boards.DELETE("/:id/views/:viewId", boardHandler.DeleteView)
				boards.POST("/:id/columns/:columnId/status-options", boardHandler.CreateStatusOption)
				boards.GET("/:id/columns/:columnId/status-options", boardHandler.ListStatusOptions)
				boards.PATCH("/:id/columns/:columnId/status-options/:optionId", boardHandler.UpdateStatusOption)
				boards.DELETE("/:id/columns/:columnId/status-options/:optionId", boardHandler.DeleteStatusOption)
				boards.POST("/:id/items", boardHandler.CreateItem)
				boards.POST("/:id/items/:itemId/duplicate", boardHandler.DuplicateItem)
				boards.PATCH("/:id/items/:itemId", boardHandler.UpdateItem)
				boards.PATCH("/:id/items/:itemId/move", boardHandler.MoveItem)
				boards.DELETE("/:id/items/:itemId", boardHandler.DeleteItem)

				// Arquivamento (soft delete)
				boards.POST("/:id/items/:itemId/archive", boardHandler.ArchiveItem)
				boards.POST("/:id/items/:itemId/unarchive", boardHandler.UnarchiveItem)
				boards.GET("/:id/items-archived", boardHandler.ListArchivedItems)
				boards.POST("/:id/archive", boardHandler.ArchiveBoard)
				boards.POST("/:id/unarchive", boardHandler.UnarchiveBoard)

				// Updates (comentários) por item
				boards.GET("/:id/items/:itemId/updates", itemUpdateHandler.List)
				boards.POST("/:id/items/:itemId/updates", itemUpdateHandler.Create)

				// Histórico automático (Activity Log) do item
				boards.GET("/:id/items/:itemId/activities", itemActivityHandler.List)

				// Anexos (arquivos) por item / por board (view Arquivos)
				boards.GET("/:id/files", fileHandler.ListBoardFiles)
				boards.GET("/:id/items/:itemId/files", fileHandler.ListItemFiles)
				boards.POST("/:id/items/:itemId/files", fileHandler.UploadItemFile)
				boards.DELETE("/:id/items/:itemId/files/:fileId", fileHandler.DeleteItemFile)

				// Automations
				boards.GET("/:id/automations", boardHandler.ListAutomations)
				boards.POST("/:id/automations", boardHandler.CreateAutomation)
				boards.PATCH("/:id/automations/:automationId", boardHandler.UpdateAutomation)
				boards.GET("/:id/automations/:automationId/runs", boardHandler.ListAutomationRuns)
				boards.DELETE("/:id/automations/:automationId", boardHandler.DeleteAutomation)
			}

			docs := protected.Group("/docs")
			{
				docs.POST("", docHandler.Create)
				docs.GET("", docHandler.List)
				docs.GET("/:id", docHandler.Get)
				docs.PATCH("/:id", docHandler.Update)
				docs.DELETE("/:id", docHandler.Delete)
			}

			panels := protected.Group("/panels")
			{
				panels.POST("", panelHandler.Create)
				panels.GET("", panelHandler.List)
				panels.GET("/:id", panelHandler.Get)
				panels.PATCH("/:id", panelHandler.Update)
				panels.DELETE("/:id", panelHandler.Delete)
			}

			notifs := protected.Group("/notifications")
			{
				notifs.GET("", notificationHandler.List)
				notifs.GET("/unread-count", notificationHandler.CountUnread)
				notifs.PATCH("/:id/read", notificationHandler.MarkRead)
				notifs.POST("/mark-all-read", notificationHandler.MarkAllRead)
			}

			// Items — lookup por id (usado pela coluna Connect/Mirror)
			items := protected.Group("/items")
			{
				items.GET("/:id", itemHandler.GetItem)
			}

			// Accounts — ações sensíveis só do owner
			accounts := protected.Group("/accounts")
			{
				accounts.POST("/transfer", accountHandler.TransferOwnership)
				accounts.POST("/close", accountHandler.CloseAccount)
			}

			// Integrações — configuração de IA (provedor de LLM + API key)
			integrations := protected.Group("/integrations")
			{
				integrations.GET("/llm", aiSettingsHandler.Get)
				integrations.PUT("/llm", aiSettingsHandler.Save)
			}

			// IA — assistente (qualquer membro; usa a key da conta).
			// Rate limit por usuário: cada chamada gasta créditos do provedor.
			ai := protected.Group("/ai")
			ai.Use(handlers.RateLimitByUser(15, 5))
			{
				ai.POST("/generate", aiHandler.Generate)
				ai.POST("/generate-from-file", aiHandler.GenerateFromFile)
				// Features de IA do MVP
				ai.POST("/generate-board", aiFeaturesHandler.GenerateBoard)
				ai.POST("/boards/:id/summary", aiFeaturesHandler.SummarizeBoard)
				ai.POST("/boards/:id/automation-draft", aiFeaturesHandler.AutomationDraft)
			}

			protected.GET("/dashboard", dashboardHandler.Get)

			// Busca global (P0): itens, boards e docs por título.
			protected.GET("/search", searchHandler.Search)

			// Boards arquivados da conta (restauração).
			protected.GET("/boards-archived", boardHandler.ListArchivedBoards)
		}
	}

	log.Printf("server listening on :%s", port)
	if err := router.Run(":" + port); err != nil {
		log.Fatalf("server error: %v", err)
	}
}

// migrateLegacyAutomations converte automações do modelo achatado antigo
// (trigger_column_id/trigger_label + action_*) para o modelo novo
// (trigger_type + trigger_config/action_config JSON). Idempotente: só toca
// linhas com trigger_type vazio.
func migrateLegacyAutomations(db *gorm.DB) {
	var legacy []entities.Automation
	if err := db.Where("(trigger_type IS NULL OR trigger_type = '') AND trigger_column_id > 0").
		Find(&legacy).Error; err != nil || len(legacy) == 0 {
		return
	}
	migrated := 0
	for i := range legacy {
		a := &legacy[i]
		a.TriggerType = entities.TriggerStatusChanged
		tc, _ := json.Marshal(entities.TriggerConfigData{
			ColumnID: a.LegacyTriggerColumnID,
			Label:    a.LegacyTriggerLabel,
		})
		a.TriggerConfig = string(tc)
		ac, _ := json.Marshal(entities.ActionConfigData{
			GroupID:  a.LegacyActionGroupID,
			ColumnID: a.LegacyActionColumnID,
			Value:    a.LegacyActionValue,
		})
		a.ActionConfig = string(ac)
		if a.Name == "" {
			a.Name = "Regra migrada"
		}
		a.UpdatedAt = time.Now()
		if err := db.Save(a).Error; err == nil {
			migrated++
		}
	}
	if migrated > 0 {
		log.Printf("migrated %d legacy automations to the new model", migrated)
	}
}
