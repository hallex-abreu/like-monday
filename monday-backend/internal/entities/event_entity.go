package entities

import "time"

// Tipos de evento interno. Eventos são a espinha dorsal do sistema:
// alimentam automações, notificações, dashboards e auditoria.
const (
	EventItemCreated     = "item_created"
	EventItemUpdated     = "item_updated"
	EventItemDeleted     = "item_deleted"
	EventStatusChanged   = "status_changed"
	EventAssigneeChanged = "assignee_changed"
	EventDueDateChanged  = "due_date_changed"
	EventColumnChanged   = "column_changed" // mudança genérica de valor de coluna
	EventItemMovedGroup  = "item_moved_group"
	EventCommentAdded    = "comment_added"
	EventFormSubmitted   = "form_submitted"
	EventDateArrived     = "date_arrived" // gerado pelo scheduler (prazo chegou)
	EventDateOverdue     = "date_overdue" // gerado pelo scheduler (prazo venceu)
)

// Event registra uma mudança de estado no sistema.
// Payload é JSON livre por tipo (ex.: {"column_id":12,"old":"A","new":"B"}).
type Event struct {
	ID         int       `json:"id" gorm:"primaryKey"`
	AccountID  int       `json:"account_id" gorm:"index;not null"`
	BoardID    int       `json:"board_id" gorm:"index"`
	ItemID     int       `json:"item_id" gorm:"index"`
	ActorID    int       `json:"actor_id"` // 0 = sistema (scheduler/automação)
	Type       string    `json:"type" gorm:"size:40;index;not null"`
	EntityType string    `json:"entity_type" gorm:"size:20"` // item, board, comment, ...
	EntityID   int       `json:"entity_id"`
	Payload    string    `json:"payload" gorm:"type:longtext"`
	CreatedAt  time.Time `json:"created_at" gorm:"index"`
}

func (Event) TableName() string { return "events" }

// ----- Jobs (fila de trabalho persistida no MySQL) -----

const (
	JobStatusPending = "pending"
	JobStatusRunning = "running"
	JobStatusDone    = "done"
	JobStatusFailed  = "failed" // aguardando retry
	JobStatusDead    = "dead"   // esgotou os retries (dead-letter)
)

// Tipos de job conhecidos.
const (
	JobMentionScan   = "mention_scan"   // varre menções de um comentário e notifica
	JobAutomationRun = "automation_run" // executa uma automação disparada por evento
	JobNotify        = "notify"         // cria notificação (e e-mail, quando habilitado)
	JobSendEmail     = "send_email"     // envia e-mail de produto
	JobAITriage      = "ai_triage"      // triagem de item vindo de formulário (preenche colunas de IA)
)

// Job é uma unidade de trabalho assíncrona. Workers fazem poll da tabela,
// reivindicam jobs pendentes e executam com retry/backoff e dead-letter.
type Job struct {
	ID          int       `json:"id" gorm:"primaryKey"`
	Type        string    `json:"type" gorm:"size:40;index;not null"`
	Payload     string    `json:"payload" gorm:"type:longtext"`
	Status      string    `json:"status" gorm:"size:16;index;default:pending"`
	Attempts    int       `json:"attempts" gorm:"default:0"`
	MaxAttempts int       `json:"max_attempts" gorm:"default:5"`
	RunAt       time.Time `json:"run_at" gorm:"index"`
	LastError   string    `json:"last_error" gorm:"size:1000"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func (Job) TableName() string { return "jobs" }
