package entities

import "time"

// RolePermission é um override da matriz de permissões de uma conta.
// Sem linha no banco, vale o default do catálogo (ver usecases/authz.go).
type RolePermission struct {
	ID        int       `json:"id" gorm:"primaryKey"`
	AccountID int       `json:"account_id" gorm:"uniqueIndex:idx_role_perm,priority:1;not null"`
	Role      string    `json:"role" gorm:"size:32;uniqueIndex:idx_role_perm,priority:2;not null"`
	PermKey   string    `json:"perm_key" gorm:"size:64;uniqueIndex:idx_role_perm,priority:3;not null"`
	Allowed   bool      `json:"allowed"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (RolePermission) TableName() string { return "role_permissions" }

// PermissionDef descreve uma permissão do catálogo (para a UI).
type PermissionDef struct {
	Key      string `json:"key"`
	Category string `json:"category"`
	Label    string `json:"label"`
}

type SetPermissionRequest struct {
	Role    string `json:"role" validate:"required,oneof=member viewer guest"`
	Key     string `json:"key" validate:"required,max=64"`
	Allowed *bool  `json:"allowed" validate:"required"`
}

// PermissionMatrixResponse é o payload da tela de permissões:
// catálogo + valores efetivos por papel configurável.
type PermissionMatrixResponse struct {
	Catalog []PermissionDef            `json:"catalog"`
	Roles   []string                   `json:"roles"`
	Values  map[string]map[string]bool `json:"values"` // role -> key -> allowed
}
