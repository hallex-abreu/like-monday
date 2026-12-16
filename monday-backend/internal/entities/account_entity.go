package entities

import "time"

// Account representa a conta/empresa. O dono (owner) é quem cria a conta no cadastro
// e pode cadastrar funcionários sob a mesma conta.
type Account struct {
	ID        int       `json:"id" gorm:"primaryKey"`
	Name      string    `json:"name" gorm:"size:255;not null"`
	OwnerID   int       `json:"owner_id" gorm:"index"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (Account) TableName() string { return "accounts" }
