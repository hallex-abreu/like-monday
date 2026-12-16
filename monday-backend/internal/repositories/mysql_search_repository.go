package repositories

import (
	"context"
	"strings"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlSearchRepository struct {
	db *gorm.DB
}

func NewMySQLSearchRepository(db *gorm.DB) interfaces.SearchRepositoryInterface {
	return &mysqlSearchRepository{db: db}
}

// likePattern escapa curingas do LIKE na query do usuário.
func likePattern(q string) string {
	q = strings.ReplaceAll(q, "\\", "\\\\")
	q = strings.ReplaceAll(q, "%", "\\%")
	q = strings.ReplaceAll(q, "_", "\\_")
	return "%" + q + "%"
}

func (r *mysqlSearchRepository) SearchItems(ctx context.Context, accountID, boardID int, q string, limit, offset int) ([]*entities.SearchItemHit, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	var hits []*entities.SearchItemHit
	query := r.db.WithContext(ctx).
		Table("items").
		Select("items.id, items.name, items.board_id, items.group_id, items.parent_id, boards.name AS board_name").
		Joins("JOIN boards ON boards.id = items.board_id").
		Where("boards.account_id = ? AND items.archived_at IS NULL AND items.name LIKE ?", accountID, likePattern(q))
	if boardID > 0 {
		query = query.Where("items.board_id = ?", boardID)
	}
	err := query.
		Order("items.updated_at DESC").
		Limit(limit).
		Offset(offset).
		Scan(&hits).Error
	return hits, err
}

func (r *mysqlSearchRepository) SearchBoards(ctx context.Context, accountID int, q string, limit int) ([]*entities.SearchBoardHit, error) {
	if limit <= 0 || limit > 20 {
		limit = 10
	}
	var hits []*entities.SearchBoardHit
	err := r.db.WithContext(ctx).
		Table("boards").
		Select("id, name, workspace_id").
		Where("account_id = ? AND name LIKE ?", accountID, likePattern(q)).
		Order("updated_at DESC").
		Limit(limit).
		Scan(&hits).Error
	return hits, err
}

func (r *mysqlSearchRepository) SearchDocs(ctx context.Context, accountID int, q string, limit int) ([]*entities.SearchDocHit, error) {
	if limit <= 0 || limit > 20 {
		limit = 10
	}
	var hits []*entities.SearchDocHit
	err := r.db.WithContext(ctx).
		Table("docs").
		Select("id, title, workspace_id").
		Where("account_id = ? AND title LIKE ?", accountID, likePattern(q)).
		Order("updated_at DESC").
		Limit(limit).
		Scan(&hits).Error
	return hits, err
}
